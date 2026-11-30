// Phase 10 line 1: Publish later (PUB-07). A scheduled publish is a set of
// 1..n documents (document_schedules, migration 0045) and one control-plane
// job, type document_schedule, payload { setId }, runAfter = run_at
// (lib/platform/jobs.js; run by lib/platform/worker.js inside runAsTenant).
//
//   schedulePublish({ ids: [{ id, revision, draftHash, confirmRepublish? }], at, actor })
//       the time is 5 minutes to 365 days ahead (400 TIME_OUT_OF_RANGE); each
//       document is there (404), unarchived, at the revision and draft the
//       founder saw (409 DOCUMENT_CHANGED), has changes to publish (409
//       NO_CHANGES) and no schedule already (409 ALREADY_SCHEDULED). Then
//       publish({ dryRun: true }): the same refusals, in the same words, as
//       Publish. The draft hash is pinned.
//   cancelSchedule({ setId, actor })
//       a pending, stale or failed set becomes 'cancelled' (Dismiss is a
//       cancel); a running one is 409 SCHEDULE_RUNNING; none is 404.
//   runSchedule(setId)
//       claim pending -> running with one guarded UPDATE, stamping claimed_at
//       (so it runs at most once; a set left running past the job lease is
//       recovered: settled published if its publish went live, else pending
//       again; a publish that answered 5xx is left running for that
//       recovery, since it may have gone live); stale if the document was published, undone or taken offline
//       after scheduling; the founder's own confirmRepublish is passed on;
//       once), re-check that the scheduler can still publish here, publish
//       only if every draft is still the pinned hash (else 'stale', nothing
//       goes live), publish() with publish_log action 'scheduled', settle,
//       audit as the scheduler, then the same search kick as a manual publish
//       (cache tags and the theme pin run inside publish(): after-commit.js).
//   scheduleOf(ids)   Map id -> { setId, at, status, by, reason } | absent
//   listSchedules()   the store's open schedules (pending, running, stale, failed)
//
// Every query runs on the current store's database (the caller's withTenant,
// or the worker's runAsTenant).
import { libsql } from "../db.js";
import { slog } from "../log.js";
import { tenantId } from "../tenant-context.js";
import { roleAllows } from "../platform/authz.js";
import { audit } from "../platform/audit.js";
import { platformConfigured, platformDb } from "../platform/control.js";
import { enqueueJob, cancelPendingJob, LEASE_MS } from "../platform/jobs.js";
import { DocumentError, actorString, currentWithSaver } from "./service.js";
import { publish, PUBLISH_SET_CAP } from "./publish.js";
import { schId } from "./ids.js";
import { namesFor, plainName } from "./versions.js";

export const JOB_TYPE = "document_schedule";
export const MIN_AHEAD_MS = 5 * 60_000;
export const MAX_AHEAD_MS = 365 * 24 * 60 * 60_000;
export const OPEN_STATUSES = Object.freeze(["pending", "running", "stale", "failed"]);

export const TIME_OUT_OF_RANGE_MESSAGE = "Pick a time at least 5 minutes from now and no more than a year ahead. Nothing was scheduled.";
export const CHANGED_MESSAGE = "This was changed since you opened it, so nothing was scheduled. Reload to see the latest.";
export const ALREADY_SCHEDULED_MESSAGE = "This is already scheduled to publish. Cancel that schedule first, then schedule again.";
export const RUNNING_MESSAGE = "It's publishing now.";
export const NOT_FOUND_MESSAGE = "That schedule no longer exists. Reload to see the latest.";
export const NOT_AVAILABLE_MESSAGE = "Publishing later isn't available on this store yet. Publish now instead.";
export const STALE_REASON = "Not published: this changed after you scheduled it.";
export const ARCHIVED_REASON = "Not published: this was archived after you scheduled it.";
export const MOVED_REASON = "Not published: it was taken offline or published after you scheduled it.";
export const ROLE_REASON = "The person who scheduled this can no longer publish.";
export const DEAD_REASON = "We couldn't publish this on time. Publish it now or schedule it again.";
export const CANCELLED_MESSAGE = "The schedule is cancelled. Nothing changed on your live store.";
export const SCHEDULED_MESSAGE = "Scheduled. It goes live at the time you picked, unless you change it before then.";

