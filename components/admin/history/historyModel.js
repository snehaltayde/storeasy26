// Phase 10 line 2: the History tab's pure parts (no React), shared by
// HistoryPanel (the Editor and the Studio's HistoryRail). Rendered tests load
// this file on its own.
//
//   HISTORY_WORDS                    every sentence the tab shows
//   historyRows({ versions, events }, { timeZone, nowMs })
//                                    versions and publish-log events, newest
//                                    first, in founder words; only versions
//                                    are restorable
//   relativeWhen(iso, nowMs)         "just now", "5 minutes ago", "3 days ago"
//   cursorOf(versions)               the `before` of the next page
//   mergePages(prev, page)           a "Show older" page added to what is shown
//   compareViewOf(result, base)      what Compare shows for a compareVersion answer
//   restoreOutcomeOf(result)         the words after Restore as draft
//   historyTarget({ base, openId })  the Studio rail's document: doc_design
//                                    when the Design tab was the rail's base
import { KIND_WORDS, EVENT_WORDS, HISTORY_PAGE } from "../../../lib/documents/history-words.js"; // relative, so plain node loads it
import { when } from "../editor/publish/publishModel.js";

export { KIND_WORDS, EVENT_WORDS, HISTORY_PAGE };

export const HISTORY_WORDS = Object.freeze({
  title: "History",
  empty: "No saved versions yet. Versions appear when you publish, and every few minutes while you edit.",
  footer: "Automatic saves keep the latest 20; published versions are kept for good.",
  liveNow: "Live now",
  showOlder: "Show older",
  loadFailed: "History couldn't be loaded. Nothing was changed.",
  tryAgain: "Try again",
  compareTitle: "Restoring this would change your draft like this:",
  compareLiveTitle: "Compared with what's live now, this version would change:",
  compareWithLive: "Compare with live",
  same: "Same as your draft.",
  sameAsLive: "Same as what's live now.",
  noLive: "Nothing is live yet, so there is nothing to compare with.",
  compareFailed: "This comparison couldn't be loaded. Nothing was changed.",
  restore: "Restore as draft",
  confirmTitle: "Restore this version as your draft?",
  confirm: "Your draft becomes this version. Your current draft is kept in History. Shoppers see no change until you publish.",
  confirmYes: "Restore as draft",
  cancel: "Cancel",
  restored: "Restored as your draft. Shoppers see no change until you publish.",
  pruned: "That earlier version no longer exists. Reload to see the versions you can restore.",
  conflict: "Changed somewhere else",
  conflictBody: "This was changed in another tab or by someone else, so nothing was restored. Reload to see the latest.",
  reload: "Reload",
  failed: "Something went wrong on our side, so nothing was restored. Try again.",
  notRestorable: "This is a record of what happened. It can't be restored.",
  pick: "Pick a version to see what restoring it would change.",
  listLabel: "Versions and events, newest first",
  eventTag: "Not a version",
  backToList: "Back to the list",
  titleOf: (label) => (label ? `History of ${label}` : "History"),
  backToEditing: "Back to editing",
});

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function relativeWhen(iso, nowMs = Date.now()) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((nowMs - t) / 1000));
  if (s < 60) return "just now";
  const unit = (n, w) => `${n} ${w}${n === 1 ? "" : "s"} ago`;
  if (s < 3600) return unit(Math.floor(s / 60), "minute");
  if (s < 86400) return unit(Math.floor(s / 3600), "hour");
  if (s < 30 * 86400) return unit(Math.floor(s / 86400), "day");
  return "";
}

// Newest first. A kept draft (undo_saved) shows its own note as its title
// ("Saved before Undo", "Kept from another tab") when it has one.
export function historyRows({ versions = [], events = [] } = {}, { timeZone, nowMs = Date.now() } = {}) {
  const rows = [];
  for (const v of Array.isArray(versions) ? versions : []) {
    if (!isObj(v)) continue;
    rows.push({
      key: `v:${v.id}`,
      id: v.id,
      type: "version",
      kind: v.kind,
      title: KIND_WORDS[v.kind] || "Saved",
      note: v.note || null,
      by: v.by || null,
      when: when(v.createdAt, { timeZone }),
      ago: relativeWhen(v.createdAt, nowMs),
      createdAt: v.createdAt,
      live: v.live === true,
      restorable: true,
    });
  }
  for (const e of Array.isArray(events) ? events : []) {
    if (!isObj(e) || !EVENT_WORDS[e.kind]) continue;
    rows.push({ key: `e:${e.id}`, id: e.id, type: "event", kind: e.kind, title: EVENT_WORDS[e.kind], note: null, by: e.by || null, when: when(e.createdAt, { timeZone }), ago: relativeWhen(e.createdAt, nowMs), createdAt: e.createdAt, live: false, restorable: false });
  }
  // stable: same-time rows keep the server's order, versions before events
  return rows.map((r, i) => [r, i]).sort(([a, i], [b, j]) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : i - j)).map(([r]) => r);
}

export function cursorOf(versions) {
  const last = Array.isArray(versions) && versions.length ? versions[versions.length - 1] : null;
  return last ? { at: last.createdAt, id: last.id } : null;
}

export function mergePages(prev, page) {
  const seen = new Set((prev?.versions || []).map((v) => v.id));
  const seenE = new Set((prev?.events || []).map((e) => e.id));
  return {
    versions: [...(prev?.versions || []), ...(page?.versions || []).filter((v) => !seen.has(v.id))],
    events: [...(prev?.events || []), ...(page?.events || []).filter((e) => !seenE.has(e.id))],
    more: page?.more === true,
  };
}

// result: documentsApi call()'s answer to compareVersion
export function compareViewOf(result, base = "draft") {
  const live = base === "live";
  if (!result?.ok) {
    if (result?.code === "NOT_FOUND") return { status: "pruned", words: HISTORY_WORDS.pruned };
    return { status: "error", words: result?.message || HISTORY_WORDS.compareFailed };
  }
  const d = result.data || {};
  if (d.noLive) return { status: "same", title: null, rows: [], words: HISTORY_WORDS.noLive };
  if (d.same || !Array.isArray(d.rows) || !d.rows.length) return { status: "same", title: null, rows: [], words: live ? HISTORY_WORDS.sameAsLive : HISTORY_WORDS.same };
  return { status: "rows", title: live ? HISTORY_WORDS.compareLiveTitle : HISTORY_WORDS.compareTitle, rows: d.rows.map((r) => r.words).filter(Boolean), words: null };
}

// result: the store's restoreVersion answer (documentsApi shapes)
export function restoreOutcomeOf(result) {
  if (result?.ok) return { kind: "ok", words: HISTORY_WORDS.restored };
  if (result?.conflict || result?.code === "DOCUMENT_CHANGED") return { kind: "conflict", title: HISTORY_WORDS.conflict, words: HISTORY_WORDS.conflictBody };
  if (result?.code === "NOT_FOUND") return { kind: "pruned", words: HISTORY_WORDS.pruned };
  // TITLE_NOT_EDITABLE (gateNewNames) and every other refusal: the server's own words
  return { kind: "refused", words: result?.message || HISTORY_WORDS.failed };
}

export const DESIGN_DOC = "doc_design";
export function historyTarget({ base = "sections", openId = null } = {}) {
  return base === "design" ? DESIGN_DOC : openId || null;
}
