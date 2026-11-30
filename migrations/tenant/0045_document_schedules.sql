-- Phase 10 line 1: Publish later. One row per document in a scheduled publish
-- (a set of 1..n documents). Additive and re-runnable. The schedule pins the
-- draft's hash: the run publishes only if the draft is still exactly that,
-- otherwise the row settles 'stale' and nothing goes live. At most one
-- pending (or running) schedule per document. Rows are never deleted.
CREATE TABLE IF NOT EXISTS document_schedules (
  id             TEXT PRIMARY KEY,   -- sch_<16 base32>
  set_id         TEXT NOT NULL,      -- one scheduled publish (1..n documents)
  document_id    TEXT NOT NULL,
  revision       INTEGER NOT NULL,
  draft_hash     TEXT NOT NULL,      -- pinned; run publishes only if unchanged
  run_at         TEXT NOT NULL,      -- ISO 8601 UTC
  status         TEXT NOT NULL,      -- pending | running | published | cancelled | stale | failed
  reason         TEXT,               -- founder words for stale/failed
  job_key        TEXT NOT NULL,      -- docsched:<tenantId>:<set_id>
  publish_set_id TEXT,               -- publish_log.set_id when it ran
  confirm_republish INTEGER NOT NULL DEFAULT 0, -- the founder's own "publish it again" yes
  claimed_at     TEXT,               -- when a run took it (pending -> running); a lease-expired claim is recovered
  created_by     TEXT NOT NULL,      -- "<kind>:<id>"
  created_at     TEXT NOT NULL,
  settled_at     TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS document_schedules_one_pending ON document_schedules(document_id) WHERE status IN ('pending','running');
CREATE INDEX IF NOT EXISTS document_schedules_set ON document_schedules(set_id);
CREATE INDEX IF NOT EXISTS document_schedules_doc ON document_schedules(document_id, created_at);