const now = () => new Date().toISOString();
const quoted = (label) => `“${label}”`;
export const jobKey = (setId, tid = tenantId()) => `docsched:${tid}:${setId}`;
const noChanges = (label) => `${quoted(label)} has no changes to publish, so nothing was scheduled.`;

// "YYYY-MM-DDTHH:MM:SS(.sss)Z" only, and inside the window
export function checkRunAt(at, nowMs = Date.now()) {
  if (typeof at !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(at)) return null;
  const ms = Date.parse(at);
  if (!Number.isFinite(ms)) return null;
  if (ms < nowMs + MIN_AHEAD_MS || ms > nowMs + MAX_AHEAD_MS) return null;
  return new Date(ms).toISOString();
}

const rowOf = (r) => ({
  id: String(r.id),
  setId: String(r.set_id),
  documentId: String(r.document_id),
  revision: Number(r.revision),
  draftHash: String(r.draft_hash),
  runAt: String(r.run_at),
  status: String(r.status),
  reason: r.reason == null ? null : String(r.reason),
  jobKey: String(r.job_key),
  publishSetId: r.publish_set_id == null ? null : String(r.publish_set_id),
  createdBy: String(r.created_by),
  createdAt: String(r.created_at),
  claimedAt: r.claimed_at == null ? null : String(r.claimed_at),
  confirmRepublish: Number(r.confirm_republish ?? 0) === 1,
  settledAt: r.settled_at == null ? null : String(r.settled_at),
});

async function readDocs(ids) {
  if (!ids.length) return new Map();
  const r = await libsql.execute({
    sql: `SELECT id, type, label, revision, draft_hash, published_hash, published_version_id, archived_at FROM documents WHERE id IN (${ids.map(() => "?").join(", ")})`,
    args: ids,
  });
  return new Map(
    r.rows.map((d) => [
      String(d.id),
      {
        id: String(d.id),
        type: String(d.type),
        label: String(d.label),
        revision: Number(d.revision),
        draftHash: d.draft_hash == null ? null : String(d.draft_hash),
        publishedHash: d.published_hash == null ? null : String(d.published_hash),
        live: d.published_version_id != null,
        archivedAt: d.archived_at == null ? null : String(d.archived_at),
      },
    ]),
  );
}

// ---- reads ----------------------------------------------------------------------------

// The latest schedule row of each document, when it is still open: pending or
// running, or stale or failed with nothing published for it since (a later
// publish of that document answers it).
async function openRows(ids = null) {
  const where = ids ? `AND s.document_id IN (${ids.map(() => "?").join(", ")})` : "";
  const r = await libsql.execute({
    sql: `SELECT s.* FROM document_schedules s
          WHERE s.rowid = (SELECT s2.rowid FROM document_schedules s2 WHERE s2.document_id = s.document_id ORDER BY s2.created_at DESC, s2.rowid DESC LIMIT 1)
            AND (s.status IN ('pending', 'running')
                 OR (s.status IN ('stale', 'failed') AND NOT EXISTS (SELECT 1 FROM publish_log l WHERE l.document_id = s.document_id AND l.created_at > s.settled_at))) ${where}
          ORDER BY s.run_at, s.rowid`,
    args: ids || [],
  });
  return r.rows.map(rowOf);
}

const missingTable = (e) => /no such table: document_schedules/i.test(String(e?.message || e));

