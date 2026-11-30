// Phase 10 line 2 (History tab): the founder's words for a version's kind and
// for the publish-log events History shows between them. Pure (no imports),
// so the console's History tab (components/admin/history/historyModel.js) and
// the server (lib/documents/versions.js) read the same words.
export const KIND_WORDS = Object.freeze({
  published: "Published",
  checkpoint: "Saved automatically",
  undo_saved: "Kept draft",
  migrated: "Brought over from the old editor",
});

// publish_log actions shown as rows that can't be restored
export const EVENT_ACTIONS = Object.freeze({ unpublish: "offline", undo: "undone", scheduled: "scheduled" });
export const EVENT_WORDS = Object.freeze({
  offline: "Taken offline",
  undone: "Publish undone",
  scheduled: "Published on schedule",
});

export const HISTORY_PAGE = 50;
