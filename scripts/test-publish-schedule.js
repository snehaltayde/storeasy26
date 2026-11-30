// Phase 10 line 1 suite (PUB-07): Publish later (lib/documents/schedule.js)
// through the real console API (lib/admin/documents-api.js: real requireAdmin,
// real sessions, real tenant databases with every migration) and the real
// queue (lib/platform/jobs.js, lib/platform/worker.js). File databases only.
//
//   pnpm test:publish-schedule
// request-cache must load before any app module that imports react.
import "./support/request-cache.js";
import { readFile, rm } from "node:fs/promises";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..");

registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) return next(pathToFileURL(join(ROOT, spec.slice(2) + (/\.\w+$/.test(spec) ? "" : ".js"))).href, ctx);
    if (/^next\/(headers|server|navigation)$/.test(spec)) return next(`${spec}.js`, ctx);
    return next(spec, ctx);
  },
});
process.env.RATE_LIMIT_DISABLED = "1";
process.env.TURSO_DB_URL = "";
process.env.TURSO_DB_AUTH_TOKEN = "";
process.env.DATABASE_URL = "file:.test-ps-default.db";
process.env.PLATFORM_DB_URL = "file:.test-ps-platform.db";
process.env.PLATFORM_DB_TOKEN = "";
process.env.PLATFORM_SECRET = "test-platform-secret";
process.env.PLATFORM_CACHE_MS = "50";
process.env.PLATFORM_SITE_HOSTS = "";

const STORES = ["one", "two"];
const FILES = [".test-ps-default.db", ".test-ps-platform.db", ...STORES.map((s) => `.test-ps-${s}.db`)];
for (const f of FILES) await rm(join(ROOT, f), { force: true });

const started = Date.now();
const { createClient } = await import("@libsql/client");
const C = await import("../lib/platform/control.js");
const S = await import("../lib/platform/sessions.js");
const I = await import("../lib/platform/identity.js");
const { withTenant } = await import("../lib/tenant-context.js");
const { loadMigrations, runMigrations } = await import("../lib/platform/migrate.js");
const Docs = await import("../lib/documents/service.js");
const Sch = await import("../lib/documents/schedule.js");
const W = await import("../lib/platform/worker.js");
const { handleDocumentsPut } = await import("../lib/admin/documents-api.js");
const { SHAPES } = await import("../lib/admin/documents-api-shapes.js");
const R = await import("../lib/registry/index.js");
const Res = await import("../lib/content/resolve.js");

let pass = 0;
let fail = 0;
async function t(name, fn) {
  Sch.scheduleHooks.afterClaim = null;
  Sch.scheduleHooks.afterPublish = null;
  Sch.scheduleHooks.publish = null;
  Sch.scheduleHooks.beforeRecoverSettle = null;
  Sch.scheduleHooks.kickSearch = null;
  try {
    await fn();
    pass++;
    console.log(`✓ ${name}`);
  } catch (e) {
    fail++;
    console.error(`✗ ${name}\n   ${e?.stack?.split("\n").slice(0, 4).join("\n   ") || e}`);
  } finally {
    Sch.scheduleHooks.afterClaim = null;
    Sch.scheduleHooks.afterPublish = null;
    Sch.scheduleHooks.publish = null;
    Sch.scheduleHooks.beforeRecoverSettle = null;
    Sch.scheduleHooks.kickSearch = null;
  }
}
const canon = (v) => R.stableStringify(v === undefined ? null : JSON.parse(JSON.stringify(v)));
const eq = (got, want, label = "") => {
  if (canon(got) !== canon(want)) throw new Error(`${label} expected ${canon(want).slice(0, 700)}, got ${canon(got).slice(0, 700)}`);
};
const ok = (cond, label = "") => {
  if (!cond) throw new Error(`${label} expected truthy`);
};
function sameKeys(got, want, optional = [], path = "") {
  if (Array.isArray(want)) {
    ok(Array.isArray(got), `${path || "body"} is a list`);
    if (want.length && got.length) sameKeys(got[0], want[0], optional, `${path}[]`);
    return;
  }
  if (want === null || typeof want !== "object" || got === null) return;
  const opt = (k) => optional.includes(`${path ? `${path}.` : ""}${k}`);
  const missing = Object.keys(want).filter((k) => !(k in got) && !opt(k));
  const extra = Object.keys(got).filter((k) => !(k in want));
  ok(!missing.length && !extra.length, `${path || "body"}: missing [${missing}], extra [${extra}]`);
}
const likeShape = (r, o, label) => {
  eq(r.status, o.status, `${label} status (${JSON.stringify(r.body).slice(0, 300)}):`);
  sameKeys(r.body, o.body, o.optional || []);
  if (o.body.code) eq(r.body.code, o.body.code, `${label} code:`);
};