// Map documentId -> { setId, at, status, by, reason }. by is a plain name.
export async function scheduleOf(ids) {
  const list = [...new Set((ids || []).filter(Boolean))];
  if (!list.length) return new Map();
  let rows;
  try {
    rows = await openRows(list);
  } catch (e) {
    if (missingTable(e)) return new Map(); // a store before migration 0045
    throw e;
  }
  if (!rows.length) return new Map();
  const names = await namesFor(tenantId());
  return new Map(rows.map((s) => [s.documentId, { setId: s.setId, at: s.runAt, status: s.status, by: plainName(s.createdBy, names), reason: s.reason }]));
}

// The Dashboard card's Scheduled group: every open schedule, with its document.
export async function listSchedules() {
  let rows;
  try {
    rows = await openRows();
  } catch (e) {
    if (missingTable(e)) return [];
    throw e;
  }
  if (!rows.length) return [];
  const docs = await readDocs([...new Set(rows.map((s) => s.documentId))]);
  const names = await namesFor(tenantId());
  return rows
    .filter((s) => docs.has(s.documentId))
    .map((s) => {
      const d = docs.get(s.documentId);
      return { setId: s.setId, documentId: d.id, type: d.type, label: d.label, at: s.runAt, status: s.status, by: plainName(s.createdBy, names), reason: s.reason, needsYou: s.status === "stale" || s.status === "failed" };
    });
}

// ---- schedulePublish ------------------------------------------------------------------

export async function schedulePublish({ ids, at, actor = null, nowMs = Date.now() } = {}) {
  if (!Array.isArray(ids) || !ids.length || ids.length > PUBLISH_SET_CAP) throw new DocumentError(400, "MALFORMED", "The editor sent something we couldn't read, so nothing was scheduled. Reload the page and try again.");
  const runAt = checkRunAt(at, nowMs);
  if (!runAt) throw new DocumentError(400, "TIME_OUT_OF_RANGE", TIME_OUT_OF_RANGE_MESSAGE);
  if (!platformConfigured()) throw new DocumentError(409, "SCHEDULE_NOT_AVAILABLE", NOT_AVAILABLE_MESSAGE);
  const want = ids.map((w) => w.id);
  const docs = await readDocs(want);
  const missing = want.filter((id) => !docs.has(id));
  if (missing.length) throw new DocumentError(404, "NOT_FOUND", missing.length === 1 ? "This page no longer exists. It may have been deleted. Reload to see your pages." : "Some of these pages no longer exist. Reload to see your pages.", { missing });
  for (const w of ids) {
    const d = docs.get(w.id);
    if (d.archivedAt || d.revision !== w.revision || d.draftHash !== w.draftHash) throw new DocumentError(409, "DOCUMENT_CHANGED", CHANGED_MESSAGE, { document: w.id, current: await currentWithSaver(w.id, actor) });
    if (d.live && d.draftHash === d.publishedHash) throw new DocumentError(409, "NO_CHANGES", noChanges(d.label), { document: w.id });
  }
  const pendingRows = await libsql.execute({
    sql: `SELECT set_id, run_at, document_id FROM document_schedules WHERE status IN ('pending', 'running') AND document_id IN (${want.map(() => "?").join(", ")}) LIMIT 1`,
    args: want,
  });
  if (pendingRows.rows.length) {
    const p = pendingRows.rows[0];
    throw new DocumentError(409, "ALREADY_SCHEDULED", ALREADY_SCHEDULED_MESSAGE, { document: String(p.document_id), schedule: { setId: String(p.set_id), at: String(p.run_at) } });
  }
  // every check a publish makes, in its words (422 blockers, 409 refusals)
  const dry = await publish({ ids: ids.map((w) => ({ id: w.id, revision: w.revision, draftHash: w.draftHash, confirmRepublish: w.confirmRepublish === true })), actor, dryRun: true });
  if (!dry.wouldPublish.length) throw new DocumentError(409, "NO_CHANGES", noChanges(docs.get(want[0]).label), { document: want[0] });

  const setId = schId("sset");
  const key = jobKey(setId);
  const by = actorString(actor) || "system:unknown";
  const created = now();
  try {
    await libsql.batch(
      ids.map((w) => ({
        sql: `INSERT INTO document_schedules (id, set_id, document_id, revision, draft_hash, run_at, status, reason, job_key, publish_set_id, confirm_republish, claimed_at, created_by, created_at, settled_at)
              VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, ?, NULL, ?, NULL, ?, ?, NULL)`,
        args: [schId(), setId, w.id, w.revision, w.draftHash, runAt, key, w.confirmRepublish === true ? 1 : 0, by, created],
      })),
      "write",
    );
  } catch (e) {
    // the one-pending index: someone scheduled one of these at the same moment
    if (/UNIQUE constraint failed: document_schedules\.document_id/i.test(String(e?.message || e))) {
      throw new DocumentError(409, "ALREADY_SCHEDULED", ALREADY_SCHEDULED_MESSAGE, { schedule: null });
    }
    throw e;
  }
  try {
    const tid = tenantId();
    await enqueueJob({ type: JOB_TYPE, tenantId: tid === "_default" ? null : tid, payload: { setId }, idempotencyKey: key, runAfter: runAt });
  } catch (e) {
    // no job, so no schedule: the rows are cancelled, never left pending
    await libsql.execute({ sql: "UPDATE document_schedules SET status = 'cancelled', reason = ?, settled_at = ? WHERE set_id = ? AND status = 'pending'", args: [NOT_AVAILABLE_MESSAGE, now(), setId] });
    throw e;
  }
  slog("document_schedule_created", { set: setId, documents: want, at: runAt });
  return { setId, at: runAt, documents: want };
}

