# Phase 10: publishing where you edit

Both lines of `docs/FEATURES.md` "## Phase 10". Release **1.2.0** (adds features: a MINOR bump from 1.1.1). Planned by the architect on 2026-11-30; recommendations taken as approved (decisions in `docs/DECISIONS.md`).

## What exists today (checked in code, 2026-11-30)

| Area | Edited in | Publishes today via | Missing for line 1 |
|---|---|---|---|
| Pages, home, legal (route `page` documents; legal = privacy/terms slugs, `lib/documents/policy-pages.js`) | `/admin/studio` (`components/admin/studio/Studio.js`) | `StudioPublishDialog.js` multi-doc `publishSet`, `storefront.publish` only | Schedule, Undo, Take offline, state chip, History |
| Store design (`doc_design`) | Studio `DesignRail.js`; Themes `ThemeDraftBar.js` (kits write a design draft, `lib/themes/kits.js`) | Studio dialog or ThemeDraftBar `publishSet` | Schedule, Undo, History link |
| Product content, collection content | `/admin/editor?product=` / `?collection=` (`DocumentEditor.js`), from Catalog `ProductSheet.js` "Edit content" | `PublishPanel`, `UndoNotice`, `TakeOfflineConfirm`, `EarlierVersions` (collapsible + restore) | Schedule, a real History tab with diff, chip in Catalog |
| Offers, bundles | `/admin/offers`, `/admin/bundles` | Not release-gated; live on save with their own windows | Out of scope |
| Pins, placements | `config.theme_pin` after design publish; plugin placements have no draft | Not gated | Out of scope |
| Publishing area | `/admin/releases` → `PublishingPage` (WaitingList + `PublishingHistory`) | — | Removed |

- `/api/admin/releases` (documents-only; POST refuses STORE_USES_DOCUMENTS except `preview`) **stays** as an API.
- History backend exists: `listHistory` (storefront.read), `restoreVersion` (storefront.write) — restore goes to the draft only, keeps the replaced draft as a checkpoint, audited (`lib/admin/documents-api.js` ~463). Autosave checkpoints: one per 5 min per document, cap 20, referenced versions never pruned (`lib/documents/versions.js`). **No retention migration.**
- Diff code: `lib/documents/diff.js` (`diffBodies`, `firstPublishRows`), `lib/documents/changes.js` (`describeChanges`, founder words, overlay-aware). There is no `releaseDiff`.
- Document scheduling (PUB-07) never built. `publish_log.action` already allows `scheduled`; commit.js honours `l.action`. `enqueueJob({ runAfter, idempotencyKey })` and `cancelPendingJob(key)` exist (`lib/platform/jobs.js`); worker runs jobs inside `runAsTenant`.

### Every link to /admin/releases (all must change)
`lib/admin/nav.js:42` (item + `publish` badge) · `components/admin/dashboard/StoreStatus.js:96` · `app/(console)/admin/(authed)/releases/page.js` (+ `loading.js`) · `components/admin/releases/{PublishingPage,WaitingList,PublishingHistory}.js` · comments `DocumentEditor.js:1126`, `RecentlyPublished.js:13` · `scripts/drills/editor/run.mjs:251,275` · `scripts/drills/support/stray.mjs:79` · `scripts/support/admin-pages.js:47` · `scripts/support/read-controls.js:117,118,152` · `scripts/test-editor-routes.js:413,421,449` · `scripts/test-editor-shell.js:985-1017` · `scripts/test-editor-ui.js:307-312,536,564,585`.

## Line 1: publish in place

