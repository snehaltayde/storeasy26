// Phase 10 line 1 (PUB-07): the pure part of the in-place publishing controls
// (StateChip, SchedulePicker, ScheduledNotice). No React, no fetch: the
// suites (scripts/test-publish-ui.js) and the Dashboard card call these.
import { localInputToIso, whenWords } from "../../../../lib/admin/schedule.js";

export const MIN_AHEAD_MS = 5 * 60_000;
export const MAX_AHEAD_MS = 365 * 24 * 60 * 60_000;

export const SCHEDULE_WORDS = Object.freeze({
  publishLater: "Publish later",
  when: "When it goes live",
  pickTime: "Date and time (your time)",
  schedule: "Schedule",
  back: "Back",
  scheduling: "Scheduling…",
  cancelSchedule: "Cancel schedule",
  cancelling: "Cancelling…",
  publishNow: "Publish now",
  scheduleAgain: "Schedule again",
  dismiss: "Dismiss",
  reload: "Reload",
  askAdmin: "Ask an admin to publish.",
  needTime: "Pick a date and time.",
  tooSoon: "Pick a time at least 5 minutes from now.",
  tooLate: "Pick a time within a year from now.",
  changedElsewhere: "Changed somewhere else. Reload to see the latest, then schedule again.",
  running: "It's publishing now.",
  stale: "Not published: this changed after you scheduled it.",
  failed: "Not published.",
  readOnly: "Read-only access",
});

export { whenWords };

const isOpen = (s) => s && (s.status === "pending" || s.status === "running");

// The state chip: Live · Changes not published · Not published yet · Offline
// · Scheduled for <time>. doc: a getDocument document or a listDocuments row
// (offline: listDocuments' flag, or no live version and an undone one).
// null doc = still loading ("Checking…").
export function stateOf(doc, { timeZone } = {}) {
  if (!doc) return { key: "checking", label: "Checking…", tone: "neutral" };
  if (isOpen(doc.schedule)) return { key: "scheduled", label: `Scheduled for ${whenWords(doc.schedule.at, { timeZone })}`, tone: "info" };
  const offline = doc.offline === true || (!doc.live && doc.publishedVersionId == null && doc.undoneVersionId != null);
  if (offline) return { key: "offline", label: "Offline", tone: "neutral" };
  if (doc.live) return doc.unpublishedChanges ? { key: "changes", label: "Changes not published", tone: "warning" } : { key: "live", label: "Live", tone: "success" };
  return { key: "never", label: "Not published yet", tone: "neutral" };
}

// The picker's value ("YYYY-MM-DDTHH:MM", local) -> { iso, words } | { error }
export function pickTime(local, { nowMs = Date.now(), timeZone } = {}) {
  const iso = localInputToIso(local);
  if (!iso) return { error: SCHEDULE_WORDS.needTime };
  const ms = Date.parse(iso);
  if (ms < nowMs + MIN_AHEAD_MS) return { error: SCHEDULE_WORDS.tooSoon };
  if (ms > nowMs + MAX_AHEAD_MS) return { error: SCHEDULE_WORDS.tooLate };
  return { iso, words: `It goes live ${whenWords(iso, { timeZone })} (your time). Edits saved after this stop the schedule.` };
}

// schedulePublish's argument
export const scheduleRequest = (items, iso) => ({ ids: items.map((it) => ({ id: it.id, revision: it.revision, draftHash: it.draftHash, ...(it.confirmRepublish ? { confirmRepublish: true } : {}) })), at: iso });

// What a refused schedule or cancel says (documentsApi.call's result)
export function scheduleErrorOf(r, { timeZone } = {}) {
  if (!r || r.ok) return null;
  if (r.code === "DOCUMENT_CHANGED") return { words: SCHEDULE_WORDS.changedElsewhere, reload: true };
  if (r.code === "ALREADY_SCHEDULED") {
    const at = r.schedule?.at;
    return { words: at ? `Already scheduled for ${whenWords(at, { timeZone })}.` : r.message, cancelSetId: r.schedule?.setId ?? null };
  }
  if (r.code === "SCHEDULE_RUNNING") return { words: SCHEDULE_WORDS.running };
  return { words: r.message || SCHEDULE_WORDS.failed };
}

// The status line or notice for a document's schedule, or null.
//   pending/running: an info line (editing stops the schedule)
//   stale/failed:    a warning with Publish now / Schedule again / Dismiss
export function scheduleNoticeOf(schedule, { timeZone } = {}) {
  if (!schedule) return null;
  if (schedule.status === "running") return { tone: "info", words: SCHEDULE_WORDS.running, actions: [] };
  if (schedule.status === "pending") {
    return { tone: "info", words: `This is scheduled for ${whenWords(schedule.at, { timeZone })}. Saving new changes stops the schedule; schedule again to include them.`, actions: ["cancelSchedule"] };
  }
  if (schedule.status === "stale" || schedule.status === "failed") {
    return { tone: "warning", words: schedule.reason || (schedule.status === "stale" ? SCHEDULE_WORDS.stale : SCHEDULE_WORDS.failed), actions: ["publishNow", "scheduleAgain", "dismiss"] };
  }
  return null;
}

// Which actions a viewer gets: support none (nothing in the DOM), staff none
// with the ask-an-admin words, owners and admins every action.
export const noticeActionsFor = (notice, access) => (access?.canPublish === true ? notice?.actions || [] : []);