// ---- cancelSchedule -------------------------------------------------------------------

export async function cancelSchedule({ setId, actor = null } = {}) {
  const r = await libsql.execute({ sql: "SELECT * FROM document_schedules WHERE set_id = ? ORDER BY rowid", args: [String(setId ?? "")] });
  const rows = r.rows.map(rowOf);
  if (!rows.length) throw new DocumentError(404, "NOT_FOUND", NOT_FOUND_MESSAGE);
  if (rows.some((s) => s.status === "running")) throw new DocumentError(409, "SCHEDULE_RUNNING", RUNNING_MESSAGE);
  const upd = await libsql.execute({
    sql: "UPDATE document_schedules SET status = 'cancelled', settled_at = ? WHERE set_id = ? AND status IN ('pending', 'stale', 'failed')",
    args: [now(), String(setId)],
  });
  if (Number(upd.rowsAffected) === 0) {
    // it was claimed (or settled) between the read and the update
    const again = await libsql.execute({ sql: "SELECT status FROM document_schedules WHERE set_id = ?", args: [String(setId)] });
    if (again.rows.some((x) => String(x.status) === "running")) throw new DocumentError(409, "SCHEDULE_RUNNING", RUNNING_MESSAGE);
    throw new DocumentError(404, "NOT_FOUND", NOT_FOUND_MESSAGE);
  }
  try {
    await cancelPendingJob(rows[0].jobKey); // a job left behind finds nothing pending
  } catch (e) {
    slog("document_schedule_job_cancel_failed", { set: setId, error: String(e?.message || e).slice(0, 200) });
  }
  slog("document_schedule_cancelled", { set: setId, by: actorString(actor) });
  return { setId: String(setId), documents: rows.map((s) => s.documentId) };
}

// ---- runSchedule ----------------------------------------------------------------------