### Feature list (a floor)
1. Every document area has the same controls in its own screen — **Studio** (pages, home, legal, design), **Editor** (product/collection content), **Themes** (design draft bar):
   - **State chip:** Live · Changes not published · Not published yet · Offline · Scheduled for <time>.
   - **Publish:** single, or the existing multi-document confirm when the session touched several documents.
   - **Publish later** (schedule; date and time in the founder's local time, read back in plain words) and **Cancel schedule**.
   - **Undo last publish** (`undo`/`undoSet` via `UndoNotice`).
   - **Take offline** (`unpublish` via `TakeOfflineConfirm`, only for types `unpublish` allows).
2. Studio top bar: chip for the open document + a "Publishing" menu (Publish, Publish later, Undo last publish, Take offline, History). Publish later is a second button in `StudioPublishDialog`.
3. Schedule rules (server):
   - The time must be ≥5 minutes and ≤365 days ahead.
   - Every document in the set must be unarchived and have unpublished changes.
   - `revision` + `draftHash` must match, else 409 DOCUMENT_CHANGED.
   - A document may have no pending schedule already, else 409 ALREADY_SCHEDULED.
   - Publish blockers are validated at schedule time (422 with the same words as Publish).
   - The schedule pins the draftHash. **At run time it publishes only if the draft is still that hash**; otherwise the status becomes `stale` and nothing goes live.
4. Run:
   - Re-check that the scheduler still holds `storefront.publish` in this store; if not, `failed` with "The person who scheduled this can no longer publish."
   - Call the same `publish()` as the API with publish_log `action='scheduled'`.
   - Write an audit row as the scheduler. The same after-commit work as a manual publish (cache tags, theme pin, search outbox).
   - Claim `pending → running` with a guarded UPDATE before publishing, so it runs at most once.
5. Editing a scheduled document shows in that area's status line: "This is scheduled for <time>. Saving new changes stops the schedule; schedule again to include them." A `stale`/`failed` schedule shows a notice in its area: Publish now / Schedule again / Dismiss (= cancel).
6. **The Publishing area leaves the nav.** `/admin/releases` becomes a server `redirect("/admin/dashboard#publishing")`. The nav `publish` badge moves to the Studio item.
7. **Dashboard "Publishing" card** (every role with `storefront.read`), replacing the waiting list and the store-wide activity. Product/collection content open `/admin/editor?doc=`; pages/home/design open `/admin/studio?doc=`. There is no bulk publish on the Dashboard. `StoreStatus` "Unpublished changes" links to `#publishing`. The card has three groups:
   - (a) **Waiting to publish:** unarchived documents whose draft isn't live, with type, chip and a link into the area. 8 rows, then "N more" expands.
   - (b) **Scheduled:** time, who, and "Needs you" for stale or failed schedules.
   - (c) **Recently published:** the last 5 from `listRecentlyPublished`, read-only, each linking to that item's History tab.
8. Catalog `ProductsTable`/`CollectionsTable`/`ProductSheet` show the content state chip, including Scheduled.
9. Roles: staff see the chip, no Schedule, and "Ask an admin to publish." Support and operator support see chips and schedules read-only, with no controls in the DOM.

## Line 2: History tab per item

### Feature list (a floor)
1. **History tab** in the Studio left rail (next to Sections/Design; follows the open document, or `doc_design` when the Design tab is active) and in the Editor (replaces the "Earlier versions" collapsible). Deep link `?tab=history`. Themes and the Dashboard link to it.
2. **List:**
   - Newest first, 50 per page, "Show older" (cursor `before` = createdAt + id).
   - Each row: kind in founder words (Published · Saved automatically · Kept draft · Brought over from the old editor), who (`plainName`), when (local + relative), note, and a "Live now" marker.
   - Publish-log events are interleaved as non-restorable rows: Taken offline, Publish undone, Published on schedule.
3. **Compare:** selecting a row shows "Restoring this would change your draft like this:" with rows from `describeChanges(type, draftBody, versionBody)`.
   - Rows cover a section added/removed/moved/hidden and a field changed ("Name: back to Shopify's").
   - The design document uses `diffBodies` without `affects`.
   - "Same as your draft." when nothing differs.
   - A "Compare with live" toggle uses the live body as the base.
4. **Restore as draft:**
   - Calls the existing `restoreVersion` after a confirm: "Your draft becomes this version. Your current draft is kept in History. Shoppers see no change until you publish."
   - The area reloads the draft, and the chip shows Changes not published.
   - The `gateNewNames` refusal is shown in its own words.
   - The audit diff gains `versionId` and `kind`.
5. **Retention as built** (5-minute checkpoints, cap 20, published/migrated/kept never pruned). Tab footer: "Automatic saves keep the latest 20; published versions are kept for good."
6. Roles: support and staff read and compare. Staff restore (draft-only, `storefront.write`). Support gets no Restore button, and the server answers 403.

## Schema

**`migrations/tenant/0045_document_schedules.sql`** (additive, re-runnable):

```sql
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
  created_by     TEXT NOT NULL,      -- "<kind>:<id>"
  created_at     TEXT NOT NULL,
  settled_at     TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS document_schedules_one_pending ON document_schedules(document_id) WHERE status IN ('pending','running');
CREATE INDEX IF NOT EXISTS document_schedules_set ON document_schedules(set_id);
CREATE INDEX IF NOT EXISTS document_schedules_doc ON document_schedules(document_id, created_at);
```

Control-plane `jobs` unchanged; new job type `document_schedule`, payload `{ setId }`, `runAfter = run_at`. `sch_` prefix in `lib/documents/ids.js`. Line 2 needs no migration.

## Permissions (no new action strings)

| Op (PUT /api/admin/documents) | Action | owner | admin | staff | support | signed out / other store |
|---|---|---|---|---|---|---|
| `schedulePublish` {ids:[{id,revision,draftHash}], at} | storefront.publish | allow | allow | 403 | 403 | 401 / 404 |
| `cancelSchedule` {setId} | storefront.publish | allow | allow | 403 | 403 | 401 / 404 |
| `listHistory` (+ `before`, events) | storefront.read | allow | allow | allow | allow | 401 / 404 |
| `compareVersion` {id, versionId, base:"draft"\|"live"} | storefront.read | allow | allow | allow | allow | 401 / 404 |
| `restoreVersion` (exists) | storefront.write | allow | allow | allow | 403 | 401 / 404 |
| `listDocuments`/`getDocument` + `schedule: {setId, at, status, by, reason}\|null` | storefront.read | allow | allow | allow | allow | 401 |

The scheduled job runs with no session. It re-checks the scheduler's current membership role with `roleAllows(role, "storefront.publish")`; operator support grants follow the existing "via support grant" rule.

## Events and audit
- **Schedule / cancel:**
  - `audit({ action: "storefront.publish", resource: "set:<setId>", diff: { op, at, documents } })`.
- **Scheduled run, published:**
  - publish_log `action='scheduled'` in the publish batch;
  - audit as the scheduler, `diff: { op: "scheduledPublish", schedule: setId, set, documents }`.
- **Stale or failed:**
  - `slog("document_schedule_settled", …)`;
  - audit `op: "scheduledPublishSkipped"`.
- **Restore:** the existing audit row, with `versionId` and `kind` added.

## File plan (one opus builder: line 1, then line 2)

**Line 1, server:**
1. `migrations/tenant/0045_document_schedules.sql` (register it wherever the chain is listed).
2. `lib/documents/ids.js` (`schId`).
3. new `lib/documents/schedule.js`: `schedulePublish`, `cancelSchedule`, `runSchedule(setId)` (claim → role re-check → hash check → `publish()` with `action:'scheduled'` → settle), `scheduleOf(ids)`.
4. `lib/documents/publish.js` (`logAction` option through to commit.js `l.action`).
5. `lib/documents/service.js` (`listDocuments`/`getDocument` add `schedule`).
6. `lib/platform/worker.js` (HANDLERS `document_schedule`).
7. `lib/admin/documents-api.js` (parse, authorise, dispatch, audit).
8. `lib/admin/documents-api-shapes.js` (outcomes: ok, 409 ALREADY_SCHEDULED / DOCUMENT_CHANGED / SCHEDULE_RUNNING, 422, 400 TIME_OUT_OF_RANGE, 404).
9. `lib/types/documents.ts` (`DocumentSchedule`; kinds union `published|checkpoint|migrated|undo_saved`).

**Line 1, UI:**
10. New `components/admin/editor/publish/SchedulePicker.js`. It reuses `lib/admin/schedule.js` `isoToLocalInput/localInputToIso`, or `components/admin/offers/ScheduleField.js` if generic.
11. New `components/admin/editor/publish/ScheduledNotice.js`.
12. New `components/admin/editor/publish/StateChip.js`.
13. Modify `components/admin/editor/publish/{PublishPanel,publishModel}.js`.
14. Modify `components/admin/editor/DocumentEditor.js`: chip, notice, save warning.
15. Modify `components/admin/studio/{StudioTopBar,StudioPublishDialog,Studio}.js`: chip, menu, Undo, Take offline, Publish later.
16. Modify `components/admin/themes/ThemeDraftBar.js`: Publish later, Undo, a History link.
17. Modify `components/admin/catalog/{ProductsTable,CollectionsTable,ProductSheet}.js`: the chip.
18. New `components/admin/dashboard/PublishingCard.js`. Move `waitingRows` into it, and modify `lib/admin/dashboard.js`, `app/(console)/admin/(authed)/dashboard/page.js` and `components/admin/dashboard/StoreStatus.js`.
19. New `lib/admin/area-href.js`: `areaHref(doc, { tab })`.
20. Modify `lib/admin/nav.js`: drop `releases`; `badgeKey:"publish"` on Studio.
21. Replace `app/(console)/admin/(authed)/releases/page.js` with a redirect. Delete `releases/loading.js` and `components/admin/releases/*`.
22. Fix the comments in `RecentlyPublished.js` and `DocumentEditor.js:1126`.

**Line 1, tests and support files:**
- `scripts/support/{admin-routes,admin-pages,read-controls,support-reads}.js`;
- `scripts/test-editor-routes.js`, `scripts/test-editor-ui.js`, `scripts/test-editor-shell.js`, `scripts/test-dashboard.js`, `scripts/test-studio.js`, `scripts/test-publish-ui.js`;
- new `scripts/test-publish-schedule.js`, with `package.json` `test:publish-schedule`;
- `scripts/drills/studio/run.mjs`, `scripts/drills/editor/run.mjs`, `scripts/drills/support/stray.mjs`.

**Line 2:**
1. `lib/documents/versions.js`: `listVersions` `before` cursor, `KIND_WORDS`, and `listEvents(documentId)` from publish_log.
2. `lib/documents/service.js`: `listHistory` returns `{versions, events, more}`.
3. `lib/documents/changes.js`: `compareVersion`.
4. `lib/admin/documents-api.js` + `-shapes.js`: the `compareVersion` read (READS/MODE_READS) and the restore audit diff.
5. New `components/admin/history/{HistoryPanel,historyModel,CompareRows,RestoreConfirm}.js` (historyModel pure). Delete `EarlierVersions.js` and update its imports.
6. Modify `components/admin/editor/DocumentEditor.js` (History tab). Add `components/admin/studio/Studio.js` + new `components/admin/studio/HistoryRail.js` (`?tab=history`). Modify `app/(console)/admin/(authed)/studio/page.js` and `editor/page.js` (read `tab`).
7. Tests and support files:
   - new `scripts/test-document-history.js`, with `package.json` `test:document-history`;
   - `scripts/support/{admin-routes,read-controls,support-reads}.js`;
   - `scripts/test-studio.js`, `scripts/test-editor-shell.js`, `scripts/drills/studio/run.mjs`.

**Release:**
- `CHANGELOG.md` `= 1.2.0 =`:
  - Add: publish, schedule, undo and take offline from each editor; the Publishing area becomes a Dashboard card.
  - Add: History tab with compare and restore-as-draft.
  - Tweak: `/admin/releases` redirects to the Dashboard.
- `package.json` 1.2.0.
- Docs: `docs/ARCHITECTURE.md` (table row and Publish flow), `docs/UI.md` (Studio rail and Dashboard card).

## UI states
- **Empty:**
  - History: "No saved versions yet. Versions appear when you publish, and every few minutes while you edit."
  - Dashboard card: "Nothing is waiting to publish."
- **Loading:** `SkeletonText` in the History list and in Compare. The chip shows "Checking…".
- **Error:**
  - A Banner with Try again (`data-read-control` for support).
  - Server words for a failed schedule or restore.
  - A pruned version: "That earlier version no longer exists. Reload to see the versions you can restore."
- **Conflict:**
  - 409 DOCUMENT_CHANGED → "Changed somewhere else" + Reload.
  - ALREADY_SCHEDULED → "Already scheduled for <time>" + Cancel that schedule.
  - SCHEDULE_RUNNING → "It's publishing now."
- **Stale:** "Not published: this changed after you scheduled it."
- **Support read-only:**
  - Chips, schedules, the History list and Compare are visible.
  - No Publish, Schedule, Undo, Take offline or Restore controls in the DOM; the top bar shows "Read-only access".
  - Staff see "Ask an admin to publish." and do see Restore.

## Tests
- **`test:publish-schedule`:**
  - Role coverage: every role × schedulePublish/cancelSchedule through the real handler; support and staff 403.
  - Bad requests: time window 400; 409s; 422 blockers.
  - Runs: the job publishes when the hash matches; stale after a save; failed after the scheduler is demoted.
  - Races: the job runs at most once under a double run; cancel racing the job.
  - Records: publish_log `action='scheduled'`, plus an audit row.
  - Least-trusted shopper: before the run, the storefront still serves the live version.
  - Support's `listDocuments` shows `schedule` with a plain name only.
- **`test:document-history`:**
  - Reads: paging with `before`; events interleaved.
  - `compareVersion` words: a section added, removed or moved, a field changed, a product overlay, the design, and the "same" case.
  - Support: list 200, compare 200, restore 403.
  - Staff restore 200 changes the draft only (published_hash and release_state unchanged), and the audit row has versionId.
  - Retention: 25 autosaves at interval 0 leave 20 checkpoints and keep every published version.
  - A version id from another document or another store gives 404.
- **Updated suites:**
  - `test:permissions` (new rows).
  - `test:editor-routes` (no /admin/releases in the nav; redirect; badge on Studio).
  - `test:dashboard` (card rows and `areaHref`; support has no write controls).
  - `test:studio` (menu per role).
  - `test:publish-ui` (SchedulePicker and ScheduledNotice models).
  - `test:editor-ui` and `test:editor-shell` (moved files).
  - `test:security` (new files tracked first).
- **Browser:**
  - Extend `drill:studio`. Owner: publish in place, undo, schedule then cancel, History, compare, restore as draft (the storefront is unchanged). Support: chip and History, no controls. `/admin/releases` lands on the Dashboard card.
  - Update `drill:editor` (its `/admin/releases` visits move to the Dashboard card and the History tab).
  - Line 1 runs `drill:studio` + `drill:editor`; line 2 runs `drill:studio`.

## Risks
1. **Scheduled publish outside a request:** after-commit work (`revalidateTag` via `lib/cache.js`, theme pin, search kick) has only run inside admin requests. `/api/jobs/tick` must be a Next route (nodejs), or the storefront stays stale.
2. **Claim and cancel races** between the tenant row and the control-plane job. Use a guarded `pending → running` UPDATE; cancel refuses `running`.
3. **Deleting `components/admin/releases/*`** breaks four suites and three support tables at once. Update them in the same commit.
4. **Studio History on the Design tab** must target `doc_design`. Test it explicitly.
5. **The known flaky `test:editor-store`** (409 vs saving) touches the save path. Report it if it appears; don't mask it.

## Checks for the builder before any code
- `ls migrations/tenant | tail -3`; `grep -rn "0044_subscriptions" lib scripts` (0045 is free; where the chain is listed).
- `sed -n 30,70p lib/platform/jobs.js` (enqueueJob `runAfter`, `idempotencyKey`, `cancelPendingJob`, any job-type allowlist).
- `sed -n 1,60p app/api/jobs/tick/route.js` (a Next route, nodejs runtime).
- `grep -n "export async function unpublish" -A 30 lib/documents/undo.js` (which types can be taken offline).
- `grep -n "case \"publish\"\|publishSet" lib/admin/documents-api.js` (the `ids` shape).
- `grep -n "test-" scripts/run-tests.js | head` (suite discovery).
- Baseline: `pnpm typecheck`, `node scripts/test-documents.js`, `node scripts/test-publish-undo.js`, `node scripts/test-studio.js`, `node scripts/test-schema-compat.js`.