// --- stores and people ------------------------------------------------------------------
await C.migratePlatform(await readFile(join(ROOT, "lib/platform/schema.sql"), "utf8"));
await runMigrations(C.platformDb(), await loadMigrations("platform"), {});
const schema = await readFile(join(ROOT, "lib/schema.sql"), "utf8");
const MIGRATIONS = await loadMigrations("tenant");
const raw = {};
const TEN = {};
const U = {
  owner: await I.createUser({ email: "owner@ps.test", name: "Asha Rao", password: "owner-pass-sched" }),
  admin: await I.createUser({ email: "admin@ps.test", name: "Meera", password: "admin-pass-sched" }),
  staff: await I.createUser({ email: "staff@ps.test", name: "Ravi", password: "staff-pass-sched" }),
  support: await I.createUser({ email: "support@ps.test", name: "Kiran", password: "support-pass-sched" }),
};
async function addStore(s) {
  const url = `file:.test-ps-${s}.db`;
  const client = createClient({ url });
  await client.executeMultiple(schema);
  await runMigrations(client, MIGRATIONS);
  await client.execute("UPDATE cms_state SET mode = 'documents' WHERE id = 1");
  raw[s] = client;
  await C.upsertTenant({ id: `ps${s}`, name: `PS ${s}`, domains: [`ps${s}.test`], dbUrl: url, config: { site: { name: `PS ${s} Store` }, site_url: `https://ps${s}.test` }, secrets: {} });
  TEN[s] = await C.getTenant(`ps${s}`);
}
for (const s of STORES) await addStore(s);
for (const role of ["owner", "admin", "staff", "support"]) await I.addMembership(U[role].id, "psone", role);
await I.addMembership(U.owner.id, "pstwo", "owner");
const tok = async (u) => (await S.createSession({ userId: u.id, kind: "merchant", ttlMs: 600_000 })).token;
const AS = {};
for (const role of Object.keys(U)) AS[role] = await tok(U[role]);

const req = (tenant, cookie, body) => ({
  cookies: { get: (name) => (name === "_admin" && cookie ? { value: cookie } : undefined) },
  headers: { get: (k) => ({ host: `${tenant.id}.test`, origin: `https://${tenant.id}.test` })[k.toLowerCase()] ?? null },
  json: async () => body,
});
const api = (body, { as = AS.owner, store = "one" } = {}) => withTenant(TEN[store], () => handleDocumentsPut(req(TEN[store], as, body)));
const inT = (fn, store = "one") => withTenant(TEN[store], fn);
const sql = async (q, args = [], store = "one") => (await raw[store].execute({ sql: q, args })).rows.map((r) => ({ ...r }));
const psql = async (q, args = []) => (await C.platformDb().execute({ sql: q, args })).rows.map((r) => ({ ...r }));