// "<kind>:<id>" -> the actor the publish runs as, when they may still publish here
async function schedulerActor(createdBy) {
  const at = createdBy.indexOf(":");
  const kind = at < 0 ? createdBy : createdBy.slice(0, at);
  const id = at < 0 ? "" : createdBy.slice(at + 1);
  if (kind === "merchant") {
    if (!platformConfigured()) return null;
    // read directly (not membershipRole, which answers null on a blip): a
    // control plane that can't be read is a retry, never a failed schedule
    const res = await platformDb().execute({ sql: "SELECT role FROM memberships WHERE user_id = ? AND tenant_id = ?", args: [id, tenantId()] });
    const role = res.rows[0]?.role == null ? null : String(res.rows[0].role);
    return role && roleAllows(role, "storefront.publish") ? { kind, id, role } : null;
  }
  if (kind === "bootstrap") {
    // the shared password only acts while the store has no members
    if (platformConfigured()) {
      const res = await platformDb().execute({ sql: "SELECT 1 AS x FROM memberships WHERE tenant_id = ? LIMIT 1", args: [tenantId()] });
      if (res.rows.length) return null;
    }
    return { kind, id, role: "owner" };
  }
  return null; // operator support is read-only; nothing else schedules
}

async function settle(setId, status, { reason = null, publishSetId = null } = {}) {
  await libsql.execute({
    sql: "UPDATE document_schedules SET status = ?, reason = ?, publish_set_id = ?, settled_at = ? WHERE set_id = ? AND status = 'running'",
    args: [status, reason, publishSetId, now(), setId],
  });
}

async function skipped(setId, rows, actor, status, reason) {
  await settle(setId, status, { reason });
  slog("document_schedule_settled", { set: setId, status, reason, documents: rows.map((s) => s.documentId) });
  await audit({ actor: actor || actorOf(rows[0].createdBy), action: "storefront.publish", resource: `set:${setId}`, diff: { op: "scheduledPublishSkipped", schedule: setId, status, reason, documents: rows.map((s) => s.documentId) } });
  return { ok: true, setId, status, reason };
}

const actorOf = (createdBy) => {
  const at = createdBy.indexOf(":");
  return { kind: at < 0 ? createdBy : createdBy.slice(0, at), id: at < 0 ? "" : createdBy.slice(at + 1) };
};

// Tests only: hooks after the claim and after the publish (a throw there is a
// crash); publish(args, realPublish) stands in for the publish call itself;
// beforeRecoverSettle runs just before a recovery's guarded UPDATE (a race
// there); kickSearch stands in for the search reindex
export const scheduleHooks = { afterClaim: null, afterPublish: null, publish: null, beforeRecoverSettle: null, kickSearch: null };

async function kickSearch() {
  try {
    if (scheduleHooks.kickSearch) return await scheduleHooks.kickSearch();
    const { kickSearchReindex } = await import("../catalog/search-reindex.js");
    await kickSearchReindex();
  } catch {
    /* never: kickSearchReindex logs its own failures */
  }
}

// The publish set of a claim that went live: publish_log 'scheduled' rows of
// these documents since claimedAt (null: it didn't)
async function liveSince(ids, claimedAt) {
  if (!claimedAt || !ids.length) return null;
  const r = await libsql.execute({
    sql: `SELECT set_id FROM publish_log WHERE action = 'scheduled' AND created_at >= ? AND document_id IN (${ids.map(() => "?").join(", ")}) ORDER BY created_at DESC, rowid DESC LIMIT 1`,
    args: [claimedAt, ...ids],
  });
  return r.rows.length ? { publishSetId: r.rows[0].set_id == null ? null : String(r.rows[0].set_id) } : null;
}

// Settles a running set whose publish went live as published (guarded on its
// claim), with the scheduledPublish audit row as the scheduler and the search
// reindex, as a run that finished would. Null when another runner got there first.
async function settleRecovered(sid, running, publishSetId) {
  const claimedAt = running[0].claimedAt;
  if (scheduleHooks.beforeRecoverSettle) await scheduleHooks.beforeRecoverSettle({ setId: sid });
  const done = await libsql.execute({ sql: "UPDATE document_schedules SET status = 'published', publish_set_id = ?, settled_at = ? WHERE set_id = ? AND status = 'running' AND claimed_at IS ?", args: [publishSetId, now(), sid, claimedAt] });
  if (!done.rowsAffected) return null;
  const docs = publishSetId
    ? (await libsql.execute({ sql: "SELECT DISTINCT document_id FROM publish_log WHERE set_id = ? AND action = 'scheduled' ORDER BY document_id", args: [publishSetId] })).rows.map((r) => String(r.document_id))
    : [];
  slog("document_schedule_recovered", { set: sid, status: "published", publish: publishSetId });
  await audit({ actor: actorOf(running[0].createdBy), action: "storefront.publish", resource: `set:${publishSetId ?? sid}`, diff: { op: "scheduledPublish", schedule: sid, set: publishSetId, documents: docs, recovered: true } });
  if (docs.length) await kickSearch();
  return { ok: true, setId: sid, status: "published", publishSetId, recovered: true };
}

// A set still "running" when its job runs again. Inside the lease another
// runner may hold it: back in the queue until the lease ends. After it, the
// runner crashed: if its publish went live (publish_log 'scheduled' rows for
// these documents since the claim) the set settles published; otherwise it
// goes back to pending (guarded on that claim) and runs again.
async function recoverRunning(sid, running, nowMs) {
  const claimedAt = running[0].claimedAt;
  const until = claimedAt ? Date.parse(claimedAt) + LEASE_MS : 0;
  if (Number.isFinite(until) && until > nowMs) return { ok: true, setId: sid, status: "running", requeue: true, runAfter: new Date(until).toISOString() };
  const went = await liveSince(running.map((s) => s.documentId), claimedAt);
  if (went) {
    const settled = await settleRecovered(sid, running, went.publishSetId);
    if (settled) return settled;
    // another runner settled or re-claimed it first: report what it is now
    const r = await libsql.execute({ sql: "SELECT status FROM document_schedules WHERE set_id = ? ORDER BY rowid LIMIT 1", args: [sid] });
    return { ok: true, setId: sid, status: r.rows[0] ? String(r.rows[0].status) : "missing" };
  }
  await libsql.execute({ sql: "UPDATE document_schedules SET status = 'pending', claimed_at = NULL WHERE set_id = ? AND status = 'running' AND claimed_at IS ?", args: [sid, claimedAt] });
  slog("document_schedule_recovered", { set: sid, status: "pending" });
  return null; // run it again
}