const body = (type, { sections, meta } = {}) => {
  const b = R.emptyBody(type);
  if (sections) b.sections = sections;
  if (meta) b.meta = { ...b.meta, ...meta };
  return b;
};
const textSec = (id, title, words) => {
  const s = R.newSection("text", { id });
  return { ...s, settings: { ...s.settings, title, body: [words] } };
};
const page = (slug, title, words) => body("page", { meta: { slug, title }, sections: [textSec("sec_t1", title, words)] });
const create = async (type, extra = {}, store = "one") => {
  const r = await api({ createDocument: { type, ...extra } }, { store });
  eq(r.status, 200, `create ${type}: ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body.document;
};
const current = (id, store = "one") => inT(() => Docs.getDocument(id), store);
const save = async (id, b, store = "one") => {
  const d = await current(id, store);
  const r = await api({ saveDraft: { id, body: b }, revision: d.revision }, { store });
  eq(r.status, 200, `save ${id}: ${JSON.stringify(r.body).slice(0, 400)}`);
  return r.body.document;
};
const publishNow = async (id, store = "one") => {
  const d = await current(id, store);
  const r = await api({ publish: { id, draftHash: d.draftHash }, revision: d.revision }, { store });
  eq(r.status, 200, `publish ${id}: ${JSON.stringify(r.body).slice(0, 400)}`);
  return r.body;
};
const AHEAD = () => new Date(Date.now() + 60 * 60_000).toISOString();
const itemOf = async (id, store = "one") => {
  const d = await current(id, store);
  return { id, revision: d.revision, draftHash: d.draftHash };
};
const schedule = async (list, { as = AS.owner, at = AHEAD(), store = "one" } = {}) => {
  const ids = [];
  for (const id of list) ids.push(await itemOf(id, store));
  return api({ schedulePublish: { ids, at } }, { as, store });
};
const rowsOf = (setId, store = "one") => sql("SELECT * FROM document_schedules WHERE set_id = ? ORDER BY rowid", [setId], store);
const due = async (setId, store = "one") => {
  const past = new Date(Date.now() - 1000).toISOString();
  await sql("UPDATE document_schedules SET run_at = ? WHERE set_id = ?", [past, setId], store);
  await psql("UPDATE jobs SET run_after = ? WHERE idempotency_key = ?", [past, Sch.jobKey(setId, TEN[store].id)]);
};
const run = (setId, store = "one") => inT(() => Sch.runSchedule(setId), store);
const liveText = async (slug, store = "one") => (await inT(() => Res.resolvedContentPage(slug), store))?.sections?.[0]?.body ?? null;
const auditRows = (resource) => psql("SELECT actor, actor_kind, action, resource, diff FROM audit_log WHERE resource = ? ORDER BY rowid", [resource]);

// open both stores with a home page (a closed store can't be scheduled)
for (const s of STORES) {
  const home = await create("home", { body: body("home", { sections: [textSec("sec_h1", "Welcome", "Hello.")] }) }, s);
  await publishNow(home.id, s);
}
// a live page with a changed draft, made fresh for each case
let n = 0;
async function changedPage(store = "one") {
  n++;
  const slug = `sched-${n}`;
  const d = await create("page", { body: page(slug, `Page ${n}`, "Live words.") }, store);
  await publishNow(d.id, store);
  await save(d.id, page(slug, `Page ${n}`, "Scheduled words."), store);
  return { id: d.id, slug };
}

// =========================================================================================
console.log("— roles");

await t("schedulePublish: owner and admin 200; staff and support 403; signed out 401 (through the real handler)", async () => {
  for (const role of ["owner", "admin"]) {
    const p = await changedPage();
    const r = await schedule([p.id], { as: AS[role] });
    likeShape(r, SHAPES.schedulePublish.outcomes.ok, role);
    const rows = await rowsOf(r.body.schedule.setId);
    eq(rows.map((x) => [x.document_id, x.status, x.created_by]), [[p.id, "pending", `merchant:${U[role].id}`]], `${role} rows:`);
  }
  const p = await changedPage();
  for (const role of ["staff", "support"]) {
    const r = await schedule([p.id], { as: AS[role] });
    eq(r.status, 403, `${role}: ${JSON.stringify(r.body)}`);
  }
  eq((await schedule([p.id], { as: null })).status, 401, "signed out:");
  eq((await sql("SELECT COUNT(*) AS c FROM document_schedules WHERE document_id = ?", [p.id]))[0].c, 0, "nothing written for a refused role:");
});

await t("cancelSchedule: owner and admin 200; staff and support 403; signed out 401; another store's set 404", async () => {
  for (const role of ["owner", "admin"]) {
    const p = await changedPage();
    const s = (await schedule([p.id])).body.schedule;
    const r = await api({ cancelSchedule: { setId: s.setId } }, { as: AS[role] });
    likeShape(r, SHAPES.cancelSchedule.outcomes.ok, role);
    eq((await rowsOf(s.setId)).map((x) => x.status), ["cancelled"], `${role} cancelled:`);
    eq((await psql("SELECT COUNT(*) AS c FROM jobs WHERE idempotency_key = ?", [Sch.jobKey(s.setId, "psone")]))[0].c, 0, "its job is gone:");
  }
  const p = await changedPage();
  const s = (await schedule([p.id])).body.schedule;
  for (const role of ["staff", "support"]) eq((await api({ cancelSchedule: { setId: s.setId } }, { as: AS[role] })).status, 403, role);
  eq((await api({ cancelSchedule: { setId: s.setId } }, { as: null })).status, 401, "signed out:");
  const other = await api({ cancelSchedule: { setId: s.setId } }, { store: "two" });
  likeShape(other, SHAPES.cancelSchedule.outcomes.notFound, "another store");
  eq((await rowsOf(s.setId)).map((x) => x.status), ["pending"], "still pending:");
  await api({ cancelSchedule: { setId: s.setId } });
});

// =========================================================================================
console.log("— bad requests");

await t("the time window: under 5 minutes, past, over a year or not UTC ISO is 400 TIME_OUT_OF_RANGE; malformed bodies 400", async () => {
  const p = await changedPage();
  for (const at of [new Date(Date.now() + 60_000).toISOString(), new Date(Date.now() - 60_000).toISOString(), new Date(Date.now() + 366 * 86400_000).toISOString(), "tomorrow", "2026-12-01T10:00:00+05:30"]) {
    likeShape(await schedule([p.id], { at }), SHAPES.schedulePublish.outcomes.timeOutOfRange, at);
  }
  const it = await itemOf(p.id);
  for (const b of [{ schedulePublish: { ids: [], at: AHEAD() } }, { schedulePublish: { ids: [it] } }, { schedulePublish: { ids: [{ id: p.id }], at: AHEAD() } }, { schedulePublish: { ids: [it, it], at: AHEAD() } }, { schedulePublish: { ids: [it], at: AHEAD() }, revision: 1 }, { cancelSchedule: "x" }]) {
    eq((await api(b)).status, 400, JSON.stringify(b).slice(0, 80));
  }
  eq((await sql("SELECT COUNT(*) AS c FROM document_schedules WHERE document_id = ?", [p.id]))[0].c, 0, "nothing written:");
});

await t("409s: a changed revision or draft is DOCUMENT_CHANGED; nothing to publish is NO_CHANGES; a second schedule is ALREADY_SCHEDULED", async () => {
  const p = await changedPage();
  const it = await itemOf(p.id);
  likeShape(await api({ schedulePublish: { ids: [{ ...it, revision: it.revision - 1 }], at: AHEAD() } }), SHAPES.schedulePublish.outcomes.changed, "revision");
  likeShape(await api({ schedulePublish: { ids: [{ ...it, draftHash: "h_other" }], at: AHEAD() } }), SHAPES.schedulePublish.outcomes.changed, "draft");
  const live = await changedPage();
  await publishNow(live.id);
  likeShape(await schedule([live.id]), SHAPES.schedulePublish.outcomes.noChanges, "no changes");
  const first = await schedule([p.id]);
  eq(first.status, 200, "first:");
  const second = await schedule([p.id]);
  likeShape(second, SHAPES.schedulePublish.outcomes.alreadyScheduled, "second");
  eq(second.body.schedule, { setId: first.body.schedule.setId, at: first.body.schedule.at }, "names the schedule:");
  await api({ cancelSchedule: { setId: first.body.schedule.setId } });
  eq((await api({ cancelSchedule: { setId: first.body.schedule.setId } })).status, 404, "a cancelled set again:");
});

await t("422: publish blockers are refused at schedule time with Publish's own words", async () => {
  const d = await create("page", { body: page("sched-blocked", "Blocked", "Live words.") });
  await publishNow(d.id);
  const bad = page("sched-blocked", "Blocked", "x");
  bad.meta.title = "";
  await save(d.id, bad);
  const cur = await current(d.id);
  const pub = await api({ publish: { id: d.id, draftHash: cur.draftHash }, revision: cur.revision });
  eq(pub.status, 422, `publish refuses: ${JSON.stringify(pub.body).slice(0, 200)}`);
  const r = await schedule([d.id]);
  eq([r.status, r.body.code, r.body.error], [422, pub.body.code, pub.body.error], "the same refusal:");
  eq((await sql("SELECT COUNT(*) AS c FROM document_schedules WHERE document_id = ?", [d.id]))[0].c, 0, "nothing written:");
});

await t("a store that isn't open yet can't be scheduled (409 STORE_NOT_OPEN)", async () => {
  await addStore("closed");
  await I.addMembership(U.owner.id, "psclosed", "owner");
  const home = await create("home", { body: body("home", { sections: [textSec("sec_h1", "Welcome", "Hello.")] }) }, "closed");
  likeShape(await schedule([home.id], { store: "closed" }), SHAPES.schedulePublish.outcomes.storeNotOpen, "closed store");
});

// =========================================================================================
console.log("— runs");

await t("the job publishes when the hash matches: publish_log action 'scheduled', audit as the scheduler; before it, shoppers see the live version", async () => {
  const p = await changedPage();
  const r = await schedule([p.id], { as: AS.admin });
  const setId = r.body.schedule.setId;
  eq(await liveText(p.slug), ["Live words."], "least-trusted shopper before the run:");
  const audits = await auditRows(`set:${setId}`);
  eq(audits.map((a) => [a.actor, JSON.parse(a.diff).op]), [[U.admin.id, "schedulePublish"]], "the schedule's audit row:");
  // the job: not due yet, so the queue leaves it
  const job = (await psql("SELECT id, type, tenant_id, run_after FROM jobs WHERE idempotency_key = ?", [Sch.jobKey(setId, "psone")]))[0];
  eq([job.type, job.tenant_id, job.run_after], ["document_schedule", "psone", r.body.schedule.at], "the job:");
  eq(await W.runJobById(job.id), null, "not leasable before run_at:");
  await due(setId);
  const res = await W.runJobById(job.id);
  eq([res.ok, res.result.status], [true, "published"], `the worker ran it: ${JSON.stringify(res).slice(0, 300)}`);
  eq(await liveText(p.slug), ["Scheduled words."], "live after the run:");
  const rows = await rowsOf(setId);
  eq(rows.map((x) => x.status), ["published"], "settled:");
  ok(rows[0].publish_set_id && rows[0].settled_at, "publish_set_id and settled_at");
  const log = await sql("SELECT action, actor, set_id FROM publish_log WHERE document_id = ? ORDER BY rowid", [p.id]);
  eq(log.at(-1), { action: "scheduled", actor: `merchant:${U.admin.id}`, set_id: rows[0].publish_set_id }, "the publish_log row:");
  const after = await psql("SELECT actor, action, resource, diff FROM audit_log WHERE diff LIKE ? AND diff LIKE '%scheduledPublish%' ORDER BY rowid", [`%${setId}%`]);
  ok(/^release:rel_/.test(after[0]?.resource), `a page publish is audited on its release: ${after[0]?.resource}`);
  eq(after.map((a) => [a.actor, a.action, JSON.parse(a.diff).op, JSON.parse(a.diff).schedule]), [[U.admin.id, "storefront.publish", "scheduledPublish", setId]], "the run's audit row:");
  // Undo works on a scheduled publish like any publish
  const recent = (await api({ listRecentlyPublished: { limit: 50 } })).body.rows.find((x) => x.documentId === p.id && x.canUndo);
  ok(recent && recent.action === "scheduled", "Recently published offers Undo of the scheduled row");
});

await t("stale after a save: nothing goes live, status stale with words, audit scheduledPublishSkipped", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await save(p.id, page(p.slug, "Edited", "Edited after scheduling."));
  await due(setId);
  const res = await run(setId);
  eq([res.status, res.reason], ["stale", Sch.STALE_REASON], "stale:");
  eq(await liveText(p.slug), ["Live words."], "nothing went live:");
  eq((await rowsOf(setId)).map((x) => [x.status, x.reason]), [["stale", Sch.STALE_REASON]], "row:");
  eq((await auditRows(`set:${setId}`)).map((a) => JSON.parse(a.diff).op), ["schedulePublish", "scheduledPublishSkipped"], "audit:");
  const doc = (await api({ getDocument: p.id })).body.document;
  eq([doc.schedule.status, doc.schedule.reason], ["stale", Sch.STALE_REASON], "getDocument shows it:");
  // Dismiss is a cancel
  eq((await api({ cancelSchedule: { setId } })).status, 200, "dismiss:");
  eq((await api({ getDocument: p.id })).body.document.schedule, null, "gone after dismiss:");
});

await t("failed after the scheduler is demoted: nothing goes live", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id], { as: AS.admin })).body.schedule.setId;
  await I.setMemberRole(U.admin.id, "psone", "staff");
  try {
    await due(setId);
    const res = await run(setId);
    eq([res.status, res.reason], ["failed", "The person who scheduled this can no longer publish."], "failed:");
    eq(await liveText(p.slug), ["Live words."], "nothing went live:");
  } finally {
    await I.setMemberRole(U.admin.id, "psone", "admin");
  }
});

// =========================================================================================
console.log("— races");

await t("a double run publishes at most once", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await due(setId);
  const [a, b] = await Promise.all([run(setId), run(setId)]);
  eq([a.status, b.status].sort(), ["published", "taken"].sort(), "one ran:");
  eq((await sql("SELECT COUNT(*) AS c FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].c, 1, "one scheduled row:");
  eq((await run(setId)).status, "published", "a replay does nothing:");
});

await t("cancel racing the job: a running set refuses the cancel (409 SCHEDULE_RUNNING); a cancelled set never runs", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await due(setId);
  let during = null;
  Sch.scheduleHooks.afterClaim = async () => {
    during = await api({ cancelSchedule: { setId } });
  };
  eq((await run(setId)).status, "published", "the run wins:");
  likeShape(during, SHAPES.cancelSchedule.outcomes.running, "cancel during the run");
  const q = await changedPage();
  const set2 = (await schedule([q.id])).body.schedule.setId;
  await api({ cancelSchedule: { setId: set2 } });
  await due(set2);
  eq((await run(set2)).status, "cancelled", "a cancelled set:");
  eq(await liveText(q.slug), ["Live words."], "nothing went live:");
});

await t("a crash after the claim: inside the lease the job is requeued; after it, a set that never published goes back to pending and runs again", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await due(setId);
  Sch.scheduleHooks.afterClaim = async () => {
    throw new Error("crash after the claim");
  };
  let crashed = false;
  await run(setId).catch(() => (crashed = true));
  Sch.scheduleHooks.afterClaim = null;
  ok(crashed, "the run crashed");
  const [row] = await rowsOf(setId);
  ok(row.status === "running" && row.claimed_at, "left running with claimed_at");
  const inLease = await run(setId);
  eq([inLease.status, inLease.requeue, inLease.runAfter], ["running", true, new Date(Date.parse(row.claimed_at) + 120_000).toISOString()], "inside the lease: requeued until it ends:");
  eq(await liveText(p.slug), ["Live words."], "nothing live yet:");
  const later = await inT(() => Sch.runSchedule(setId, { nowMs: Date.parse(row.claimed_at) + 121_000 }));
  eq(later.status, "published", `after the lease it runs again: ${JSON.stringify(later)}`);
  eq(await liveText(p.slug), ["Scheduled words."], "live:");
  eq((await sql("SELECT COUNT(*) AS c FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].c, 1, "published once:");
});

await t("a crash after the publish: after the lease the set settles published with that publish's set, never publishing twice", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await due(setId);
  Sch.scheduleHooks.afterPublish = async () => {
    throw new Error("crash after the publish");
  };
  await run(setId).catch(() => {});
  Sch.scheduleHooks.afterPublish = null;
  const [row] = await rowsOf(setId);
  eq(row.status, "running", "left running:");
  eq(await liveText(p.slug), ["Scheduled words."], "the publish went live before the crash:");
  const log = await sql("SELECT set_id FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]);
  const r = await inT(() => Sch.runSchedule(setId, { nowMs: Date.parse(row.claimed_at) + 121_000 }));
  eq([r.status, r.publishSetId], ["published", log[0].set_id], "settled with that set:");
  eq((await rowsOf(setId)).map((x) => [x.status, x.publish_set_id]), [["published", log[0].set_id]], "row:");
  eq((await sql("SELECT COUNT(*) AS c FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].c, 1, "not published twice:");
  // cancel and a new schedule work again
  await save(p.id, page(p.slug, "Again", "Again."));
  eq((await schedule([p.id])).status, 200, "a new schedule is allowed:");
});

await t("a publish that commits and then answers 503 PUBLISH_UNKNOWN stays running; after the lease it settles published, never stale, and never publishes twice", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await due(setId);
  Sch.scheduleHooks.publish = async (args, real) => {
    await real(args);
    throw new Docs.DocumentError(503, "PUBLISH_UNKNOWN", "We couldn't tell whether it went live.");
  };
  let threw = null;
  await run(setId).catch((e) => (threw = e));
  Sch.scheduleHooks.publish = null;
  eq(threw?.code, "PUBLISH_UNKNOWN", "the queue sees the 5xx:");
  const [row] = await rowsOf(setId);
  ok(row.status === "running" && row.claimed_at, "left running with its claim");
  eq(await liveText(p.slug), ["Scheduled words."], "it went live:");
  const inLease = await run(setId);
  eq([inLease.status, inLease.requeue], ["running", true], "a retry inside the lease waits:");
  let kicked = 0;
  Sch.scheduleHooks.kickSearch = async () => kicked++;
  const r = await inT(() => Sch.runSchedule(setId, { nowMs: Date.parse(row.claimed_at) + 121_000 }));
  eq(r.status, "published", `settled published: ${JSON.stringify(r)}`);
  eq((await rowsOf(setId)).map((x) => x.status), ["published"], "row (never stale):");
  const logSet = (await sql("SELECT set_id FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].set_id;
  const a = (await auditRows(`set:${logSet}`)).filter((x) => JSON.parse(x.diff).op === "scheduledPublish");
  eq(a.length, 1, "one scheduledPublish audit row:");
  eq([a[0].actor, a[0].action, JSON.parse(a[0].diff).documents, JSON.parse(a[0].diff).recovered], [U.owner.id, "storefront.publish", [p.id], true], "audited as the scheduler:");
  eq(kicked, 1, "the search reindex was kicked:");
  eq((await sql("SELECT COUNT(*) AS c FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].c, 1, "published once:");
  const again = await inT(() => Sch.runSchedule(setId, { nowMs: Date.parse(row.claimed_at) + 240_000 }));
  eq(again.status, "published", "a later replay changes nothing:");
  eq((await sql("SELECT COUNT(*) AS c FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].c, 1, "still once:");
});

await t("a 5xx that didn't commit: running until the lease ends, then back to pending, and it publishes exactly once", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await due(setId);
  Sch.scheduleHooks.publish = async () => {
    throw new Docs.DocumentError(503, "PUBLISH_UNKNOWN", "We couldn't tell whether it went live.");
  };
  await run(setId).catch(() => {});
  Sch.scheduleHooks.publish = null;
  const [row] = await rowsOf(setId);
  eq(row.status, "running", "left running:");
  eq(await liveText(p.slug), ["Live words."], "nothing went live:");
  const r = await inT(() => Sch.runSchedule(setId, { nowMs: Date.parse(row.claimed_at) + 121_000 }));
  eq(r.status, "published", `after the lease: back to pending, then published: ${JSON.stringify(r)}`);
  eq(r.recovered, undefined, "a real run, not a recovery:");
  eq(await liveText(p.slug), ["Scheduled words."], "live:");
  eq((await sql("SELECT COUNT(*) AS c FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].c, 1, "published once:");
});

await t("a recovery that loses the race (rowsAffected 0) reports what the set is now and writes no audit row of its own", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await due(setId);
  Sch.scheduleHooks.publish = async (args, real) => {
    await real(args);
    throw new Docs.DocumentError(503, "PUBLISH_UNKNOWN", "We couldn't tell whether it went live.");
  };
  await run(setId).catch(() => {});
  Sch.scheduleHooks.publish = null;
  const [row] = await rowsOf(setId);
  // another runner settles it between the check and the guarded UPDATE
  Sch.scheduleHooks.beforeRecoverSettle = async () => sql("UPDATE document_schedules SET status = 'published', settled_at = ? WHERE set_id = ?", [new Date().toISOString(), setId]);
  let kicked = 0;
  Sch.scheduleHooks.kickSearch = async () => kicked++;
  const r = await inT(() => Sch.runSchedule(setId, { nowMs: Date.parse(row.claimed_at) + 121_000 }));
  eq([r.status, r.recovered], ["published", undefined], `reports the set as it is: ${JSON.stringify(r)}`);
  const logSet = (await sql("SELECT set_id FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].set_id;
  eq((await auditRows(`set:${logSet}`)).filter((x) => JSON.parse(x.diff).op === "scheduledPublish").length, 0, "no audit row from the loser:");
  eq(kicked, 0, "no reindex from the loser:");
});

await t("the queue gives up on a set whose last attempt committed and then answered 503: settleDead settles it published (audited), never failed", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  await due(setId);
  Sch.scheduleHooks.publish = async (args, real) => {
    await real(args);
    throw new Docs.DocumentError(503, "PUBLISH_UNKNOWN", "We couldn't tell whether it went live.");
  };
  await run(setId).catch(() => {});
  Sch.scheduleHooks.publish = null;
  let kicked = 0;
  Sch.scheduleHooks.kickSearch = async () => kicked++;
  await inT(() => Sch.settleDead(setId));
  eq((await rowsOf(setId)).map((x) => [x.status, x.reason]), [["published", null]], "published, not failed:");
  const logSet = (await sql("SELECT set_id FROM publish_log WHERE document_id = ? AND action = 'scheduled'", [p.id]))[0].set_id;
  eq((await auditRows(`set:${logSet}`)).filter((x) => JSON.parse(x.diff).op === "scheduledPublish").length, 1, "audited:");
  eq(kicked, 1, "reindexed:");
  // and one that never went live still settles failed
  const q = await changedPage();
  const s2 = (await schedule([q.id])).body.schedule.setId;
  await due(s2);
  Sch.scheduleHooks.publish = async () => {
    throw new Docs.DocumentError(503, "PUBLISH_UNKNOWN", "We couldn't tell whether it went live.");
  };
  await run(s2).catch(() => {});
  Sch.scheduleHooks.publish = null;
  await inT(() => Sch.settleDead(s2));
  eq((await rowsOf(s2)).map((x) => x.status), ["failed"], "nothing went live: failed:");
});

await t("taken offline after scheduling: the run is stale (nothing goes live again), in founder words", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  const d = await current(p.id);
  eq((await api({ unpublish: { id: p.id }, revision: d.revision })).status, 200, "taken offline:");
  await due(setId);
  const r = await run(setId);
  eq([r.status, r.reason], ["stale", "Not published: it was taken offline or published after you scheduled it."], "stale:");
  eq(await liveText(p.slug), null, "still offline:");
});

await t("the founder's own confirmRepublish is stored as given (Publish's refusal without it; 1 with it, 0 without), and the run passes it on", async () => {
  const p = await changedPage();
  await publishNow(p.id);
  const d = await current(p.id);
  eq((await api({ unpublish: { id: p.id }, revision: d.revision })).status, 200, "offline:");
  // scheduling the undone version again needs the founder's yes (Publish's own refusal)
  const refused = await schedule([p.id]);
  eq([refused.status, refused.body.code], [409, "REPUBLISH_CONFIRM_NEEDED"], "the dry run asks:");
  const it = await itemOf(p.id);
  const yes = await api({ schedulePublish: { ids: [{ ...it, confirmRepublish: true }], at: AHEAD() } });
  eq(yes.status, 200, `with the yes: ${JSON.stringify(yes.body).slice(0, 200)}`);
  const rows = await rowsOf(yes.body.schedule.setId);
  eq(rows.map((x) => x.confirm_republish), [1], "stored:");
  await api({ cancelSchedule: { setId: yes.body.schedule.setId } });
  const no = await changedPage();
  eq((await rowsOf((await schedule([no.id])).body.schedule.setId)).map((x) => x.confirm_republish), [0], "no yes, stored as 0:");
});

// =========================================================================================
console.log("— reads");

await t("support's listDocuments shows schedule with a plain name only; staff and support see it too", async () => {
  const p = await changedPage();
  const r = await schedule([p.id]);
  for (const role of ["support", "staff", "owner"]) {
    const l = await api({ listDocuments: { type: "page" } }, { as: AS[role] });
    eq(l.status, 200, role);
    const row = l.body.documents.find((d) => d.id === p.id);
    eq(row.schedule, { setId: r.body.schedule.setId, at: r.body.schedule.at, status: "pending", by: "Asha Rao", reason: null }, `${role} schedule:`);
    ok(!JSON.stringify(row.schedule).includes("merchant:") && !JSON.stringify(row.schedule).includes(U.owner.id), "no raw actor id");
    const g = await api({ getDocument: p.id }, { as: AS[role] });
    likeShape(g, SHAPES.getDocument.outcomes.ok, `${role} getDocument`);
  }
  eq((await api({ listDocuments: { type: "page" } }, { store: "two" })).body.documents.some((d) => d.id === p.id), false, "another store sees none of it:");
  await api({ cancelSchedule: { setId: r.body.schedule.setId } });
});

await t("listSchedules: every open schedule with its document, stale and failed marked needsYou", async () => {
  const p = await changedPage();
  const setId = (await schedule([p.id])).body.schedule.setId;
  const list = await inT(() => Sch.listSchedules());
  const mine = list.find((x) => x.setId === setId);
  eq([mine.documentId, mine.type, mine.status, mine.by, mine.needsYou], [p.id, "page", "pending", "Asha Rao", false], "row:");
  ok(list.filter((x) => x.needsYou).every((x) => x.status === "stale" || x.status === "failed"), "needsYou only for stale or failed");
  await api({ cancelSchedule: { setId } });
});

await t("the migration: 0045 is additive and its one-pending index refuses a second pending row", async () => {
  const src = await readFile(join(ROOT, "migrations/tenant/0045_document_schedules.sql"), "utf8");
  ok(!/\b(DROP|ALTER|DELETE|UPDATE)\b/i.test(src.replace(/--.*$/gm, "")), "additive");
  const p = await changedPage();
  const it = await itemOf(p.id);
  const ins = (id) => sql("INSERT INTO document_schedules (id, set_id, document_id, revision, draft_hash, run_at, status, job_key, created_by, created_at) VALUES (?, 's', ?, ?, ?, ?, 'pending', 'k', 'x', ?)", [id, p.id, it.revision, it.draftHash, AHEAD(), new Date().toISOString()]);
  await ins("sch_a");
  let refused = false;
  try {
    await ins("sch_b");
  } catch {
    refused = true;
  }
  ok(refused, "a second pending row is refused");
  await sql("UPDATE document_schedules SET status = 'cancelled' WHERE id = 'sch_a'");
});

for (const f of FILES.concat(".test-ps-closed.db")) await rm(join(ROOT, f), { force: true });
console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - started) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