export async function runSchedule(setId, { nowMs = Date.now() } = {}) {
  const sid = String(setId ?? "");
  const readAll = async () => (await libsql.execute({ sql: "SELECT * FROM document_schedules WHERE set_id = ? ORDER BY rowid", args: [sid] })).rows.map(rowOf);
  let all = await readAll();
  if (!all.length) return { ok: true, setId: sid, status: "missing" };
  const running = all.filter((s) => s.status === "running");
  if (running.length) {
    const r = await recoverRunning(sid, running, nowMs);
    if (r) return r;
    all = await readAll();
  }
  const pending = all.filter((s) => s.status === "pending");
  if (!pending.length) return { ok: true, setId: sid, status: all[0].status };
  // early (a job leased before its time): back in the queue until run_at
  const runAt = Date.parse(pending[0].runAt);
  if (Number.isFinite(runAt) && runAt > nowMs + 1000) return { ok: true, setId: sid, status: "pending", requeue: true, runAfter: pending[0].runAt };

  // the claim: at most one runner gets these rows
  const claim = await libsql.execute({ sql: "UPDATE document_schedules SET status = 'running', claimed_at = ? WHERE set_id = ? AND status = 'pending' RETURNING *", args: [now(), sid] });
  const rows = claim.rows.map(rowOf);
  if (!rows.length) return { ok: true, setId: sid, status: "taken" };
  if (scheduleHooks.afterClaim) await scheduleHooks.afterClaim({ setId: sid });

  let actor;
  try {
    actor = await schedulerActor(rows[0].createdBy);
  } catch (e) {
    await libsql.execute({ sql: "UPDATE document_schedules SET status = 'pending', claimed_at = NULL WHERE set_id = ? AND status = 'running'", args: [sid] });
    throw e; // the queue retries
  }
  if (!actor) return skipped(sid, rows, null, "failed", ROLE_REASON);

  const docs = await readDocs(rows.map((s) => s.documentId));
  for (const s of rows) {
    const d = docs.get(s.documentId);
    if (!d || d.archivedAt) return skipped(sid, rows, actor, "stale", ARCHIVED_REASON);
    if (d.draftHash !== s.draftHash) return skipped(sid, rows, actor, "stale", STALE_REASON);
  }
  // taken offline, undone or published after scheduling (a take offline keeps the draft hash)
  const moved = await libsql.execute({
    sql: `SELECT 1 AS x FROM publish_log WHERE document_id IN (${rows.map(() => "?").join(", ")}) AND created_at > ? LIMIT 1`,
    args: [...rows.map((s) => s.documentId), rows[0].createdAt],
  });
  if (moved.rows.length) return skipped(sid, rows, actor, "stale", MOVED_REASON);

  let p;
  try {
    const args = {
      ids: rows.map((s) => ({ id: s.documentId, revision: docs.get(s.documentId).revision, draftHash: s.draftHash, confirmRepublish: s.confirmRepublish })),
      actor,
      logAction: "scheduled",
    };
    p = scheduleHooks.publish ? await scheduleHooks.publish(args, publish) : await publish(args);
  } catch (e) {
    if (e instanceof DocumentError && e.status < 500) {
      // a draft that changed under the publish itself is stale, anything else the founder must fix
      const status = e.code === "DOCUMENT_CHANGED" || e.code === "DRAFT_CHANGED" ? "stale" : "failed";
      return skipped(sid, rows, actor, status, status === "stale" ? STALE_REASON : `Not published: ${e.message}`);
    }
    // A 5xx can't say whether the publish went live (503 PUBLISH_UNKNOWN can
    // follow a commit), so the set stays "running" with its claim: after the
    // lease, recoverRunning settles it published (its own 'scheduled' log
    // rows) or puts it back to pending. Never back to pending here, where the
    // retry's "published after scheduling" check would call our own publish stale.
    throw e; // infrastructure: the queue retries
  }
  if (scheduleHooks.afterPublish) await scheduleHooks.afterPublish({ setId: sid, publishSetId: p.setId ?? null });
  await settle(sid, "published", { publishSetId: p.setId ?? null });
  slog("document_schedule_settled", { set: sid, status: "published", publish: p.setId ?? null, published: p.published.length, skipped: p.skipped.length });
  await audit({ actor, action: "storefront.publish", resource: p.release ? `release:${p.release.id}` : `set:${p.setId ?? sid}`, diff: { op: "scheduledPublish", schedule: sid, set: p.setId ?? null, documents: p.published.map((d) => d.id) } });
  if (p.published.length) await kickSearch();
  return { ok: true, setId: sid, status: "published", publishSetId: p.setId ?? null, published: p.published.map((d) => d.id) };
}

// The queue gave up on a set (lib/platform/worker.js): it must not look pending forever.
// A set left running may have gone live on its last attempt (a commit, then
// 503): then it settles published (audited, reindexed), never failed.
export async function settleDead(setId) {
  const sid = String(setId ?? "");
  const running = (await libsql.execute({ sql: "SELECT * FROM document_schedules WHERE set_id = ? AND status = 'running' ORDER BY rowid", args: [sid] })).rows.map(rowOf);
  if (running.length) {
    const went = await liveSince(running.map((s) => s.documentId), running[0].claimedAt);
    if (went && (await settleRecovered(sid, running, went.publishSetId))) return;
  }
  await libsql.execute({ sql: "UPDATE document_schedules SET status = 'failed', reason = ?, settled_at = ? WHERE set_id = ? AND status IN ('pending', 'running')", args: [DEAD_REASON, now(), sid] });
}

