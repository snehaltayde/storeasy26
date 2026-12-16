# Feature Atlas: store admin (merchant console)

Every feature of the store admin (`/admin`), traced from code on 2026-12-16 at commit `9bcea6a1` (1.2.2). The template and status words are in [README.md](README.md).

**How to read the statuses.** Every status here comes from reading the code and the tests that exist. Nothing in this file was clicked through on a running app, and no suite was re-run for it. "Verified: suite" or "drill" means a test is written to cover the behaviour, not that it was seen passing today.

**Roles.** owner ⊇ admin ⊇ staff ⊇ support (`lib/platform/authz.js`). Support is read-only with personal data redacted, and is the least trusted role. The full permission matrix is in section D.

**Sections**

| Section | Area | Records |
|---|---|---|
| A | Content and design: Studio, Editor, Themes, Media, publishing, History, sections registry | A1–A42 |
| B | Catalog and selling: catalog, sync, offers, bundles, quizzes, experiments, automations | B1–B60 |
| C | Orders, money and customers: orders, returns, subscriptions, reviews, dashboard, analytics, notifications | C1–C40 |
| D | Access, settings and setup: sign-in, team, onboarding, settings, billing, integrations | D1–D51 |
| E | Apps, plugins and AI: apps, first-party plugins, copilot, the plugin system | E1–E49 |

Each section ends with its own lists: pages and routes, routes with no UI, UI with no working backend, ranked gaps and possible defects. The merged, ranked backlog across all surfaces is in `BACKLOG.md` (to come).

---

## A. Content and design

The Studio, the document Editor (pages, product and collection content), Themes, Media, publishing in place, schedules, History, preview sessions, the first-run generator, policy pages and the section registry. Traced from code on 2026-12-16 at commit `9bcea6a1` (main). Paths are relative to the repo root. Nothing here was run: every status says how it was checked. "Proof" names suites and drills that exist for the feature; I read them but did not run them, so "suite" or "drill" means "a named test covers it", not "I saw it pass".

### Facts that apply to every record

- **Roles.** `lib/platform/authz.js:19` gives `support` `storefront.read` only. `:20` adds `storefront.write` for `staff`. `:21` adds `storefront.publish` and `themes.manage` for `admin`; `owner` has all (`:22`). So in this area: **read = all four roles; write = owner, admin, staff; publish = owner, admin; themes.manage = owner, admin.** Staff can edit and preview but never publish (the audit's author/publisher split).
- **One gate.** `requireAdmin(request, action)` (`lib/admin-auth.js:153`) also applies the same-origin check to every write action or non-GET method. The route table `scripts/support/admin-routes.js` lists every route in this area with its action; `scripts/test-permissions.js` checks each row for every role.
- **Documents mode only.** The legacy CMS is gone. Every write on the documents API answers `500 STORE_MODE_INVALID` unless `cms_state.mode = 'documents'` (`lib/admin/documents-api.js:422-430`). The Studio and Editor pages read the mode fresh and show the error page otherwise.
- **One documents API.** `PUT /api/admin/documents` takes exactly one operation per request, parsed before it is authorized (`lib/admin/documents-api.js:169`). Reads (`storefront.read`): `getDocument`, `listDocuments`, `listHistory`, `compareVersion`, `listRecentlyPublished`, `listChanges`, `listProductContent`, `openingChecks` (`:129-132`). Writes (`storefront.write`): `createDocument`, `saveDraft`, `discardDraft`, `restoreVersion`, `archive`, `keepLiveSection`, `keepAsEarlierDraft`, `openEntityContent`, `resolveShopifyChange` (`:137`). Publishes (`storefront.publish`): `publish`, `publishSet`, `unpublish`, `undo`, `undoSet`, `discardOrphanEdits`, `schedulePublish`, `cancelSchedule` (`:136`).
- **Drafts and live.** Every edit goes to a draft (`documents.draft`, revision-guarded). Only a publish writes `document_versions` + `publish_log` + the live pointer in one batch (`lib/documents/commit.js`). Product and collection content publish as `product_content_live` / `collection_content_live` rows, never a release (`lib/registry/document-types.js:233`).
- **Documents tables** (per-store database): `documents`, `document_versions`, `document_refs`, `publish_log`, `document_schedules`, `preview_sessions`, `cms_state`, `cms_templates` (read only), `theme_packages`, `media`, `product_content_live`, `collection_content_live`, `search_outbox`. Control plane: `audit_log`, `jobs`.
- **Audit.** `lib/admin/documents-api.js:531` writes one `storefront.write` audit row after every successful `createDocument`, `saveDraft`, `discardDraft`, `restoreVersion`, `archive` and `resolveShopifyChange`. There is no coalescing, so autosave (700 ms pause, `components/admin/editor/store.js:73`) writes one row per save. Publish, schedule and undo write `storefront.publish` rows. Audit is best effort (never throws).
- **Cache and search after publish.** `lib/documents/after-commit.js` pins the live look into the control-plane config (`theme_pin`) and clears cache tags; `kickSearchReindex()` sends changed products to search (`lib/admin/documents-api.js:393`).
- **Two editing surfaces for the same documents.** `/admin/studio` (full-screen, three rails) opens pages, home, legal pages, layouts, header, footer and design. `/admin/editor` (three-pane) opens everything, and is the only place for product content, collection content, the announcement bar, the cart document and the collections page document. Product and collection targets in the Studio redirect to the Editor (`studio/page.js:51,58`). Nav has only "Studio" and "Media" and "Themes" (`lib/admin/nav.js:41-42,60`); the Editor is reached by links.
- **Env and plan gates.** Publish later needs the one-minute cron `/api/jobs/tick` (`vercel.json`) and the `document_schedules` table (migration 0045). Media in R2 needs R2 env; otherwise the file is a blob in the store database. Uploaded themes can be switched off by the operator flag `ff_theme-packages` (`lib/themes/live-package.js:29`).

---

## Contents of this file

1. Records A1 to A42 (Studio, Editor, publishing, preview, themes, media, first-run and policies, registry-level behaviours)
2. Section kinds table (23 kinds)
3. Page and route paths in this area
4. Routes with no UI caller, and UI with no working backend
5. Biggest gaps (ranked)
6. Possible defects

---

# Studio (`/admin/studio`)

### A1. Studio: open, shell and document switcher
- **Feature:** Studio, `/admin/studio`, `?doc=<id>`, `?path=<store path>`, `?tab=history`. Page `app/(console)/admin/(authed)/studio/page.js`; shell `components/admin/studio/Studio.js:149`; top bar `StudioTopBar.js:86`.
- **Who:** `storefront.read` (all four roles) opens it. The page passes `can = { write: canEdit(actor), publish: roleAllows(role, "storefront.publish") }` (`studio/page.js:52`); `canEdit` is `storefront.write` (`lib/admin/entity-entry.js:115`). Without write the Studio gets `readOnlyApi` (`Studio.js:150-153`): no documents write leaves the browser. Support sees every rail and the preview, with no handle, add, restore or publish control.
- **What it does:** Opens the home page by default, or the document named by `?doc=` (an id the store does not have opens home with a note), or the document at `?path=` ("Edit this page"). Product and collection targets redirect to `/admin/editor` (`studio/page.js:51,58`). A writer on a store with no home page is sent to `/admin/editor` so the first-run generator runs first (`:59`). The top-bar switcher lists pages, campaigns, journal posts, product layout, collection layout, header, footer, design and home (`StudioTopBar.js:43`). Three rails (Sections, Design, History) on desktop; below 1024px they become five panes (Sections, Edit, Design, History, Preview) (`Studio.js:31-47`). One document store is kept per document opened in the session, so switching keeps pending saves and undo reaches every opened document (`Studio.js:166-173`). Exit saves first, then leaves; a failed save keeps the founder on the page with words.
- **Backend:** page reads `getCmsMode()` + `listDocuments()` (`lib/documents/service.js:234`); client calls `getDocument`, `listDocuments(true)`, `saveDraft` through `components/admin/editor/documentsApi.js` to `PUT /api/admin/documents`. Tables read: `documents`, `document_versions`. Writes: `documents.draft`, checkpoints.
- **Frontend effect:** Admin only. Edits are drafts and show in the preview frame at once, never on the storefront until published.
- **States:** loading ("Opening the studio…", `Studio.js:50`), missing ("This page isn't there any more."), failed, read-only note. Error boundary `studio/error.js`, skeleton `studio/loading.js`. Conflict: see A18.
- **Proof:** `test:studio`, `test:studio-drag`, `test:studio-tokens`; `drill:studio` stages open, drag, publish, roles, design, inplace, history.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** The switcher leaves out the announcement bar, cart document, collections page document and all product and collection content (those need the Editor, which is not in the nav). `listDocuments(true)` is unpaginated and includes every product or collection content document (`service.js:234-262`), so it grows with the catalog. No page search in the Studio switcher. No saved views, no multi-store or locale switch.

### A2. Studio: Sections rail (tree, add, reorder, hide, copy, delete)
- **Feature:** Sections tab. `components/admin/studio/SectionsRail.js`, `components/admin/editor/tree/SectionTree.js`, `AddSection.js`, `treeModel.js:203`, `dragModel.js`.
- **Who:** `storefront.write` for every control (RoleGate "hide"); support sees rows that only select (`SectionsRail.js` header; `dragModel.js canGrab`). Staff can do all of it.
- **What it does:** Shows the section tree of the open document with the kind label, the section's own title and badges (Unfinished, Needs a fix, Hidden). Drag by handle, or keyboard (Space or Enter picks up, arrows and Home/End move, Space drops, Escape returns) with a live region. "Add a section here" insert points open the picker, which lists every kind the document type accepts (`allowedKinds`, `lib/registry/index.js:170`), greys out kinds that cannot be added with a reason (a second hero, a section that makes the draft too big, `DRAFT_MAX_BYTES`). Move up, move down, hide or show, copy, delete (one confirm in the row). Composition rules from the registry disable moves that would break `maxPerDocument`, `allowedPositions`, the protected product module, `maxBeforeProtected`. A new product rail is bound to a real collection with enough in-stock products when one exists (`lib/registry/starter.js:42-67`). Kinds with `startsIncomplete` start as a known unfinished state.
- **Backend:** none until the edit settles; then `saveDraft` (revision-guarded, validated in draft mode, sanitized, ids stamped) (`lib/documents/service.js:517`). Writes `documents.draft`, `document_versions` (checkpoint, capped at 20 per document, `lib/documents/versions.js:47`), `document_refs` (media, product, collection, bundle references). Audit `storefront.write`.
- **Frontend effect:** The frame is told `storeasy:order` and `storeasy:select` on the same tick (`studioModel.js orderMessage`), then reloads after the save is acknowledged. The storefront changes only on publish.
- **States:** a 409 disables the handles until the founder chooses a version; a refused move shows its reason as text under the row; empty document shows the add picker.
- **Proof:** `test:editor-tree`, `test:studio-drag`; `drill:studio` stages drag, roles; `drill:editor`.
- **Status:** Partial. Verified: code-read; suite and drill exist.
- **Gaps:** The picker offers kinds that never render on the target surface (see Possible defects D1, D2: ten kinds on pages, campaigns and journal posts, banner/image/rail on layouts, anything on a collection layout). The Studio's rail does not pass the catalog's collections to the tree (`SectionsRail.js` has no `collections`), so the auto-binding of a new product rail to a real collection (`starter.js:42-67`) happens only in the Editor; in the Studio a new rail starts unfinished. No section search or categories in the picker beyond the registry order. No saved sections or reusable blocks, no cross-page copy, no drag between documents. No "hide on mobile / desktop only" in the Studio tree beyond what the registry carries.

### A3. Studio: inspector (section and document settings)
- **Feature:** Right-hand Inspector. `components/admin/editor/fields/SettingsForm.js`, `controls.js`, `inspectorModel.js:54` (control per setting kind), `RichTextField.js`, `MenuControl.js`, `BundleControl.js`, `ProductListControl.js`, `GalleryControl.js`, `PairsControl.js`, `DesignForm.js`.
- **Who:** `storefront.write` to change; read-only form with the reason for support (`readOnlyReason`).
- **What it does:** One control per registry setting kind: text, number, boolean, choice, rich text (browser editing, server sanitizes), paragraphs and `Title | Detail` pipe rows, FAQ list, link and button (cta), image (library picker + alt), collection, product, collection list, product list, menu items (up to 12 with 8 sub-items), brand tokens, theme, logo, bundle and bundle list (with an inline "Create a bundle" for those with `offers.write`), gallery, pairs, pinned products and overlay fields. Every issue shows under its field (`fieldAnchor`). A route document also gets its details: title, web address, description, shown, effective date, visibility window and old addresses (A10). In the Studio the inspector context passes empty `collections` and `products` (`Studio.js` context) and the pickers fetch from `/api/admin/refs`.
- **Backend:** `GET /api/admin/refs` (A22) for pickers; `GET /api/admin/media` for the image picker (A35); `saveDraft` for edits.
- **Frontend effect:** Draft only; the frame redraws after the save.
- **States:** field-level issues (structure, incomplete, invalid, warning), `read-only` note, bundle "Checking this bundle…" while loading.
- **Proof:** `test:editor-inspector`, `test:registry-contract`, `test:media-picker`; `drill:editor`, `drill:p5` (bundles).
- **Status:** Working. Verified: code-read; suite exists.
- **Gaps:** Hero slider slides, trust badges, routine steps, comparison rows, press quotes and UGC captions are edited as `Title | Detail` pipe-separated text lines, not structured rows (the `paragraphs` kind). Hotspot pins are typed as `x%,y%` text, no click-on-image placement. No per-section visibility rules (device, date, audience), no per-section custom CSS or anchor id, no AI draft button in the inspector (Copilot is a separate area).

### A4. Studio: Design tab (brand tokens)
- **Feature:** Design tab. `components/admin/studio/DesignRail.js:226`, `tokensModel.js`; document `doc_design` (`lib/registry/document-types.js:87`).
- **Who:** `storefront.write` to edit (staff included), `storefront.publish` to put it live. Support: every input disabled, no Reset, no fix buttons.
- **What it does:** Edits `settings.brand`: accent and other colours, corner radius, text size scale, button shape, section spacing, heading font (theme, sans, serif), via validated steps only (`lib/brand.js validateBrand`). The new tokens are posted to the preview frame in the same tick as the keystroke (before the save), then saved as a `doc_design` draft. Shows readability issues (contrast against the draft's kit, an uploaded theme's surfaces and the live brand) with a "Use <colour>" fix; an error-level issue blocks publish. "Reset" goes back to the theme's own tokens (for an uploaded theme, from `GET /api/admin/themes/[id]`) or to the store's starting palette, never the lime default.
- **Backend:** `getDocument("doc_design")`, `saveDraft`, `GET /api/admin/themes` and `/api/admin/themes/[id]` (`DesignRail.js:139`). Publish-time check `checkBrand` in `lib/registry/document-types.js:101-110` (modes: `BRAND_UNREADABLE` blocks, `BRAND_HARD_TO_READ` warns). Table `documents` (`doc_design`).
- **Frontend effect:** Preview frame changes instantly. Shoppers see it only after the design is published. Publishing sets `theme_pin` in the control plane (`lib/documents/after-commit.js`).
- **States:** own save line with 409 "Load theirs / Keep mine"; token half-typed values are kept locally and not posted until valid.
- **Proof:** `test:studio-tokens`, `test:design-doc`, `test:app-tokens`; `drill:studio` stage design.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Colour is limited to the brand roles `validateBrand` takes (accent, background, text); no full palette of semantic colours, no custom font upload, no font pairing library beyond serif/sans, no per-section colour overrides, no dark mode toggle for shoppers, no favicon or social-share image field in the design document.

### A5. Studio: top bar (undo, redo, exit, device widths, save line)
- **Feature:** `components/admin/studio/StudioTopBar.js:86`, `studioModel.js`, `components/admin/editor/StatusLine.js`.
- **Who:** Undo and redo need `storefront.write`. The save line, device widths, full screen and switcher are reads for all roles.
- **What it does:** Undo and redo (Cmd/Ctrl Z, Shift Cmd Z, Ctrl Y) outside text fields, 50-step history per session across every opened document. An undo is a normal draft save, never a publish; a `doc_design` step is applied only by the Design tab's own store, changing only the keys the step changed (`Studio.js:64 undoPlan`, `tokensModel.js stepOps`). Device widths 375, 768 and 1280 in the preview bar. Full screen. Leaving the tab warns while a save is unacknowledged. Status line: "Saving", "Saved", "Offline", "Could not save: …", preview "Up to date", "Updating", "Could not update".
- **Backend:** `saveDraft` only.
- **Frontend effect:** Admin only.
- **States:** offline, conflict banner, backup offer (A18).
- **Proof:** `test:studio`, `test:editor-store`; `drill:studio`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Undo is lost on reload (session memory only). No keyboard shortcut sheet. No comment or share-for-review control.

### A6. Studio: Publish dialog
- **Feature:** Top-bar Publish. `components/admin/studio/StudioPublishDialog.js` (`publishRows:51`, `createPublishRun:61`).
- **Who:** `storefront.publish` (owner, admin) only. Staff see "Ask an admin to publish." Support gets no control.
- **What it does:** Lists every document that has a draft, ticks only those this session touched and that still differ from live, leaves the rest under "Other drafts" unticked. Flushes the pending saves of every open store first, then sends one `publishSet` with each ticked document's revision and draft hash. A refusal is shown in plain words with "Go to the fix". Can hand the same set to Publish later (A15). Opening a closed store runs "Before you open your store" (A39).
- **Backend:** `PUT /api/admin/documents { publishSet }` -> `lib/documents/publish.js:578` -> `commit.js` batch. Writes `document_versions`, `documents.published_version_id`, the release list (`releases`), `publish_log`, live rows and `search_outbox` (for product content), audit `storefront.publish` on `release:<id>` or `set:<id>` (`documents-api.js:489-494`). Checks in A14.
- **Frontend effect:** Storefront changes at once on success (cache tags cleared, `theme_pin` set).
- **States:** 409 DOCUMENT_CHANGED (someone saved), 409 PUBLISHED_ELSEWHERE, 422 with issues, 503 `PUBLISH_BUSY` after 3 lost races, 503 `PUBLISH_UNKNOWN` ("Your publish may have gone live. Reload to check.").
- **Proof:** `test:publish-service`, `test:publish-checks`, `test:publish-ui`; `drill:studio` stage publish; `drill:editor`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** No approval request or review step for staff (staff can only be told to ask an admin, outside the product). No change preview with a visual diff of the page (the review lists changes in words; see A17). No release notes, no "publish with a name". Maximum 200 documents per set.

### A7. Studio: Publishing menu, state chip and scheduled notice
- **Feature:** `components/admin/studio/StudioPublishing.js` (`StudioPublishingView:60`, `lastUndoOf:47`), `components/admin/editor/publish/StateChip.js`, `ScheduledNotice.js`, `UndoNotice.js`.
- **Who:** Chip and the schedule's words: all roles. The Publishing menu (Publish, Publish later, Undo last publish, Take offline, History): `storefront.publish`. Support and staff see no control (staff see the ask-an-admin words).
- **What it does:** The chip shows Live, Changes not published, Not published yet, Offline or "Scheduled for <time>" for the open document (or `doc_design` on the Design tab). The menu is a split button on Publish. "Take offline" is for pages only. A pending, stale or failed schedule shows a notice with Cancel, Publish now, Schedule again, Dismiss.
- **Backend:** `getDocument` (adds `schedule` via `scheduleOf`), `listRecentlyPublished`, `unpublish`, `undo`, `schedulePublish`, `cancelSchedule` (A15, A16).
- **Frontend effect:** Admin only; Undo and Take offline change the storefront at once.
- **States:** none-loading shows "Checking…"; read-only shows chip only.
- **Proof:** `test:publish-ui`, `test:publish-schedule`, `test:publish-undo`; `drill:studio` stage inplace.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** No bulk "take offline" or bulk schedule from a list. No scheduled unpublish (schedules only publish).

### A8. History tab (Studio rail and Editor tab)
- **Feature:** `components/admin/history/HistoryPanel.js:383` (`HistoryPanelView:163`), `RestoreConfirm.js`, `CompareRows.js`, `historyModel.js:138 historyTarget`, `components/admin/studio/HistoryRail.js`; `?tab=history`. Linked from the Themes draft bar, the Dashboard Publishing card and the menus via `lib/admin/area-href.js`.
- **Who:** Read and compare: `storefront.read` (support included). Restore as draft: `storefront.write`; support's DOM has no Restore.
- **What it does:** A timeline, newest first, 50 a page with "Show older". Each row is a version (published, checkpoint, migrated, undo-saved) with who and when; events (taken offline, undone, published on schedule) are quieter rows. Selecting a version shows what restoring it would change and "Compare with live" or with the draft. "Restore as draft" puts that version in the draft only, never live, after a confirm. In the Studio the History target follows the Design tab (`doc_design`) or the open page.
- **Backend:** `listHistory` (`lib/documents/service.js:268`), `compareVersion` (`lib/documents/changes.js`, diff in `lib/documents/diff.js`), `restoreVersion` (`service.js:542`). Reads `document_versions`, `publish_log`. Restore writes `documents.draft` plus a checkpoint of the replaced draft. Audit `storefront.write` with `versionId` and `kind` (`documents-api.js:530`).
- **Frontend effect:** Draft changes; the live store does not.
- **States:** empty ("nothing yet"), loading, error with retry, keyboard navigation.
- **Proof:** `test:document-history`, `test:doc-diff`; `drill:studio` stage history.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Automatic checkpoints are capped at 20 per document (`versions.js:47`) and "kept from another tab" at 10 (`:127`), so older drafts fall off; published versions stay. History is per document: there is no store-wide timeline or "who changed what this week" in the product (the Dashboard card shows the last 5). No named versions or notes. No restore of a single section from History (only whole version; the publish review can keep the live version of one section, A17).

---

# Editor (`/admin/editor`)

### A9. Editor shell, page list and "New page" / "Archive"
- **Feature:** `/admin/editor`, `?doc=`, `?path=`, `?product=`, `?collection=`, `?tab=history`. Page `app/(console)/admin/(authed)/editor/page.js`; `components/admin/editor/DocumentEditor.js:568`; `Switcher.js:387` (`pageGroups:71`); `lib/admin/editor-entry.js`.
- **Who:** read: all roles. `can = { write: storefront.write, publish: storefront.publish, offersWrite: offers.write }` (`editor/page.js:106`). New page and Archive need `storefront.write` (RoleGate, hidden otherwise).
- **What it does:** Opens the home page by default. The switcher groups documents as Home, Pages, Header and footer, Design, Policies, Product content and Collection content, each with a Live or Draft badge and a dot for unpublished changes, a name search, and "Show archived". "New page" takes a title and a web address (made from the title until edited) and creates a `page` document. Archive is allowed only for a route page that is not live and not archived. Documents are archived, never deleted. Three panes (sections, edit, preview) on desktop; tabs under 768px. A store address that is not a document (for example `/products/x`) opens the matching layout with a note.
- **Backend:** `listDocuments`, `createDocument` (`service.js:443`), `archive` (`service.js:580`); tables `documents`, `document_versions`. First-run generator on page render (A36). Audit `storefront.write`.
- **Frontend effect:** A new page is a draft: not on the storefront until published.
- **States:** read-only words ("You can look at this page but not change it."), note from the address, loading skeleton `editor/loading.js`, error `editor/error.js`, store not in documents mode shows the error page.
- **Proof:** `test:editor-shell`, `test:editor-routes`, `test:editor-ui`; `drill:editor`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** No duplicate page. No page templates or blueprints for new pages (the old saved templates are read only, A20). No bulk actions (archive, publish, tag), no page tree or folders, no search across page content, no page-level analytics or "last viewed". A live page cannot be archived until it is taken offline.

### A10. Editor: page, campaign and journal details
- **Feature:** Details form for `page`, `campaign`, `journal` documents (`lib/registry/document-types.js:177-179`; meta in `lib/registry/validate.js:63,222-253`; form `fields/inspectorModel.js:147 META`).
- **Who:** write: `storefront.write`; publish: `storefront.publish`.
- **What it does:** Title (120), web address (lower-case, digits, hyphens), description (300), shown toggle, effective date, visibility window start and end (campaigns), old addresses that redirect here. A page lives at `/about` or `/contact` for those two slugs, else `/policies/<slug>`; campaigns at `/campaigns/<slug>`; journal posts at `/journal/<slug>` (`lib/documents/paths.js:17-24`). Journal posts are listed through a generated `journal_index` document (`lib/documents/journal-index.js`; founders never edit it). The page's body is a list of sections (A2).
- **Backend:** `saveDraft` with slug checks (a slug another live page uses is 409 `SLUG_TAKEN`, `service.js`); publish checks redirect loops and shadowing (`lib/documents/checks.js`). Tables `documents`, journal index in `document_versions`.
- **Frontend effect:** On publish: page appears at its address; old addresses redirect; window and effective date control when shoppers see it.
- **States:** field-level issues; unfinished sections preview as the founder's note ("not finished yet").
- **Proof:** `test:documents`, `test:publish-checks`, `test:registry-contract`; `drill:editor`.
- **Status:** Partial. Verified: code-read; suite exists.
- **Gaps:** Only four section kinds render on these pages (D1). No SEO fields beyond title and description (no custom page title tag, social image, noindex, canonical). No author, category or tag on journal posts, no journal listing management screen, no comments, no preview-by-link. Legal pages carry no "last updated" automatically beyond `effective_at`.

### A11. Editor: product content
- **Feature:** `/admin/editor?product=<gid>`. `components/admin/editor/ProductForm.js`, `fields/GalleryControl.js`, `PairsControl.js`, `entity-entry.js`, `lib/admin/entity-entry.js`, `lib/admin/product-content-list.js`.
- **Who:** open and edit: `storefront.write`; publish: `storefront.publish`; "Discard edits" of a product that left Shopify: `storefront.publish`; support and staff read only (`entityEntry` never writes for a read-only person, `entity-entry.js:117-122`).
- **What it does:** Edits what the founder changes about one Shopify product, never Shopify itself. Overlay fields follow Shopify until changed: name, description (rich text), images (own list, or Shopify's), brand shown and product type shown, each with Shopify's value beside it, "Differs from Shopify" and "Reset to Shopify" (`lib/registry/document-types.js:200-204`). Plain fields: badge (30), layout (classic or editorial), "Goes well with" product pairs (12), keep variant images, search title (70) and search description (160) (`:205-213`). A notice per edited field Shopify changed since, with "Keep mine" or "Use Shopify's" (`resolveShopifyChange`, `service.js:927`). Price, variants and stock show read only with "Change in Shopify". Modules: rich text, text, FAQ (`PRODUCT_MODULE_KINDS`, `document-types.js:242`); an older image-with-text module stays editable. The name, brand and type are gated by the title gate (`lib/catalog/title-gate.js`) with its reason shown. A product removed from Shopify shows "No longer in Shopify" and "Discard edits".
- **Backend:** `openEntityContent` (`service.js:861`; makes the document with its deterministic id), `saveDraft`, `resolveShopifyChange`, `discardOrphanEdits` (`service.js:960`), `listProductContent` (search, filters Changed in Shopify and No longer in Shopify, 30 per page up to 100). Tables read: `products`, `collections`; written: `documents`, `product_content_live` on publish, `search_outbox`. Shopify owned fields (price, handle, tags, options, vendor) are refused (`SHOPIFY_OWNED`). Audit `storefront.write` / `storefront.publish`.
- **Frontend effect:** Product page shows the overlay on publish only; search reindexes the product (`kickSearchReindex`).
- **States:** no Shopify answer (plain words, no form), title gate closed, orphaned product, read-only.
- **Proof:** `test:product-editor`, `test:documents`, `test:media-refs`; `drill:editor`.
- **Status:** Working. Verified: code-read; suite exists.
- **Gaps:** Undo does not cover product content ("Product content can't be undone here yet", `lib/documents/undo.js:145`; the way back is "Use Shopify's" on each field then publish). No bulk edit across products, no import and export of product content, no per-market or per-language content, no per-product SEO image or canonical, no structured fields (size chart, ingredients) beyond modules. Product content can be scheduled (the scheduler is generic over documents, `lib/documents/schedule.js:177`) but there is no per-product schedule view.

### A12. Editor: collection content
- **Feature:** `/admin/editor?collection=<gid>`. `components/admin/editor/CollectionForm.js`.
- **Who:** as A11.
- **What it does:** Shows the collection's Shopify name, "Pinned products" (up to 24, in order, shown first on the collection page, null for none) and the layout (standard, sidebar) (`lib/registry/document-types.js:220-227`). The products, name and order rules stay Shopify's.
- **Backend:** as A11; publishes `collection_content_live`.
- **Frontend effect:** Collection page shows pins and layout after publish.
- **States:** as A11; collection removed from Shopify opens home with a note.
- **Proof:** `test:product-editor`, `test:documents`; `drill:editor`.
- **Status:** Working. Verified: code-read; suite exists.
- **Gaps:** No collection description or banner image content, no SEO fields, no collection-level sections (the `collection_layout` document's sections never render, D2), no merchandising rules (sort by sales, hide sold out), no scheduling of pins.

### A13. Editor and Studio: store-wide documents (header, footer, announcement, cart, collections page, layouts)
- **Feature:** Singleton documents in `lib/registry/document-types.js:47-176`: `announcement`, `header`, `footer`, `collections_index`, `product_layout`, `collection_layout`, `cart`, `design` (A4). Form `SettingsForm` + `MenuControl`.
- **Who:** write `storefront.write`; publish `storefront.publish`.
- **What it does:** Announcement bar: show toggle (default off), text (200, soft 90), link; a switched-on bar with no text blocks publish. Header and footer menus: automatic (lists collections) or custom (up to 12 items, 8 sub-items each, typed links) plus a layout template (header: standard, centered, floating pill, utility dock; footer: columns, minimal, wordmark, split). Collections page: featured (6), order (50) and hidden (50) collections; a handle both shown and hidden is refused. Product layout: template (classic, editorial) and sections (the protected "Product details and buy button" module plus up to one section above it). Collection layout: template (standard, sidebar). Cart: suggestion title and up to 8 suggested products.
- **Backend:** `saveDraft`, `publish`; publish checks include link targets (`lib/documents/checks.js`). Tables `documents`, `document_versions`.
- **Frontend effect:** On publish: the matching storefront chrome. Header and footer and layout templates can also be forced by a live uploaded theme (`resolvedSurfaceTemplateFor`, `lib/content/resolve.js:521`).
- **States:** a never-published singleton reads as its code default.
- **Proof:** `test:documents`, `test:editor-inspector`, `test:publish-checks`, `test:theme-render`; `drill:studio`.
- **Status:** Partial. Verified: code-read; suite exists.
- **Gaps:** Layout section lists mostly do not render (D2). No mega-menu with images, no per-page announcement targeting, no multiple announcement messages or scheduling, no cookie banner or popup builder in this area. Cart suggestions are a hand list, no rules.

# Publishing, schedules, undo, preview

### A14. Publish and publish checks
- **Feature:** Publish in the Editor (`components/admin/editor/publish/PublishPanel.js`, `publishModel.js:576 createPublishFlow`), the Studio (A6) and the Themes bar (A29). Server `lib/documents/publish.js:578`, checks `lib/documents/checks.js`, build `lib/documents/build.js`, commit `lib/documents/commit.js`.
- **Who:** `storefront.publish` (`documents-api.js:417`). The editor panel shows staff and support the reason (`STAFF_CANNOT_PUBLISH`, `documents-api.js:162`) and no Publish button.
- **What it does:** Publishes one document (`publish`) or up to 200 (`publishSet`), each at the revision and draft hash the founder reviewed (428 `REVISION_REQUIRED` / `REVIEW_REQUIRED` without them). Checks (all per `publish.js` header): structure and sanitizing always block; any other problem in an untouched section only warns (inherited rule); a hand-placed link to a page, collection or product that is missing, hidden or not live blocks, with an offer to publish the target in the same set (`LINKS_TO_UNPUBLISHED`); redirect loops and shadowed old addresses; slug clash (409 `SLUG_TAKEN` naming the other page); deleted, disabled or sold-out bundles, sold-out rails and missing media warn; brand readability errors block (A4); an empty home blocks (`HOME_EMPTY`); a draft equal to content taken offline needs `confirmRepublish` (409 `REPUBLISH_CONFIRM_NEEDED`); a closed store must open with its home page (409 `FIRST_PUBLISH_NEEDS_HOME`, with an offer). A document equal to live is skipped. Each published item returns its live URL and an Undo target. Issue actions in the panel: hide the section, remove the section, remove the item, publish both, go to the field. Unknown outcome (`PUBLISH_UNKNOWN`) is never rebuilt; the panel says "check what went live".
- **Backend:** `PUT /api/admin/documents { publish | publishSet }`. Writes in one batch: `document_versions` (fresh ids), `documents.published_version_id/published_hash`, `releases` list (`lib/releases.js`), `publish_log` (action `publish`), live rows and `search_outbox` for product and collection content, journal index version. After commit: cache tags, `theme_pin` (`after-commit.js`, 2.5 s per handler, `AFTER_COMMIT_TIMEOUT_MS` at line 150, best effort), `kickSearchReindex`. Audit `storefront.publish`.
- **Frontend effect:** The storefront changes on success; an open store keeps serving the old release until the batch commits.
- **States:** 422 with every issue (level blocks, warns, inherited; anchor and actions), 409 conflicts with the current document (`updatedByName`), 503 busy after 3 lost races, 503 unknown, 500 failed (nothing published).
- **Proof:** `test:publish-service`, `test:publish-checks`, `test:publish-ui`, `test:documents`, `test:perf-docs`; `drill:editor`, `drill:studio`, `drill:p6`.
- **Status:** Working. Verified: code-read; suites and drills exist.
- **Gaps:** No approval workflow (request, review, approve) between staff and admins. No pre-publish visual diff or screenshot comparison. No publish windows or freeze periods. No webhook or notification to the team on publish (only the audit row). No broken-image or accessibility check at publish beyond media-row presence. No content lint (spelling, claims) and no check for placeholder copy such as the press quotes defaults (D3).

### A15. Publish later (schedules)
- **Feature:** Publish later in the review (`publish/SchedulePicker.js`, `scheduleModel.js:9 SCHEDULE_WORDS`), the Studio menu (A7) and the Themes bar. Server `lib/documents/schedule.js` (`schedulePublish:177`, `cancelSchedule:237`, `runSchedule:372`), job `document_schedule` (`lib/platform/worker.js:195`), table `document_schedules` (migration 0045).
- **Who:** `storefront.publish`. Staff and support see the schedule's words and no control.
- **What it does:** Pick a date and time (5 minutes to 365 days ahead, in the founder's own time) for one document or a set. Each document must be unarchived, at the revision and draft the founder saw, have changes and no schedule already; then a dry-run publish applies every publish check. The draft hash is pinned. At the time the worker claims the set with one guarded update, re-checks that the scheduler may still publish here, publishes only if every draft still equals the pinned hash, writes `publish_log` action `scheduled`, settles, audits as the scheduler and kicks search. A set becomes `stale` (changed, archived, taken offline or published meanwhile), `failed` (could not publish on time, dead job) or `cancelled`. Cancel and Dismiss use `cancelSchedule`.
- **Backend:** `PUT /api/admin/documents { schedulePublish | cancelSchedule }`; `jobs` table in the control plane (idempotency key per set), `document_schedules`, `publish_log`. Audit `storefront.publish` with `scheduledPublish` / `scheduledPublishSkipped` (`schedule.js:297,345,441`). Cron `/api/jobs/tick` every minute (`vercel.json`).
- **Frontend effect:** Chip reads "Scheduled for <time>"; "Saving new changes stops the schedule" is shown; the storefront changes at the time. The Dashboard Publishing card lists scheduled sets and "Needs you" for stale or failed ones.
- **States:** 400 `TIME_OUT_OF_RANGE`, 409 `ALREADY_SCHEDULED`, 409 `NO_CHANGES`, 409 `SCHEDULE_RUNNING`, 409 `SCHEDULE_NOT_AVAILABLE` (no control-plane DB), 404.
- **Proof:** `test:publish-schedule`, `test:publish-ui`; `drill:studio` stage inplace.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Schedules only publish; no scheduled take-offline or unpublish. Precision is the cron tick (one minute, and only on a plan that allows minute crons). Editing a scheduled draft cancels it into `stale` rather than letting the founder re-pin. No calendar view of upcoming changes across the store (Dashboard lists them). No recurring schedules, no time-zone setting per store (uses the browser's).

### A16. Undo, take offline and Recently published
- **Feature:** `components/admin/editor/publish/UndoNotice.js`, `TakeOfflineConfirm.js`, `publishModel.js:1015 createUndoFlow`; server `lib/documents/undo.js` (`undo:738`, `undoSet:810`, `unpublish:859`, `listRecentlyPublished:891`).
- **Who:** `storefront.publish` for Undo, Take offline and the dry runs; `storefront.read` for the Recently published list (`documents-api.js:129-137`).
- **What it does:** Undo the last publish of one document or a whole set. A dry run first says what will change, or which live pages link to a page that Undo would take offline. The target is the document's latest undoable `publish_log` row that still matches live (following the copies earlier Undos made, so a second Undo steps further back). A singleton's first publish answers "This is the first published version." Taking a page offline keeps its draft and records an `unpublish` row; "Back on your store" is the Undo of that. Undo saves the replaced draft as "Saved before Undo" in History.
- **Backend:** `PUT /api/admin/documents { undo | undoSet | unpublish | listRecentlyPublished }`. Writes `document_versions`, `documents`, `publish_log` (action `undo` or `unpublish`), release list; audit `storefront.publish` (`undo.js:629`). Product and collection content is excluded (`PRODUCT_CONTENT_MESSAGE`, `undo.js:145`).
- **Frontend effect:** Storefront changes at once. Dashboard card and Themes bar show "Undo last publish".
- **States:** 409 `PUBLISHED_ELSEWHERE`, `DOCUMENT_CHANGED`, `SLUG_TAKEN`, `CANNOT_TAKE_OFFLINE` (singletons), 200 "nothing earlier to undo", 503 unknown or busy.
- **Proof:** `test:publish-undo`, `test:publish-ui`; `drill:editor` (undo with dry run), `drill:studio` stage inplace.
- **Status:** Partial. Verified: code-read; suite and drill exist.
- **Gaps:** Product and collection content cannot be undone or taken offline. Undo is one step per press; there is no "roll the whole store back to last Tuesday" (a store-level restore point). Only the last publish of a document is undoable from the menu; older versions are restored as a draft from History and then published.

### A17. Review of what will change (listChanges, keep the live section)
- **Feature:** The panel's review rows and per-row actions (`publish/PublishPanel.js`; server `lib/documents/changes.js`: `listChanges:102`, `keepLiveSection:340`, `keepAsEarlierDraft`; diff `lib/documents/diff.js`; design `affects` from `lib/registry/token-usage.js`).
- **Who:** read `storefront.read`; "Keep the live version" and "Keep as earlier draft" need `storefront.write`.
- **What it does:** For the open document lists in words what publishing changes (edited, moved, hidden, added, removed sections; product fields "back to Shopify's"). For the design it names the parts of the live store that use each changed token ("Every page: header and footer"). "Keep live version" puts one section's live version back into the draft (with a checkpoint of the replaced draft). "Keep as earlier draft" stores a body as an undo-saved version (max 10 kept).
- **Backend:** `PUT /api/admin/documents { listChanges | keepLiveSection | keepAsEarlierDraft }`; `service.rewriteDraft`, `keepEarlierDraft`. Audit `storefront.write` (`changes.js:354,364`).
- **Frontend effect:** Admin only.
- **States:** first publish rows, "never published or offline", 404, 409 `TOO_MANY_KEPT`.
- **Proof:** `test:doc-changes`, `test:doc-diff`; `drill:editor`.
- **Status:** Working. Verified: code-read; suite exists.
- **Gaps:** Words only, no side by side visual before and after. No per-field accept or reject beyond sections.

### A18. Autosave, conflicts and local backup (document store)
- **Feature:** `components/admin/editor/store.js:185 createDocumentStore`, `StatusLine.js`, `editorModel.js`.
- **Who:** write roles; for read-only roles every edit is refused so no `saveDraft` is ever sent (not by autosave, flush, backup or the keepalive on tab close).
- **What it does:** Every edit updates the local body at once and restarts a 700 ms pause; one `saveDraft` is in flight at a time; text typed during a save is saved next. A failure keeps the text and retries only when retryable or the network failed. A 409 `DOCUMENT_CHANGED` stops autosave and offers "Load theirs" (yours is kept as an earlier version) or "Keep mine" (theirs is kept). Server-replace operations (undo, keep live, discard, restore, unpublish) save pending edits first, hold autosave, adopt the server's body and re-apply edits typed meanwhile; an edit that cannot be re-applied is kept as an earlier draft first. A browser backup of unsaved edits is offered after a crash. `sendKeepalive` saves on tab close (body up to 60,000 bytes). A 422 from a draft over the size cap is shown as a note, not lost.
- **Backend:** `saveDraft` (`service.js:517`, one `libsql.batch`: revision-guarded UPDATE, abort guard, checkpoint and prune, `document_refs`).
- **Frontend effect:** Admin only.
- **States:** Saving, Saved, Offline, Could not save, conflict, backup offer, unsaved-leave warning.
- **Proof:** `test:editor-store`, `test:documents`; `drill:editor`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Conflict handling is last-writer-wins by choice, with no presence ("Asha is editing this page"), no live co-editing, no field-level merge. See D4 (one audit row per autosave).

### A19. Preview sessions and the preview frame
- **Feature:** `components/admin/editor/PreviewPane.js`, `previewMachine.js`, `editorModel.js:622 createPreviewController`, `documentsApi.js startDocumentsPreview`; routes `POST /api/admin/preview-session` (`lib/admin/preview-session-api.js:87`) and `GET /api/preview` (`app/api/preview/route.js`); table `preview_sessions` (migration 0022); `lib/preview-sessions.js:39`.
- **Who:** `storefront.read` (anyone who may look may preview) plus same-origin (`preview-session-api.js:92,96`). Support has the whole preview.
- **What it does:** `create` mints a session and its token (`p.<exp>.<sid>.<hmac>`, one hour, `PREVIEW_SESSION_TTL_MS`); the console sets the `_preview` cookie by fetch; the frame then shows the live list with every saved draft laid over it (documents that differ from live; before the first publish the base is the empty list). `showDesign` adds the design draft's colours to every page ("Show design changes"). `revoke` ends a session; logout revokes all of a person's sessions. The frame bar has device widths 375, 768 and 1280, reload, open in a new tab. The frame is re-minted when the session ends or no ready arrives in 3 s ("Reconnecting…"). Click in the frame selects the field (data-field marks, `components/sections/index.js:239`). A section the store cannot render in preview shows as the founder's note "This section couldn't be shown", never live.
- **Backend:** tables `preview_sessions`, reads `documents`, `document_versions`; storefront overlay in `lib/content/documents-reader.js`. A store not in documents mode: 500 `STORE_MODE_INVALID`; session gone: 404 `PREVIEW_SESSION_NOT_FOUND`.
- **Frontend effect:** Preview only (cookie bound to that browser); live shoppers never see drafts.
- **States:** Up to date, Updating, Could not update with the reason and the field to go to; session ended.
- **Proof:** `test:preview-overlay`, `test:preview-frame`, `test:logout-preview`; `drill:editor`, `drill:studio`, `drill:themes`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** A preview cannot be shared with someone without a console login (the token URL sets a cookie in the opener's browser; no read-only share link for a designer, agency or investor). One-hour session. No QR or real device preview, no compare-with-live slider, no preview of an uploaded theme package on someone else's browser.

### A20. Saved templates (old page templates)
- **Feature:** `/admin/editor/templates`. Page `app/(console)/admin/(authed)/editor/templates/page.js`; `components/admin/editor/templates/TemplatesList.js`; `lib/admin/saved-templates.js`; table `cms_templates` (migration `0014`).
- **Who:** read: all roles (page checks only that there is an actor). "Make a page from this" and "Insert into a page": `storefront.write` (RoleGate).
- **What it does:** Lists the store's old saved templates by family (read only: the table is never edited or deleted here). "Make a page from this" creates a new draft page from the template; "Insert into a page" appends the template's sections to the end of a page's draft.
- **Backend:** `libsql` read of `cms_templates` (the page reads it directly, `templates/page.js:34`); then `createDocument` / `saveDraft`.
- **Frontend effect:** Admin; a new draft page.
- **States:** empty list (a new store has no templates), mode error.
- **Proof:** `test:editor-ui`, `test:documents` (indirectly); no drill.
- **Status:** Partial. Verified: code-read.
- **Gaps:** Nothing links to this page (no nav item, no link from the editor or New page; only a code comment mentions it, `lib/admin/saved-templates.js:7`), and there is no way to create a template any more, so it is empty for every new store. The "New page" dialog offers no starting templates (blank, FAQ, privacy, brand story exist in `lib/content/templates.js:80` but are only reachable through the policy starters). No section-level or page-level blueprint library.

### A21. Releases page and API (retired)
- **Feature:** `/admin/releases` redirects to `/admin/dashboard#publishing` (`releases/page.js:9`). `GET/POST /api/admin/releases` (`lib/admin/releases-api.js`).
- **Who:** GET `storefront.read` (`releases-api.js:24`); POST `storefront.publish`, or `storefront.read` for `preview` (`:48`).
- **What it does:** GET returns the live release summary. POST with any of publish, schedule, rollback, cancel, approve, preview throws `StoreUsesDocumentsError` (409); anything else is 400.
- **Backend:** `lib/releases.js getLiveRelease`; no writes.
- **Frontend effect:** None.
- **States:** 409 for every legacy action.
- **Proof:** `test:logout-preview` (the legacy preview call), route table row `admin-routes.js:162-165`; `drill:studio` inplace checks the redirect.
- **Status:** Stub. Verified: code-read.
- **Gaps:** The API has no UI caller (see Routes with no UI). The "approve" and "rollback" words show the old Releases model had review states that no longer exist. Releases are not listed anywhere for the founder (the Dashboard card lists recent publishes only).

### A22. Reference pickers (`/api/admin/refs`)
- **Feature:** `GET /api/admin/refs` (`app/api/admin/refs/route.js`, `lib/admin/refs.js:166`). Callers `components/admin/shared/RefPicker.js:30`, `components/admin/offers/RefCombobox.js:229`, the editor's context.
- **Who:** `storefront.read` (`refs.js:167`).
- **What it does:** Paginated, searchable lookup of products (title, handle, SKU), collections, variants and bundles (`type=`), `ids=` hydration that returns `{id, missing: true}` for items the catalog lost, 1 to 50 per page (25 default), keyset cursor, `collection=` filter. Product titles are the published name; `shopify_title` shows Shopify's when it differs. Returns `syncedAt` so pickers can show freshness.
- **Backend:** reads `products`, `collections`, `product_content_live`, bundles via `lib/commerce/bundle-read.js`.
- **Frontend effect:** Admin pickers only.
- **States:** missing ids, empty, stale sync time.
- **Proof:** `test:refs`, `test:media-refs`.
- **Status:** Working. Verified: code-read; suite exists.
- **Gaps:** No filter by tag, vendor or stock in the picker. No multi-select with select-all.

# Themes (`/admin/themes`)

### A23. Themes library page and design draft bar
- **Feature:** `/admin/themes` (and `?status=archived`). Page `app/(console)/admin/(authed)/themes/page.js`; `components/admin/themes/ThemeLibrary.js:27`, `ThemeDraftBar.js:44`, `Swatch.js`, `theme-words.js`.
- **Who:** `storefront.read` (all roles) (`themes/page.js:24`). "Use this theme": `storefront.write`. Publish and Undo: `storefront.publish`. Upload and archive: `themes.manage` (owner, admin). Support sees every look and the bars with no write control.
- **What it does:** One page for: the design draft bar, "Storeasy themes" (five flagships, A24), "Curated style systems" (twenty UI Kit styles, A25), "Built-in looks" (Pulse and Glow, A26) and "Uploaded themes" (a table with an Installed / Archived filter, A27). Badges "Live" and "In your draft". A warning if the live theme was archived. **Draft bar** (shown when `doc_design` or a theme-changed layout has unpublished changes): "Your draft uses X. Your live store uses Y."; Preview (opens a preview session with the design shown in a new tab, A19); Publish (a confirm that lists every other pending layout or home draft with a checkbox, ticked only when the server suggests it, then `publishSet` of the design plus exactly the ticked drafts); Publish later (A15); Undo last publish; History link; the schedule's notice.
- **Backend:** `GET /api/admin/themes` (`app/api/admin/themes/route.js:24`) returns builtins, flagships, packages, archived, `state { live, draft, design, publishSet }` (`lib/themes/packages.js:425 themeState`). Writes go through the documents API and `POST /api/admin/themes/[id]` or `/api/admin/theme`. Tables `theme_packages`, `documents` (`doc_design`, layouts, home), `publish_log`.
- **Frontend effect:** Draft: admin only. Publish: the storefront look changes at once (kit attribute, brand tokens, surfaces, constrained styles, layouts).
- **States:** empty uploads ("No uploaded themes yet"), archived empty, loading (`themes/loading.js`), live-theme-archived alert, 409 conflicts.
- **Proof:** `test:theme-packages`, `test:theme-switch`, `test:theme-render`, `test:theme-format`, `test:flagship-themes`, `test:ui-kit-sections`; `drill:themes` (stages upload, render, switch, flagship), `drill:sf-styles`.
- **Status:** Working. Verified: code-read; suites and drills exist.
- **Gaps:** No side-by-side compare of two themes, no preview of a theme on a particular page type before choosing, no theme settings page (a theme's own options), no theme version history or "update available" for uploaded themes (flagships only), no per-page theme override, no seasonal theme scheduling except Publish later of the whole design.

### A24. Storeasy themes (five flagships)
- **Feature:** "Storeasy themes" cards. `components/admin/themes/FlagshipCards.js:22`; data `lib/themes/flagships.js` (Volt, Bloom, Loom, Harvest, Haven; `:246`); install and apply `lib/themes/packages.js` (`ensureFlagship:505`, `applyFlagship:513`, `listFlagships:554`).
- **Who:** read all roles; "Use this theme" `storefront.write` (`app/api/admin/themes/[id]/route.js:65`); no archive for anyone (`FLAGSHIP_NO_ARCHIVE`).
- **What it does:** Each card shows colours, vertical, description and a heading sample in its own face; Use this theme, "Update to X" when the version in use is older, Preview while in the draft, and Details (`/admin/themes/<slug>`). Choosing one installs it on first use (deterministic id, `source = 'storeasy'`, never counted toward the upload limit) and puts it in the design draft.
- **Backend:** `POST /api/admin/themes/<slug> { apply }` -> `applyFlagship` -> `applyPackage` (A29). Writes `theme_packages` (INSERT OR IGNORE), `documents`. Audit `themes.apply` (`packages.js:376`).
- **Frontend effect:** After Publish: storefront kit, tokens, surfaces and styles; layouts if a package sets them.
- **States:** 409 `NOT_READY` when a store is a migration behind (no `source` column); 409 `RESERVED_ID` if an upload took the same slug and version.
- **Proof:** `test:flagship-themes`, `test:theme-packages`; `drill:themes` stage flagship.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Five themes only. Each flagship's optional home layout includes example copy (see D6). No themes marketplace, no third-party theme submission, no vertical filters.

### A25. UI Kit style gallery (twenty signature styles)
- **Feature:** "Curated style systems (20)". `components/admin/themes/UiKitStyleGallery.js:20`; data `lib/themes/ui-kit-styles.js` (`UI_KIT_STYLES`, `:839`; card `uiKitCard:869`); apply `applyUiKitStyle` (`packages.js:578`), list `listUiKitStyles` (`:584`).
- **Who:** read all roles; Use this theme `storefront.write` (`themes/[id]/route.js:72-74`).
- **What it does:** Cards with a colour sample, vertical, light or dark mode, corner and button shape, heading face, description and an All / Light / Dark filter. The twenty are: cloud-canvas, midnight-neon, noir-atelier, cobalt-studio, kinetic-mono, linen-atelier, earth-organic, navy-club, nordic-grid, pop-brutalist, pantry-olive, blush-issue, precision-glass, schematic-orange, champagne-hall, dark-roast, coral-bazaar, botanical-apothecary, carbon-telemetry, archival-folio. Use puts it in the draft (installed on first use as a `storeasy` package); Preview shows when it is in the draft; Details opens `/admin/themes/<slug>` with Download. Hidden on the Archived view.
- **Backend:** as A24 (`POST /api/admin/themes/<slug> { apply }`). Each style passes `parseThemePackage`, `validateStyles` and `checkBrand` (`test:ui-kit-sections`).
- **Frontend effect:** as A24.
- **States:** empty gallery renders nothing. Every style's package carries a three-section home layout (hero, collections grid, a rich-text "story") with its own sample copy (`ui-kit-styles.js:170-205`, copy per style from `:239`); the card has no `summary`, so the dialog's "Also use its home layout (3 sections)" count is the hard-coded fallback `?? 3` (`UiKitStyleGallery.js`).
- **Proof:** `test:ui-kit-sections`, `test:theme-packages`; `drill:sf-styles`, `drill:themes` (not by name for this gallery).
- **Status:** Working. Verified: code-read; suite exists. The drills do not name the gallery.
- **Gaps:** Choosing the home layout writes invented sample copy such as "Built for fast browsing / member favourites" into the home draft (D6). The gallery's cards are CSS approximations drawn in the console, not renders of the real storefront (the real look is the Preview). No filter by vertical. No "customise style" panel beyond the Design tab (A4).

### A26. Built-in looks (Pulse and Glow)
- **Feature:** "Built-in looks" cards in `ThemeLibrary.js:64-89`; `lib/themes/kits.js` (`KITS`, `applyKit:205`); route `POST /api/admin/theme { action: "apply", kit }` (`app/api/admin/theme/route.js:74`), `GET /api/admin/theme` (`:42`).
- **Who:** `storefront.read` (GET), `storefront.write` (POST) (`theme/route.js:44,76`).
- **What it does:** Pulse (nutrition and performance, lime accent, sans) and Glow (beauty, rose accent, serif display). "Use this theme" writes a `doc_design` draft naming the kit, optionally its brand, and clears any uploaded package. The route can also write the kit's hero preset into the home draft (`withPresets`, default on); the Themes page always sends `withPresets: false` (`ApplyThemeDialog.js:42`).
- **Backend:** `applyKit` -> `documents.saveDraft/createDocument` (never publishes); audit `storefront.write` on `theme:<kit>@<version>` (`kits.js:261`). 409 `DESIGN_CHANGED`, 422 `UNKNOWN_KIT`; a hero write that fails after the design saved returns 200 with a note (`HERO_FAILED_NOTE`, `theme/route.js:55-126`).
- **Frontend effect:** After Publish: kit surfaces and tokens.
- **States:** revision stale, note after partial apply.
- **Proof:** `test:design-doc` (the route is driven there), `test:theme-switch`; `drill:themes`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** The default presets ("Fuel the work. Proteins, pre-workouts and daily essentials", `kits.js:25-29`; "Your glow, daily. Skincare…", `:44-48`) are vertical-specific copy that the API writes into a founder's hero if called with the default (D6). Only two bases exist for uploaded packages (`BASES = pulse, glow`, `package-format.js:20`).

### A27. Upload a theme package
- **Feature:** "Upload theme" in the page header. `components/admin/themes/UploadThemeDialog.js`, `UploadIssues.js`; route `POST /api/admin/themes` (`app/api/admin/themes/route.js:35`); `lib/themes/packages.js:222 uploadPackage`, `package-validate.js:192`, `package-guard.js:86`, `package-format.js`.
- **Who:** `themes.manage` (owner, admin) (`themes/route.js:36`); the button is hidden for others and the route answers 403. Staff cannot upload.
- **What it does:** Picks a `.theme.json` file, reads it as text and posts it (limit 256 KB, 413 on the header and again while reading). The package format `storeasy-theme/1` is data only: tokens (brand), two surfaces (header, hero) with contrast of 4.5:1, template choices (product page, collection page, header, footer), optional home sections (through the registry validator, no pictures or files) and constrained style rules (a `part` and allowed properties). A refusal scanner rejects scripts, event handlers, HTML, `import`, `__proto__` and encoded variants before any other check. Limits: 60 style rules, depth 12, 5,000 nodes, 30 installed packages per store (`package-format.js:9-17`). A refusal is 422 listing every issue (at most 20) with its place in the file. Rows are immutable (slug + version unique), archived never deleted.
- **Backend:** `uploadPackage` writes `theme_packages` (migration 0034) and audit `themes.upload` (`packages.js:261`); a refusal logs `theme_upload_refused` with codes and size only.
- **Frontend effect:** None until chosen and published.
- **States:** busy, success summary of what the theme sets, refusal list, 413.
- **Proof:** `test:theme-format`, `test:theme-packages`; `drill:themes` stage upload (including an "evil" package).
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** The operator flag `ff_theme-packages` can switch uploaded themes off fleet-wide, and then Apply fails with 409 `TURNED_OFF_BY_STOREASY` (`packages.js:327`). No theme authoring tool, schema docs link or sample file in the dialog. No code in themes by design, so no custom sections, fonts or scripts.

### A28. Theme detail, download and archive
- **Feature:** `/admin/themes/[id]` (id `thm_<16 hex>` or a flagship or UI Kit slug). Page `themes/[id]/page.js`; `ThemeDetail.js`, `ArchiveThemeDialog.js`; route `GET /api/admin/themes/[id]` and `?download` (`themes/[id]/route.js:33`), `POST { archive: true }` (`:84`).
- **Who:** read and download `storefront.read`; archive `themes.manage`; Use this theme `storefront.write`.
- **What it does:** Shows the theme in words (tokens, surfaces, templates, home sections, style rules), a Download package link (the stored normalised JSON; flagships and UI Kit styles download their newest version), Use this theme or Update to a newer version, and Archive. Archive removes it from the library but keeps it, so an old version of the store that used it still renders on Undo. Archive is refused (409) while the theme is live or in the design draft, and always for flagships.
- **Backend:** `getPackage`, `packageFile`, `archivePackage` (`packages.js:187,201,266`); audit `themes.archive` (`:278`). Unknown id: 404.
- **Frontend effect:** None.
- **States:** not found, archived row shown with its state.
- **Proof:** `test:theme-packages`; `drill:themes` stage upload (page and Download), `stage-switch`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** No restore of an archived theme (the Archived filter lists them; there is no un-archive action in the UI), no delete, no diff between two versions of the same theme, no usage list (which pages or stores use it).

### A29. "Use this theme" (apply dialog)
- **Feature:** `components/admin/themes/ApplyThemeDialog.js:26`; `POST /api/admin/themes/[id] { apply: { withBrand, withHome, confirmHome, revision } }` (`themes/[id]/route.js:60-83`); `lib/themes/packages.js:319 applyPackage`.
- **Who:** `storefront.write` (staff included), `themes/[id]/route.js:65`.
- **What it does:** Puts the theme in the design draft. "Also use its colours" (default on) writes `settings.brand` from the package tokens over its base kit's brand. "Also use its home layout (N sections)" (default off, only for packages with home sections) replaces the home draft with the package's sections, and needs a second tick ("Replace my home page draft with this theme's sections") when a home page exists (409 `HOME_CONFIRM_NEEDED`). The package's header, footer, product and collection layouts are written into those layout drafts. A stale revision is 409 `DESIGN_CHANGED`.
- **Backend:** writes `documents` (`doc_design`, `doc_header`, `doc_footer`, `doc_product_layout`, `doc_collection_layout`, optionally `doc_home`) via `lib/documents/service.js`; audit `themes.apply`. Never publishes.
- **Frontend effect:** Draft only; the draft bar (A23) offers Preview and Publish.
- **States:** archived (409), missing, unreadable, off by Storeasy, validation 422.
- **Proof:** `test:theme-switch`, `test:theme-packages`; `drill:themes` stage switch.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Applying overwrites header, footer and layout drafts without listing what was replaced (only the home page has a confirm). No undo of "Use this theme" besides Undo after publish or History restore on each document, since it touches up to six documents at once.

# Media (`/admin/media`)

### A30. Media library: browse, search, filter
- **Feature:** `/admin/media`. Page `app/(console)/admin/(authed)/media/page.js`; `components/admin/media/MediaLibrary.js:27`, `MediaToolbar.js`, `MediaGrid.js`; read model `lib/admin/media-library.js:116 listLibrary`.
- **Who:** `storefront.read` for the page and `GET /api/admin/media?view=library` (`media/route.js:31`). Writers get extra controls (RoleGate "hide").
- **What it does:** Active and Archived tabs with counts, search by file name or alt text, type filter (png, jpeg, webp, gif, svg), sort (newest, oldest, name, size), grid or list view, 50 per page by cursor. Shows originals with their thumb variant. A failed first read shows an error with Try again.
- **Backend:** `listLibrary` reads `media` (no blobs, never the storage address; every URL is `/api/media/<id>`). A store without migration 0025 lists everything as active.
- **Frontend effect:** None.
- **States:** empty library, no matches, error with retry, loading skeleton (`media/loading.js`), 400 `INVALID_QUERY`.
- **Proof:** `test:media-library`, `test:media-upload`; `drill:media`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** No folders, tags or collections of files, no bulk select (bulk archive, delete, download), no filter by "used" or "unused", no filter by date or uploader, no rename, no replace-in-place keeping the URL, no image editing (crop, focal point). No storage meter or quota (no plan limit on media found in the media code or entitlements).

### A31. Media upload
- **Feature:** "Upload" button and drop zone. `components/admin/media/UploadZone.js:22`; `lib/media-upload.js:218 uploadImage` (shared with the picker); route `POST /api/admin/media` (`media/route.js:49`); `lib/media.js:112 saveMedia`.
- **Who:** `storefront.write` (`media/route.js:50`); the zone is only rendered for writers.
- **What it does:** Several files at once, one row and progress bar per file, one at a time so a duplicate in the batch dedupes. The browser resizes, finds dimensions and makes a thumbnail first (`media-upload-plan.js`). Server rules: png, jpeg, webp, gif up to 1.5 MB each and svg up to 300 KB (`MEDIA_MIME`, `lib/media.js:40`), the bytes must match the declared type (magic-byte sniff), SVG is sanitized before it is stored, name cleaned to 120 characters, alt up to 300. Same content (sha256) and variant returns the existing row (dedupe); uploading an archived file brings it back and says so.
- **Backend:** inserts `media` (blob in the store database, or in R2 when configured with `storage_url`, fallback to blob on a pre-0027 schema); optional `thumb` as a variant row. Audit `storefront.write` `media:<id>` with filename, size, thumb (`media/route.js:89`). Errors: 422 `MEDIA_INVALID` with every reason; DB failure is 5xx.
- **Frontend effect:** None until used in a document.
- **States:** per-file success or refusal words, deduped note, "brought back from archive" note.
- **Proof:** `test:media-upload`, `test:media-library`; `drill:media`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Images only (no video, PDF or other documents, no audio). 1.5 MB cap after client resize. No bulk URL import, no import from Shopify files, no CDN image transforms (width variants) beyond one thumb, no AVIF. The unauthenticated read route `/api/media/[id]` is the storefront's concern (not traced here).

### A32. File details: alt text, copy URL, "Where it's used"
- **Feature:** Details sheet. `components/admin/media/MediaSheet.js:219`; `PATCH /api/admin/media { id, alt }` (`media/route.js:99`); `PUT /api/admin/media { id }` for usage (`:144`); `lib/media.js:211 setMediaAlt`, `:272 mediaUsage`.
- **Who:** Everyone opens it and reads the usage (`storefront.read`, PUT is a read, `admin-routes.js:130`). Editing alt: `storefront.write`.
- **What it does:** Preview, name, type, size, dimensions, uploaded date, Copy URL. Alt text is a field with Save for writers and text for others, with a note when empty. "Where it's used" lists documents by page name and state (live, draft, an earlier published version), the brand settings and the store settings.
- **Backend:** `document_refs` (indexed on every version write), `documents.draft` text scan, retained releases, tenant config strings (`lib/media.js:285-345`). The scan fails closed (throws) when it cannot read the tables.
- **Frontend effect:** Alt text change shows in drafts and future publishes where the image was picked without its own alt; the image's stored alt is copied into a section at pick time.
- **States:** usage error is a 5xx with code; not found 404.
- **Proof:** `test:media-library`, `test:media-refs`; `drill:media` (usage and alt).
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Alt text edited here does not update sections that already copied the alt at pick time (the picker copies alt into the section, `fields/controls.js:531`). No AI alt-text suggestion, no missing-alt report across the library, no usage count in the grid.

### A33. Archive and bring back a file
- **Feature:** Archive and Bring back in the sheet; `PATCH /api/admin/media { id, archived }` (`media/route.js:104`); `lib/media.js:246`.
- **Who:** `storefront.write`.
- **What it does:** Hides a file and its variants from the library and pickers without deleting it, so live pages and history keep working. Bring back reverses it. Offered as "Archive it instead" when Delete is refused.
- **Backend:** sets `media.archived_at`; 409 `MEDIA_ARCHIVE_UNAVAILABLE` on a store without migration 0025; 404 `MEDIA_NOT_FOUND`. Audit `storefront.write` with `archived`.
- **Frontend effect:** Archived files disappear from the picker; files already placed in documents keep showing on the storefront.
- **States:** unavailable (migration behind), gone.
- **Proof:** `test:media-library`; `drill:media`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** No auto-archive of unused files, no scheduled cleanup.

### A34. Delete a file
- **Feature:** Delete with confirm. `components/admin/media/DeleteMediaDialog.js`; `DELETE /api/admin/media { id }` (`media/route.js:122`); `lib/media.js:386 deleteMedia`, `:368 guardedDelete`.
- **Who:** `storefront.write`, so **staff can delete files** (it is not an admin-only action).
- **What it does:** Deletes an original and its variants only if nothing uses it. The check and the DELETE are one guarded statement (documents mode, no indexed ref in any version, no draft or release referencing the id or its derivatives, not the brand or site settings) (`lib/media.js:368-380`). A used file is 409 `MEDIA_IN_USE` with the places by page name, and the dialog offers "Archive it instead". There is no force option anywhere.
- **Backend:** deletes `media` rows; audit `storefront.write` with `deleted: true`. 409 `MEDIA_CHANGED` if the uses moved mid-delete; 404.
- **Frontend effect:** None for unused files.
- **States:** in use, changed, gone.
- **Proof:** `test:media-library`, `test:media-refs`; `drill:media` (used file refused, unused deleted).
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** A file ever published keeps a reference in the retained versions, so it can never be deleted, only archived (by design, to keep Undo working). The delete does not remove an object stored in R2 (no delete in `lib/media-storage.js` is called from `deleteMedia`), so the object stays in the bucket (D7). Permanent delete of a file is a staff action with no extra confirmation role.

### A35. Media picker (inside the editor)
- **Feature:** `components/admin/shared/MediaPicker.js`; glue `components/admin/editor/fields/index.js createLibraryPicker`; used by the image control, gallery control, brand step logo.
- **Who:** `storefront.read` to browse; `storefront.write` to upload from the picker.
- **What it does:** A dialog listing the library's originals; choose one or upload a new file (same `uploadImage` path, A31). Returns `{ media: "/api/media/<id>", alt }`. Archived files are not listed.
- **Backend:** `GET /api/admin/media` (the unpaged listing: every original with its variants, `lib/media.js:173`) and `POST /api/admin/media`.
- **Frontend effect:** The picked image is stored in the draft; shown after publish.
- **States:** loading, error, empty.
- **Proof:** `test:media-picker`, `test:media-upload`; `drill:editor`.
- **Status:** Partial. Verified: code-read; suite exists.
- **Gaps:** The picker loads the whole library in one request with no search, filter or paging (D8); the Media page itself is paged. No recent-first or "used here" sorting. No stock photo or AI image source.

# First run, brand step and policy pages

### A36. First-run generator (the starting store)
- **Feature:** Generates a draft home page and brand from the catalog with no AI. `GET/POST /api/admin/first-run` (`app/api/admin/first-run/route.js`), `lib/first-run/generate.js` (`generateFirstStore:208`, `describeFirstStore:280`), `lib/first-run/plan.js`. Callers: onboarding start panel (`components/admin/onboarding/useStarterStore.js:38,53`), the Editor page render (`editor/page.js:86,125`), and the catalog sync worker (trigger `sync`).
- **Who:** GET `storefront.read` (`first-run/route.js:29`); POST `storefront.write` (`:44`), and a signed-in role that cannot edit gets 403 with plain words (`cannot_edit`). The Editor page runs it for anyone who can edit; support never triggers it. The generator itself re-checks `canEdit`.
- **What it does:** When the store has never opened (no live release), the latest catalog sync is complete, and `doc_home` is absent or untouched (generator-owned or the empty body), it writes a home page and a design as drafts under the system actor `system:first-run`. Home: a hero titled with the store name (cut to 60), a subtitle from fixed templates filled with collection titles (or a default line), one button to `/collections` when a collection has stock (else `#new`), the first available product's image; a collections grid when two or more collections have stock; up to two product rails on collections with known in-stock products; a newest products section. The design is the founder's palette from onboarding, else Slate; never lime. Every word comes from fixed templates, the store name or catalog text (`plan.js` header; a provenance test). A home the founder wrote is never touched ("founder_started"), and nothing is written then. A run that stopped half way answers `homeWritten: true` with its own words. Never publishes.
- **Backend:** `createFirstRunDocuments` in `lib/documents/service.js:1068` (all or none per call; one retry on `FIRST_RUN_RACE`); `catalogSyncProgress` (`lib/platform/sync-jobs.js`). Tables `documents`, `document_versions`, `cms_state`. Audit `storefront.write` on `first-run` (`first-run/route.js:58`) for the console trigger only (the sync and editor triggers write no audit row).
- **Frontend effect:** Draft pages only. The first Publish opens the store (A14, A39).
- **States:** `ran:false` reasons (live, catalog not confirmed, founder started, home left for founder), half-finished words, 500 and 403 words. The Editor GET render performs the write on first open; failure is logged and the editor opens as it would have (`editor/page.js:94`).
- **Proof:** `test:first-run`, `test:first-sync`; `drill:p6` stages baseline, a, generate.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** One layout only; no choice of starter (vertical templates), no re-run to refresh the home after the catalog changes (a founder-edited or published home is never refilled), no AI-written copy option, no import of existing pages from Shopify (pages, blogs). A write on a GET render (the Editor) is invisible in the audit log (D5).

### A37. Brand step (colours, logo, theme, description)
- **Feature:** Onboarding's Brand step. `GET/POST /api/admin/brand-step` (`app/api/admin/brand-step/route.js`), `lib/first-run/brand-step.js` (`readBrandStep:215`, `saveBrandStep:268`), UI `components/admin/onboarding/BrandStepPanel.js`, `ThemePicker.js`, `BrandPreview.js`, `brandModel.js`.
- **Who:** GET `storefront.read` (`brand-step/route.js:36`); POST `storefront.write` (`:51`). A changed one-line description also needs `settings.write` (`DESCRIPTION_PERMISSION`, `brand-step.js:98`) so staff can save colours and logo but not the store description.
- **What it does:** Save or Skip. Pick a flagship theme (or "Keep the simple look"), one of six curated palettes (Ink, Slate, Navy, Stone, Forest, Clay; `lib/themes/palettes.js:37`, or the theme's own colours), a picture logo from the library with alt text (or remove it), and a description of up to 160 characters. Colours, logo and theme go into the `doc_design` draft (created or saved at the revision sent, under the founder's own actor); the theme's layouts go into their drafts. Skip writes no document and records `config.onboarding.brand_step`. The answer says what shows now (the description) and what shows after publish (colours, logo). A stale revision is 409 `DOCUMENT_CHANGED` with the current document.
- **Backend:** `documents` writes; one control-plane write `patchTenant` merging `config.onboarding.brand_step` and, when changed, `config.site.tagline`. Audit `storefront.write` (or `settings.write` when the description went live) on `brand-step`, including a partial-save row (`brand-step/route.js:57-71`). Every refusal is decided before anything is written.
- **Frontend effect:** Description is live at once (settings); colours, logo and theme after Publish.
- **States:** skipped, saved, refused with plain words, 5xx with code, half-finished save audited.
- **Proof:** `test:brand-step`, `test:onboarding-brand`; `drill:p6` stage b (brand), `drill:p6 onboarding`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Six palettes only, no custom colour at this step (custom colours are in the Design tab). No favicon or social image step. The logo must be a library image (png, jpeg, webp, gif, svg), no logo-by-URL.

### A38. Policy starters (privacy and returns pages)
- **Feature:** "Start a privacy page", "Start a returns page" and "I've read it". `POST /api/admin/policy-start` (`app/api/admin/policy-start/route.js:34`), `lib/first-run/policy-start.js` (`startPolicyPage:102`, `markPolicyRead:149`), rule `lib/documents/policy-pages.js`, template text `lib/content/templates.js:80`. Callers: the publish panel (`publishModel.js:270`), `components/admin/onboarding/OpenStepPanel.js`, `StepPanels.js`, `PolicyReader.js`.
- **Who:** `storefront.write` (`policy-start/route.js:36`). Exactly one action per request (anything else 400). Publishing the pages needs `storefront.publish`.
- **What it does:** Creates a draft `page` from the starter template (privacy at `privacy-policy`, returns as "Terms of service" at `terms`), written under the system actor `system:policy-starter`, which marks it "waiting for your review". "I've read it" re-saves the draft unchanged under the founder so it counts as reviewed. The review rule: a policy page counts for opening and onboarding when it is live, in the publish set, or a draft whose last writer is not the starter. A starter never counts unless published in a set, and the system never publishes legal text the founder has not read. The returns text uses the store's actual return window (`returnsWindowDays`) and leaves out the refund-timing days no setting backs.
- **Backend:** `createDocument` / `saveDraft`; audit `storefront.write` with `policyStart` or `policyMarkRead` (`policy-start/route.js:45`). 409 `POLICY_PAGE_EXISTS` if a page of that kind exists in any state, 409 `SLUG_TAKEN` with a link to the page holding the address.
- **Frontend effect:** Draft pages; counted by the opening checks (A39).
- **States:** exists, slug taken, cannot edit, mode error 503.
- **Proof:** `test:policy-start`, `test:open-checks`; `drill:p6` (open-step, open).
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Only two kinds (privacy, returns). No shipping policy, no terms of sale, no cookie policy, no grievance officer or contact page (India), no GST or seller-details page starter. The privacy starter makes factual promises the store may not keep ("Analytics events, only with your consent", "we'll action it within 30 days", "We don't sell your personal data") with no settings behind them (D3). Slug detection is by words in the slug (`/privacy/`, `/terms|refund|return/`), so renaming a page's address changes whether it counts.

### A39. "Before you open your store" (opening checks)
- **Feature:** The review shown when a publish would open the store. `PUT /api/admin/documents { openingChecks }` (`documents-api.js:129`), `lib/documents/opening.js:230 openingReport`, panel `components/admin/editor/publish/PublishPanel.js`, onboarding step 4.
- **Who:** read `storefront.read`; publishing `storefront.publish`.
- **What it does:** A read that never writes. Returns every item in order: payment, maintenance (only while on), privacy, returns, test order, catalog, contact details, design, each with a level (block, warn, info, ok), plain words, a link or action buttons (start a policy, I've read it). Rules at publish when the set opens a closed store (`publish.js` header): payment unavailable (checkout off, Shopify mode, billing degraded) is 409 `STORE_CANNOT_TAKE_PAYMENT`; an unpublished design draft left out is 409 `OPENING_NEEDS_DESIGN` with an offer; with the check on and no design row a slate design draft is made; a missing privacy or returns page is 409 `OPENING_NEEDS_POLICIES`; any warning needs `confirmOpen`. A set of only product and collection content opens nothing and skips these. On a live store, publishing a policy page that leaves no live page of its kind answers 200 with a `POLICY_PAGE_MISSING` warning.
- **Backend:** reads checkout and billing state, catalog counts, orders, settings; no writes.
- **Frontend effect:** Decides whether and how the first Publish opens the storefront to shoppers.
- **States:** items per level; an offer to publish the set plus the design and founder-saved policy drafts.
- **Proof:** `test:open-checks`, `test:publish-service`; `drill:p6` (open, open-step), `drill:editor`.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** Fixed list of eight items; no custom checklist, no go-live review by a second person, no check of shipping rates, tax or domain connection beyond what the items read, no "soft launch" (password-protected store) option here.

# Storefront side effects in this area

### A40. What the storefront renders from published content (per surface)
- **Feature:** The mapping from published document to shopper page. Reader `lib/content/documents-reader.js`; resolve `lib/content/resolve.js`; sections `components/sections/index.js`, `HomeSections.js`; pages `components/ContentPage.js`; product page `app/(storefront)/products/[handle]/page.js:124` (`resolvedPdpExtras`).
- **Who:** shoppers read; founders see the same code in preview (A19).
- **What it does:**
  - **Home:** every registered kind renders, in order, each through `SectionView` (`registrySectionsFromBody`, `documents-reader.js:345`). A section with no data (no products, no bundles) renders nothing; in a preview a hidden bundle, tabbed or hotspot section shows a founder note saying why.
  - **Page, campaign, journal:** only text, rich_text, image_with_text and faq render (`PAGE_LEGACY`, `documents-reader.js:348-362`). Everything else is dropped.
  - **Product page layout:** the protected product module is Storeasy's own; sections above and below turn into accordions only for rich_text, text and faq (`pdpExtrasFromBody`, `:403-416`). Banner, image_with_text and product_rail on this document are dropped.
  - **Collection layout:** only the `template` setting is read; the layout's sections are not rendered anywhere (`resolve.js:526` reads templates only).
  - **Product and collection content:** overlays and modules from the live rows.
  - A section that throws is left out live and shown as a note in preview.
- **Backend:** reads the release list, `document_versions`, `product_content_live`, `collection_content_live`; per-request cache with tags cleared on publish.
- **Frontend effect:** as stated.
- **States:** empty page shows a neutral message and a link to collections (`EmptyPageNote`).
- **Proof:** `test:sections-render`, `test:ui-kit-sections`, `test:registry-contract`, `test:perf-docs`; `drill:p5`.
- **Status:** Partial. Verified: code-read.
- **Gaps:** See D1 and D2: the editor offers many kinds on surfaces that do not draw them. No conditional rendering (audience, geography, device), no A/B of sections from the registry (Experiments is a separate area).

### A41. Theme package render and operator kill switch
- **Feature:** `lib/themes/live-package.js` (`packageFor:88`, `renderablePackage:61`); storefront layout compiles surfaces, templates and constrained styles per request.
- **Who:** shoppers; operators control `ff_theme-packages` (platform console).
- **What it does:** The published `doc_design` names a package (`settings.theme.package`); the storefront reads that row (one cached read per store and package), applies base kit, tokens, surfaces and compiled styles. Styles can target only listed parts (header link, hero title, product card, badge, collection card, section heading…), none inside the buy box, cart or checkout. If the package row is missing, unreadable or archived it renders the base kit and logs `theme_package_missing`. With the flag off, uploaded packages render as their base kit (flagships keep rendering); if the flags cannot be read the package stays on.
- **Backend:** `theme_packages` read; flag read from the control plane.
- **Frontend effect:** Look of every storefront page.
- **States:** killed (Apply is refused with `TURNED_OFF_BY_STOREASY` for uploads), missing, archived live theme (alert in Themes, publish blocked: `PACKAGE_ARCHIVED_WORDS`).
- **Proof:** `test:theme-render`, `test:theme-packages`; `drill:themes` stage render.
- **Status:** Working. Verified: code-read; suite and drill exist.
- **Gaps:** No notice to the founder in the console that the operator switched uploaded themes off (the draft bar does not say so; Apply fails with a message).

### A42. Audit trail for content and design changes
- **Feature:** `audit_log` rows from `lib/platform/audit.js`, listed in Settings > Audit (another area).
- **Who:** written by every write above; read by `audit.read` (owner, admin).
- **What it does:** `storefront.write` on `document:<id>` for every draft write, `media:<id>`, `first-run`, `brand-step`, `theme:<kit>@<v>`; `storefront.publish` on `release:<id>` or `set:<id>` for publish, schedule, cancel, undo; `themes.upload`, `themes.apply`, `themes.archive`. Publish also writes `publish_log` in the same batch (the rule: publishes write it atomically).
- **Backend:** `audit()` is best effort (never throws); `publish_log` is atomic with the publish.
- **Frontend effect:** none.
- **States:** none.
- **Proof:** `test:documents`, `test:publish-service`, `test:security` (route coverage).
- **Status:** Partial. Verified: code-read.
- **Gaps:** One audit row per autosave (D4); the Editor-triggered generator and sync-triggered generator write no audit rows; a failed audit write is silent for drafts and media; no diff of what changed in the audit row (draft rows hold only op and revision).

---

# Section kinds (`lib/registry/sections.js`)

23 kinds are declared (`SECTION_DECLARATIONS`, `sections.js:37-496`) and each has a renderer in `components/sections/index.js:69-95` (`test:sections-render` runs `checkSectionComponents`). "Allowed on" is the declaration's `documentTypes` (`CONTENT_DOCS` = home, page, campaign, journal; `LAYOUT_DOCS` = product_layout, collection_layout; `sections.js:32-33`). "Renders on" is what the storefront actually draws (A40): **home draws all kinds; page, campaign and journal draw only text, rich_text, image_with_text and faq; the product layout draws only rich_text, text and faq (as accordions); the collection layout draws none.** "Invented claims" says whether the defaults a founder gets when adding the section (`newSection`, from `default:` values) contain statements of fact the store has not made. A kind without `startsIncomplete` is meant to publish clean as added (`sections.js:20-23`), so those defaults can go live unedited.

| id (line) | Label and what it shows | Data source | Default content | Allowed on / renders on | Invented claims in defaults? |
|---|---|---|---|---|---|
| `hero` (`:39`) | Hero: title, highlighted words, subtitle, two buttons, badge, image, layout (default, split, spotlight, editorial). Home only, first position, max 1. | Static settings | Title "Welcome to our store"; subtitle "Browse the full catalog and check out in a few easy steps."; button "Shop all collections" to `/collections` | home / home | No (generic) |
| `collections` (`:67`) | Collections grid, eight layouts (grid, bento, split, avatars, rail, editorial_index, triptych, masonry) | `featured_collections`: the collections page document's curated list, else the store's featured collections | Title "Shop by collection", 6 shown, layout grid | content docs / home only | No |
| `new` (`:86`) | Newest products | `newest_products` (limit 1 to 24) | Title "New arrivals", 8 | content docs / home only | No |
| `banner` (`:98`) | Banner: title, text, button. Starts incomplete (blank). | Static | Empty (incomplete until text is written) | content docs + both layouts; not offered on page, campaign, journal (`NOT_OFFERED`, `:523`) / home only | No |
| `rich_text` (`:116`) | Rich text block (HTML up to 20,000, sanitized) | Static | Empty, starts incomplete | content docs, layouts, product content / home, pages, product accordions | No |
| `image_with_text` (`:128`) | Image with text: image (required), side, title, text, caption, button | Static (library image) | Empty, starts incomplete | content docs, layouts, product content (not offered for new product modules) / home; on pages only image and caption survive (title, text, button, side dropped by `PAGE_LEGACY`, `documents-reader.js:351`) | No |
| `product_rail` (`:144`) | Product rail on one collection; hides below 3 products (or the chosen limit if lower) | `collection_products` (featured or hand-pinned order) | Title "Featured products", limit 8; a new rail binds a real collection with stock when one exists, else incomplete | content docs + layouts / home only | No |
| `text` (`:165`) | Title and up to 100 paragraphs (4,000 each) | Static | Empty, starts incomplete | content docs, layouts, product content / home, pages, product accordions | No |
| `faq` (`:184`) | Questions and answers (up to 30), keyboard accordion with deep links | Static | Empty, starts incomplete | content docs, layouts, product content / home, pages, product accordions (one per question) | No |
| `bundle_card` (`:201`) | One bundle with products, price and saving, states shown by the bundle words | `bundle_by_id` (prefetched in one read per page) | Empty, starts incomplete | home / home | No |
| `bundle_grid` (`:214`) | Up to 12 bundles side by side | `bundles_by_ids` | Heading "Bundles", empty list, starts incomplete | home / home | No |
| `product_main` (`:229`) | Product details and buy button, protected (cannot be hidden or removed), max 1 | `route_product` (the product page's own product) | No settings | product_layout / product page | No |
| `promo_bar` (`:241`) | Promo bar with up to 6 messages; modes marquee, static, countdown (1 to 72 hours); link; dismissible | Static | "Complimentary express shipping on qualifying orders" and "New seasonal arrivals live across the catalog"; marquee, 6 h, dismissible | home / home | **Yes** (a shipping promise); the countdown mode restarts at the full hours on every page load (D9) |
| `hero_slider` (`:263`) | Slider of up to 5 slides written as `Headline | Subtitle | Button text`; one shared button destination; **three** slide images only; autoplay, 3 to 12 s | Static | Three slides: "Signature everyday craft", "New arrivals now open | Small-batch releases curated for work and weekend", "Complete daily sets | Pair complementary essentials together at checkout"; link `/collections` | home / home | **Yes** (small-batch, bundles at checkout) |
| `trust_strip` (`:293`) | Trust badges (up to 6, `Title | Detail`), styles cards, minimal, ticker | Static | "Pan-India Dispatch | Tracked courier delivery", "Easy Exchanges | Hassle-free sizing swaps", "Encrypted Checkout | Card, UPI, and COD", "Direct Support | Real help on every order" | content docs / home only | **Yes** (delivery, exchanges, payment methods, support: none are bound to store settings) |
| `product_tabs` (`:318`) | Tabbed products: up to 6 collection tabs, products per tab 1 to 12, quick add toggle | `collections_products` | Title "Shop by category", no collections, 8, quick add on; starts incomplete | home / home | No |
| `editorial_bento` (`:333`) | Lead story (title, caption, image, button) and two link tiles | Static | "Featured edit", "Everyday essentials", "Thoughtfully crafted staples designed for daily use.", tiles "New season" and "Daily staples", links `/collections`, no images | content docs / home only | Mild (marketing line) |
| `routine_steps` (`:354`) | Numbered steps (up to 6, `Step | Description`), optional button | Static | "How it works", "Three simple steps for consistent daily results."; "Select your base", "Layer companions", "Subscribe or restock | Keep favourites arriving automatically or order anytime." | content docs / home only | **Yes** (implies a subscribe-and-restock programme) |
| `comparison_table` (`:379`) | Two-column comparison (up to 10 rows, `Feature | Ours | Alternative`) with labels | Static | "Our standard" vs "Typical alternative": "Transparent sourcing | Listed per batch | Unclear origins", "Direct dispatch | Packed in-house daily | Multi-hop handling", "Flexible exchanges | Guided self-serve portal | Long email threads", "Bundle savings | Automatic at cart | Separate checkout" | content docs / home only | **Yes** (comparative claims about the store and its competitors) |
| `hotspot_showcase` (`:406`) | Shop the look: one lookbook photo with up to 4 pinned products | `products_by_handles` (up to 12 read, 4 pinned) | Title "Shop the look"; pins `28,38`, `62,52`, `44,70`; starts incomplete (photo and products required) | home / home | No |
| `newsletter` (`:429`) | Email signup form (inline, card, banner) | Static; the form posts to `/api/contact` (D10) | "Join the list", "Early access to new releases and seasonal edits.", "Enter your email", "Subscribe", card | content docs / home only | **Yes** (promises early access and a list that does not exist) |
| `press_quotes` (`:443`) | Press quotes (up to 6, `Publication | Quote`), tabs or grid | Static | "Design Journal", "Craft Quarterly", "Studio Digest" with three praise quotes, tabs | content docs / home only | **Yes: fabricated press** (D3) |
| `ugc_gallery` (`:467`) | Community photo grid (4 photos, captions `@handle | note`), lightbox, optional button | Static | "Community gallery", "Styled in everyday spaces."; captions `@studio_member`, `@daily_craft`, `@home_archive`, `@minimal_edit` with notes; no photos | content docs / home only | **Yes** (invented social handles and community) |

Notes on the table:
- Twenty-two kinds can be added to home (all but `product_main`). Only four (rich_text, text, faq, and image_with_text in part) draw on pages. Ten of the 23 kinds (collections, new, product_rail, trust_strip, editorial_bento, routine_steps, comparison_table, newsletter, press_quotes, ugc_gallery) are declared for page, campaign and journal documents and are offered in their add picker, but are not drawn there (D1).
- Product content takes only rich_text, text and faq for new modules (`PRODUCT_MODULE_KINDS`, `document-types.js:242`).
- A required setting left empty is "incomplete" in a draft and an error at publish (`lib/registry/validate.js:74`), so `startsIncomplete` kinds preview as the founder's unfinished note and cannot be published until finished (`components/sections/index.js:135-140`). Kinds without that mark publish as added, which is why their defaults matter.
- Also in the registry (not sections): `SETTING_KINDS` 25 kinds (`lib/registry/settings.js:208-535`), document types 15 (`document-types.js`), `legacy.js` adapters for the old `rich`, `image`, `text`, `faq` page kinds.

---

# Every page and route in this area

**Console pages (`app/(console)/admin/(authed)/`)**
- `studio/page.js` (+ `loading.js`, `error.js`)
- `editor/page.js` (+ `loading.js`, `error.js`)
- `editor/templates/page.js`
- `themes/page.js` (+ `loading.js`)
- `themes/[id]/page.js` (+ `loading.js`)
- `media/page.js` (+ `loading.js`)
- `releases/page.js` (redirect to `/admin/dashboard#publishing`)
- Used by this area but owned elsewhere: `onboarding/page.js` (brand step, starting store, policy starters), `dashboard/page.js` (Publishing card).

**Admin API routes (`app/api/admin/`)**
- `documents/route.js` (PUT, 25 operations)
- `themes/route.js` (GET, POST)
- `themes/[id]/route.js` (GET, GET `?download`, POST apply, POST archive)
- `theme/route.js` (GET, POST apply)
- `media/route.js` (GET, GET `?view=library`, POST, PATCH, DELETE, PUT usage)
- `releases/route.js` (GET, POST)
- `preview-session/route.js` (POST create, showDesign, revoke)
- `first-run/route.js` (GET, POST)
- `policy-start/route.js` (POST)
- `brand-step/route.js` (GET, POST)
- `refs/route.js` (GET)

**Storefront-side routes this area depends on (not traced in depth):** `app/api/preview/route.js` (preview cookie), `app/api/media/[id]/route.js` (file serving), `app/api/jobs/tick` (runs scheduled publishes), `app/api/contact/route.js` (newsletter form target).

---

# Routes with no UI caller, and UI with no working backend

**Routes or operations with no caller in `components/`**
- `GET /api/admin/releases` and `POST /api/admin/releases`: nothing in `app/` or `components/` calls them. Only tests (`test:logout-preview`) and the permission route table do. Every POST action answers 409 anyway (`releases-api.js:50-52`). Safe to delete after the tests.
- `GET /api/admin/theme`: the Themes page applies built-in looks with `POST /api/admin/theme` only; the GET (the kit catalog, `theme/route.js:42`) is called only from `scripts/test-design-doc.js`. The kit catalog is also in `GET /api/admin/themes`.
- `openEntityContent` in the documents API: no browser caller by design (the Editor page calls the service on the server, so a read-only person never triggers a write); still tracked in the route table.
- `/admin/editor/templates` has a page and a backend but nothing links to it (A20).
- `cms_templates` is never written by the product; it feeds only that page.

**UI that sends a request the backend uses in a way the label does not say**
- Newsletter signup posts to `/api/contact` as a contact message from "Newsletter subscriber" (`components/sections/NewsletterClient.js:20`). It shows "You are on the list. Watch your inbox for upcoming releases." There is no subscriber list, consent record or mailing integration behind it.
- Promo bar countdown (`PromoBarClient.js:17-23`): no deadline exists in the settings; the timer starts from N hours on every page load.
- Promo bar "Allow dismiss": the dismissed state is component state only (`:16`), so it returns on the next page view.
- Hero slider offers 5 slides but only three image settings (`image_1` to `image_3`, `sections.js:284-286`).
- The `/admin/media` "Where it's used" works, but the picker in the editor (`MediaPicker.js:28`) uses the unpaged listing (D8).

---

# Biggest gaps (ranked, for an enterprise merchant)

1. **Editing surfaces offer sections the storefront does not draw.** Ten kinds on pages, campaigns and journal posts, banner, image and rail on layouts, and every section on the collection layout are accepted, saved and "published" but never shown (D1, D2). The founder gets no warning except for banners.
2. **No approval workflow, comments or review.** Staff can edit but only an admin can publish; there is no request-review step, no assignee, no comment thread, no notification on publish, no reviewer sign-off (A6, A14).
3. **No shareable preview and no real-device preview.** Preview is one hour and bound to the founder's own browser cookie (A19); an agency, a co-founder without a seat or a stakeholder cannot be sent a link.
4. **Content scale and structure limits.** Unpaginated page, document and media listings (`listDocuments`, the media picker); no folders, tags, bulk actions, usage filters, duplicate page, page templates or blueprints; saved templates are an orphan page (A9, A20, A30, A35).
5. **Placeholder copy and legal text that look like facts.** Defaults for promo bar, trust badges, comparison table, press quotes, UGC gallery and routine steps are invented claims that publish clean; flagship and UI Kit home layouts and the privacy starter carry sample statements (section table, D3, D6).
6. SEO and brand basics: no per-page SEO fields beyond title and description, no social image, noindex or canonical; no favicon or share image in the design document; no localisation or multi-language content (A10, A4).
7. No store-wide restore point or timeline: history is per document and capped (20 checkpoints), product content cannot be undone, no scheduled unpublish (A8, A15, A16).

---

# Possible defects

Each needs a run to confirm; all were found by reading code. Severity is my judgement.

- **D1 (high). Ten section kinds are offered on pages, campaigns and journal posts but never render there.** `allowedKinds(type)` reads each kind's `documentTypes` (`lib/registry/index.js:170`); `CONTENT_DOCS` includes page, campaign and journal (`sections.js:32`), so the add picker lists collections, new, product_rail, trust_strip, editorial_bento, routine_steps, comparison_table, newsletter, press_quotes and ugc_gallery. `pageSectionsFromBody` keeps only text, rich_text, image_with_text and faq (`lib/content/documents-reader.js:348-362`); the rest are filtered out in preview and live. Only `banner` has the `NOT_OFFERED` guard (`sections.js:523`), added after drill finding D2. On pages `image_with_text` also loses its title, text, button and side (`documents-reader.js:351`).
- **D2 (high). Layout documents accept sections that never draw.** The product layout renders only rich_text, text and faq, as accordions (`pdpExtrasFromBody`, `documents-reader.js:403-416`); banner, image_with_text and product_rail on it are dropped. The collection layout's sections are never read by any storefront route (only its `template`, `lib/content/resolve.js:526`), yet it is in the Studio switcher and takes sections.
- **D3 (high). Invented claims publish clean.** Defaults for `promo_bar`, `hero_slider`, `trust_strip`, `routine_steps`, `comparison_table`, `press_quotes`, `ugc_gallery` and `newsletter` (table above) have no `startsIncomplete` mark, so a founder who adds and publishes unedited ships fake press ("Design Journal", "Craft Quarterly"), fake social handles, "Packed in-house daily" and "Pan-India Dispatch". The publish checks do not look for sample copy. The privacy starter promises analytics only with consent, deletion within 30 days and no data sales (`lib/content/templates.js:155-165`), none bound to settings. The review rule only requires "I've read it" (A38).
- **D4 (medium). One audit row per autosave.** `documents-api.js:531` audits every `saveDraft`; the editor saves after each 700 ms pause (`store.js:73`). The audit log fills with `storefront.write document:<id> revision N` rows and buries publishes and other changes. The row holds only op and revision, no diff.
- **D5 (medium). A GET page render writes.** `editor/page.js:125` runs `generateFirstStore` during the server render for anyone who can edit; opening the Editor on a closed store with no home page creates documents, with no audit row (`first-run` audits only the console trigger, `first-run/route.js:58`).
- **D6 (medium). Theme "home layout" options write sample copy into the home draft.** Flagship home templates (`lib/themes/flagships.js:34-40`, e.g. FAQ answers "Each product page lists what is inside and how to use it") and each UI Kit style's hero and "story" (`ui-kit-styles.js:239-250`, e.g. "member favourites", "Engineered from first principles") are applied with "Also use its home layout". `POST /api/admin/theme` with its defaults writes nutrition and skincare hero copy from `kits.js:25-48` (the UI avoids it with `withPresets: false`).
- **D7 (low). Deleting a file does not delete its R2 object.** `deleteMedia` (`lib/media.js:386`) removes the database rows; `deleteFromR2` (`lib/media-storage.js:203`) is never called from it (only a test calls it). Storage is orphaned for stores using R2.
- **D8 (medium). The media picker loads the whole library with no search or paging.** `GET /api/admin/media` without `view=library` returns every original with variants (`lib/media.js:173-190`); `MediaPicker.js:28` calls it each time the dialog opens. Slow and large for big libraries; the Media page itself is paged.
- **D9 (medium). Promo bar countdown is not a real countdown.** `PromoBarClient.js:17` initialises `secondsLeft` to `countdown_hours * 3600` on each mount; there is no end time, and a page reload restarts it. A "6 hours left" timer that never ends is a misleading urgency claim. The dismiss button is also forgotten on navigation (`:16`).
- **D10 (medium). Newsletter form is a contact message.** It posts `{ name: "Newsletter subscriber", message: "Storefront newsletter subscription request" }` to `/api/contact` (`NewsletterClient.js:20-24`), rate-limited to 5 an hour per IP (`app/api/contact/route.js`), with no consent text, list or integration, and answers the shopper "You are on the list."
- **D11 (low). Media delete is a staff action.** `DELETE /api/admin/media` needs only `storefront.write` (`media/route.js:124`), so staff (who cannot publish) can delete unused files; used files are protected by the guard. Probably intended, worth confirming.
- **D12 (low). Hero slider has five slides and three images.** `slides` allows 5 (`sections.js:274`) but only `image_1` to `image_3` exist (`:284-286`), so slides 4 and 5 can never have a picture.
- **D13 (low). Saved templates page is unreachable and for new stores always empty** (A20).
- **D14 (low). `listDocuments` and the Studio open are unbounded.** `listDocuments` selects every document, including one per edited product and collection (`service.js:234-262`); the Studio calls it with all types on open (`Studio.js` `listDocuments(true)`) and the page also reads it on each render. Cost grows with every product a founder edits.
- **D15 (low). Alt text copied at pick time goes stale.** Editing a file's alt in Media does not change sections that already copied it (`fields/controls.js:531`).
- **D16 (low). Scheduled publish depends on the one-minute cron.** `vercel.json` runs `/api/jobs/tick` every minute; a plan that limits crons would delay or drop schedules, and a schedule edited after being set goes `stale` rather than staying pinned.
- **D17 (low). Policy-page counting depends on the slug's words** (`/privacy/` and `/terms|refund|return/`, `policy-pages.js:42-43`). Renaming a legal page's address to something else stops it counting for the opening check.


---

## B. Catalog and selling

Store admin (`/admin`), the catalog and selling surfaces: Catalog, catalog sync, Offers, Bundles, Quizzes, Experiments, Automations. Traced from code at commit `9bcea6a1` (version 1.2.2) by one read-only pass. Paths are relative to the repo root.

**Nothing here was run in this pass.** "Proof" names the suite or drill whose header says it covers the feature; "Verified: suite" or "drill" means that, not that it passed today. Everything else is `code-read`.

Contents: [Facts](#b-facts-that-apply-everywhere) · [Catalog](#catalog) (B1-B6) · [Catalog sync and Shopify link](#catalog-sync-and-shopify-link) (B7-B14) · [Offers](#offers) (B15-B31) · [Offer types table](#table-every-offer-type) · [Bundles](#bundles) (B32-B38) · [Quizzes](#quizzes) (B39-B45) · [Experiments](#experiments) (B46-B53) · [Automations](#automations) (B54-B60) · [Pages and routes](#every-pagejs-and-routejs-in-this-area) · [Routes with no UI](#b-routes-with-no-ui-caller) · [UI with no working backend](#b-ui-with-no-working-backend) · [Enterprise gaps](#b-enterprise-gaps-ranked) · [Possible defects](#b-possible-defects-to-verify)

---

### B-facts that apply everywhere

- **Role ladder** (`lib/platform/authz.js:19-22`): `SUPPORT` holds `offers.read`, `storefront.read` (plus orders, upsells, apps, reviews, subscriptions reads). `STAFF` adds `offers.write`, `storefront.write`. `ADMIN` adds `storefront.publish`, `sync.run`, `settings.read`, `settings.write`. `OWNER` adds only `team.owner`. So **staff can write offers and bundles and quizzes (while Off) but cannot publish, sync, or see Automations**.
- **Which action guards which surface** (all through `requireAdmin(request, action)`; writes also get the same-origin check, `isWriteAction`, `authz.js:40`):

| Surface | Read | Write | Extra |
|---|---|---|---|
| Catalog | `storefront.read` | none (read-only; `POST` is a fixed 409) | |
| Sync | `storefront.read` (poll) | `sync.run` (admin+) | support's poll never advances a run (`app/api/admin/sync/route.js:34`) |
| Offers, bundles | `offers.read` | `offers.write` (staff+) | no publish step: live on save |
| Quizzes | `storefront.read` | `storefront.write` | turning On, or saving/deleting one that is On, needs `storefront.publish` (`app/api/admin/quiz/route.js:77-79`) |
| Experiments | `storefront.read` | `storefront.write` | start/resume needs `storefront.publish` (`app/api/admin/experiments/route.js:51`) |
| Automations | `settings.read` (admin+) | `settings.write` (admin+) | staff and support get a no-access note |
| Shopify connect | none | `settings.write` | `app/api/admin/shopify/*` |

- **Offers, bundles and quizzes do not go through the CMS draft/publish path.** Offers and bundles are live on the next cart read after Save (`lib/offers/store.js:6-9`). Quizzes are gated by role, not by a release. Experiments are gated at Start. This is the one place where "staff cannot publish" (`authz.js:11-15`) is not true of money-affecting content: **staff can start a live 90%-off coupon with no review** (see defects).
- **Every admin write here audits** through `lib/platform/audit.js` (control-plane `audit_log`): offers/bundles `offers.write`; quizzes `storefront.write` or `storefront.publish`; experiments `storefront.write` / `storefront.publish`; automations `settings.write`; sync `sync.run`. Audit is best effort, as on the platform side.
- **No plan limits.** Plans meter only `orders_per_month`, `staff_seats` and `campaigns` (`lib/platform/billing.js:49-52`). Nothing caps products, offers, bundles, quizzes, experiments or automations.
- **Storefront timing:** offers and bundles are read fresh from the store DB on every cart read (no cache), so a save is live on the shopper's next cart call. Quizzes and experiments are also read at request time. Catalog values arrive by Shopify webhook (seconds) or a sync run.
- **Shopify boundary.** The catalog is read from Shopify (Admin or Storefront GraphQL). Nothing in this area writes content to Shopify (`test:shopify-boundary`). Offers reach Shopify only as order discounts in the order push (`lib/shopify-push.js`).
- **Shared console parts** used by every record: `components/admin/offers/ConfirmAction.js` (`sendJson`, confirm dialogs, leave guard), `components/kit/role-gate.js` (disabled-with-reason), `components/kit/data-table.js`.

---

## Catalog

The Catalog is a **read-only browser**. Shopify owns price, stock, Shopify type and vendor. Names, descriptions, photos, display brand/type, badges, modules, pairs and collection pins are edited in the document editor (`/admin/editor?product=` / `?collection=`), which is outside this file. Catalog tables: `products`, `variants`, `product_images`, `collections`, `collection_products`, `product_content_live` (the published overlay).

### B1. Catalog: Products tab (list, search, filters, paging)
- **Feature:** `/admin/catalog`, Products tab (default). `app/(console)/admin/(authed)/catalog/page.js`, `components/admin/catalog/CatalogTabs.js`, `components/admin/catalog/ProductsTable.js`.
- **Who:** page: any signed-in console actor, no page gate (`catalog/page.js:34-35` only redirects when signed out). Data: `storefront.read` (`app/api/admin/catalog/route.js:62`). Pass: owner, admin, staff, support (`authz.js:19`). Support sees the same list.
- **What it does:** Search by name or handle (250 ms debounce). Content filter: All / Edited / Changed in Shopify / No longer in Shopify, each with the store's count. Stock filter: Any / In stock / Sold out. 50 per page with Previous/Next by cursor (`ProductsTable.js:22,244-249`). Columns: image, name (with "Shopify: <name>" when the founder's name differs), type, price range, stock (units when known), content state badge (Live, Changes not published, Scheduled for <time>, Shopify only, No longer in Shopify). Clicking a name opens the product sheet (B2). "Clear search and filters" when nothing matches.
- **Backend:** `GET /api/admin/catalog?view=products&q=&filter=&stock=&cursor=` (`route.js:137-151`) → `browseProducts` (`lib/admin/catalog-browse.js:58`) → `listProductContent` (`lib/admin/product-content-list.js`) and `pageFacts`, plus `scheduleOf` (`lib/documents/schedule.js`). Reads `products`, `product_content_live`, `documents`, publish schedules. Writes nothing, no audit. First page is server-rendered (`catalog/page.js:46`).
- **Frontend effect:** none anywhere. Pure read.
- **States:** empty store: "Your catalog is empty" with "Connect Shopify in onboarding" (`ProductsTable.js:192-203`). No match: "No products match" with a clear button. Loading: skeleton rows. Error: red alert with "Try again" (`:228-235`). Bad filter/stock/cursor value: 400 in plain words. Read-only: the page itself has no writes for any role.
- **Proof:** `test:catalog-browse` (reads per role, two stores); `drill:catalog` (owner, staff, support).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no sort control (always by shown name); no filter by collection, type, vendor, tag or price; no columns picker; no CSV export; no bulk select or bulk action of any kind (tag, publish, schedule); no "never synced" or "last synced per product" column; 50-row pages with no jump-to-page; counts ignore the search box. No product count by status (draft, archived) because the sync keeps only live Shopify products.

### B2. Catalog: Product sheet
- **Feature:** side sheet opened from a product row. `components/admin/catalog/ProductSheet.js`.
- **Who:** `storefront.read`, all four roles. The editor link label differs: "Edit content" for `storefront.write` (staff+), "View content" for support (`ProductSheet.js:23`).
- **What it does:** Shows title, Shopify's title when different, content badge; price and stock; vendor; Shopify type; **variants** (title, SKU or "No SKU", stock, price); **collections** it is in; "Published on your store" (badge text and module titles from the live release). Links: editor, "View on store" (`/products/<handle>`), "View in Shopify" (admin URL). A product that is no longer in Shopify shows a red note and only the editor link. A note says price and stock change in Shopify.
- **Backend:** `GET /api/admin/catalog?view=product&id=<gid>` → `productDetail` (`catalog-browse.js:85-129`). Reads `products`, `variants`, `collection_products`, `collections`, `product_content_live`, `documents`, and the published release through `publishedGetters().resolvedProductOverride` (`lib/cms/view.js`). An id that is not in this store's DB answers 404 "That's no longer in your catalog." Writes nothing.
- **Frontend effect:** none.
- **States:** loading skeleton; 404 / read failure shows the error text; **"unavailable"** state when the published release cannot be read: the badge/modules block is replaced by `UNAVAILABLE_NOTE` and products are still listed (`catalog-browse.js:45,127`).
- **Proof:** `test:catalog-browse`; `drill:catalog`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no inventory per location, no cost, compare-at price, images gallery, tags, SEO, metafields; no sales/orders/revenue for the product; no "used in offers/bundles/quizzes" cross-reference (a founder cannot see which offers target this product); no edit of any field here (by design); variants list is not paged, so a product with 100 variants renders all.

### B3. Catalog: Collections tab
- **Feature:** `/admin/catalog`, Collections tab. `components/admin/catalog/CollectionsTable.js`. Loaded the first time the tab opens.
- **Who:** `storefront.read`, all roles.
- **What it does:** Lists every collection: title, handle, product count, **pinned count**, content state (Live/Draft/Shopify only/Scheduled). Clicking a title opens B4. No search, no filter, no paging.
- **Backend:** `GET /api/admin/catalog?view=collections` → `listCollections` (`catalog-browse.js:150-168`): `collections` + product-count subselect, `documents` (type `collection_content`) for state, `scheduleOf`, and `publishedGetters().resolvedCollectionPins(handle)` per collection, 8 at a time.
- **Frontend effect:** none.
- **States:** empty "No collections yet" ("Make one in Shopify, then sync"); error alert + Try again; "unavailable" banner when pins cannot be read (pinned shows "—").
- **Proof:** `test:catalog-browse`; `drill:catalog`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no search or sort or paging, and one release read **per collection** (an N-collection store makes N pin reads on tab open: slow past a few hundred); no way to create or reorder collections (Shopify owns them); no smart-collection rule view; no per-collection traffic or revenue.

### B4. Catalog: Collection sheet (products in Shopify's order)
- **Feature:** side sheet from a collection row. `components/admin/catalog/CollectionProducts.js`.
- **Who:** `storefront.read`; "Edit collection content" for `storefront.write`, "View collection content" for support.
- **What it does:** Shows the collection's products in Shopify's order (position, then id) with `#`, thumb, title (the shopper-facing title), price range, content badge. "Load more" in 50s. Links: editor, "View on store" (`/collections/<handle>`), "View in Shopify".
- **Backend:** `GET /api/admin/catalog?view=collection&id=<gid>&cursor=` → `collectionProducts` (`catalog-browse.js:172-225`). Cursor carries the last position and id; a malformed cursor is a 400 "bad cursor". Reads `collections`, `collection_products`, `products`, `product_content_live`.
- **Frontend effect:** none. The order shown is **Shopify's**, not the order shoppers see when pins apply.
- **States:** loading; empty "No products in this collection"; error; a failed "Load more" keeps the rows and shows the error under them.
- **Proof:** `test:catalog-browse`; `drill:catalog`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the sheet does not show the **effective** order (pins first, then Shopify's order) so a founder cannot preview what shoppers see; no search inside a collection; no add/remove products (Shopify-owned).

### B5. Collection pins (edit lives in the editor)
- **Feature:** pinned products for a collection. The Catalog only **shows the count** (B3). Pins are a field of the `collection_content` document edited in the editor (`lib/registry/sections.js`, `lib/registry/sources.js`; `COLLECTION_ENTITY_COLUMNS` includes `pinned`, `lib/catalog/effective.js:373`). Storefront read: `resolvedCollectionPins` (`lib/content/resolve.js:331,609`), `livePinsByHandles` (`effective.js:403`).
- **Who:** read count: `storefront.read`. Edit: `storefront.write`, publish: `storefront.publish` (the documents API; see the editor atlas).
- **What it does here:** nothing editable. The Pinned column and the "Edit collection content" link are the whole Catalog-side feature.
- **Backend:** counts from the published release only (`pinCounts`, `catalog-browse.js:134-148`). A pin on a draft is not counted and not shown.
- **Frontend effect:** on publish, pinned products lead the collection page.
- **States:** "—" when the release is unreadable.
- **Proof:** `test:catalog-browse` (counts), `test:effective-read`.
- **Status:** Partial. Verified: suite. (Whole feature spans the editor; this surface is a read-only counter.)
- **Gaps:** no pin management or ordering preview in Catalog; pin counts are published-only so a founder with a draft pin sees 0; no "pinned product is sold out/gone" warning.

### B6. Catalog: header cards ("Product pages", "Bundles are with your offers")
- **Feature:** two cards on `/admin/catalog` (`catalog/page.js:57-79`).
- **Who:** the editor link shows only for `storefront.write` (`:62`); the bundles link shows for all.
- **What it does:** "Open products in the editor" goes to the editor's product list (`PRODUCTS_LIST_HREF`). "Go to bundles" goes to `/admin/bundles`. `/admin/catalog?product=<gid>` and `?collection=<gid>` redirect into the editor (`catalogHref`, `lib/admin/editor-entry.js`).
- **Backend:** none.
- **Frontend effect:** none.
- **States:** none.
- **Proof:** `drill:catalog`; `test:catalog-browse`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** support cannot open the editor list from the card (only from a sheet's "View content").

---

## Catalog sync and Shopify link

Sync is a **queued, resumable, generation-stamped run** (`lib/sync.js`, `lib/platform/sync-jobs.js`, table `sync_runs`). One run at a time per store. A run walks `products` → `collections` → `members` → `prune` → `index`. Prune happens only after every page of the generation arrived, and never removes something a webhook wrote after the run started. Skipped nodes (no id, title or handle, duplicate handle) are counted and named, never fatal (`lib/catalog/sync-vet.js`). Times (`lib/sync.js:52-63`): run lease 90 s, slice 40 s, Shopify read timeout 15 s.

### B7. Sync from Shopify (Catalog header button and progress)
- **Feature:** header of `/admin/catalog`. `components/admin/catalog/SyncHeader.js`.
- **Who:** start/retry: `sync.run`, **admin and owner only** (`authz.js:21`; `app/api/admin/sync/route.js:41`). Staff and support see the button disabled with "Only the store's owner or an admin can sync from Shopify." (`SyncHeader.js:16,80`). Progress read: `storefront.read` (`route.js:31`); only a `sync.run` role's poll moves the run along (`:34`).
- **What it does:** Shows "Last synced <ago>" and the product count. **Sync from Shopify** starts a run, or joins the one under way, or on a failed/stalled run sends `{retry:true}` to resume from where it stopped. While a run is active the header polls `GET /api/admin/sync` every 3 s, shows a status badge, toasts "Your catalog is up to date." and refreshes the page on completion, or the plain failure headline.
- **Backend:** `POST /api/admin/sync` (rate limit 6/min, `route.js:42`) → `startCatalogSync` → `requestCatalogSync` (`lib/sync.js:517`) inserts a `sync_runs` row (keeps the last 50), `kickSync` enqueues one `catalog_sync` job per run (key `catalog_sync:<tenant>:<run>`, `maxAttempts` 5) and runs the first 45 s slice after the response (`after()`). Later slices run from the tick (`/api/jobs/tick`, every minute in `vercel.json`) and from the poll. Audit `sync.run {run, action}` (`route.js:58`). External: Shopify Admin GraphQL (preferred) or Storefront API, reads only. Errors: no credentials → 409; a database failure is named as the store's data, never a 4xx (`infraResponse`); `plainSyncError` words.
- **Frontend effect:** the admin catalog, dashboard card, settings card update as slices commit. **Storefront:** products, prices, stock, collections and search update page by page while the run goes (each page commits in one batch). Typesense is reindexed at the end (non-fatal; SQL search is the fallback).
- **States:** `none`, `running`, `retrying`, `stalled` (no progress for 30 min, `STALL_MS`), `failed`, `complete` (`lib/admin/sync-view.js:21-30`); an "unlinked store" state disables the button with "Storeasy isn't linked to your Shopify store yet. Contact support to link it." (`SyncHeader.js:74-77,88`); 429 reads "a lot of tries"; dead job → run fails and the operator is alerted (`worker.js:309`).
- **Proof:** `test:first-sync` (fake Shopify, 60 s kill simulation), `test:platform-sync`, `test:sync-generations`, `test:import-step`; `drill:catalog` checks the button states only: **"Sync from Shopify enabled (not pressed: the roles store has no Shopify behind it)"** (`scripts/drills/catalog/run.mjs:16-18`).
- **Status:** Working. Verified: suite. (The real Shopify path has never been drilled in a browser.)
- **Gaps:** no incremental or "sync one product" action; no choice of what to sync (products only, collections only, a collection); no sync history screen (only the latest run's view; 50 rows kept in DB); no per-run list of **skipped items** in the Catalog (the sync view names them, but no history); no schedule setting; no cancel-run button; no dry-run or diff ("12 new, 3 removed") before prune; prune silently removes products Shopify no longer sends (they disappear from the storefront). No sync notification to the founder on failure (toast only while the page is open).

### B8. Settings → Products from Shopify
- **Feature:** `/admin/settings/sync` (`app/(console)/admin/(authed)/settings/sync/page.js`, `components/admin/settings/SyncPanel.js`, `components/admin/dashboard/SyncCard.js`).
- **Who:** page needs `settings.read` (admin+); staff and support get `NoAccess` (`page.js:22`). "Run sync" is gated by `sync.run` (same set); "Reconnect Shopify" by `settings.write`.
- **What it does:** shows product and collection counts, then the same sync card as the dashboard (state, last result, skipped list, problem and next steps, Run again, Try again, Reconnect). Polls `/api/admin/sync` every few seconds while live and the tab is visible.
- **Backend:** reads `catalogSyncStatus()` and two counts (`page.js:18-34`); actions use `POST /api/admin/sync` (B7). Reconnect goes to the onboarding connect step (B11).
- **Frontend effect:** as B7.
- **States:** read fail: "We couldn't check the sync just now. Reload the page" (`SyncPanel.js:21-24`); the card carries every B7 state.
- **Proof:** `test:import-step`, `test:settings-ui`; `drill:settings`, `drill:p6` (import stage).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** staff cannot even see the sync status (`settings.read` is admin+), although staff can see stale products in the Catalog; no settings for the sync itself (frequency, what to import, fields mapped).

### B9. Sync card on dashboard and onboarding import step
- **Feature:** `components/admin/dashboard/SyncCard.js` (dashboard card while a first import runs, failed or stalled) and `components/admin/onboarding/ImportStep.js` / `components/admin/SyncProgress.js` (onboarding step "import").
- **Who:** same as B7 (read: `storefront.read`; start: `sync.run`; reconnect: `settings.write`).
- **What it does:** same view, same actions as B7 with founder wording ("Bringing in your products").
- **Backend:** `GET`/`POST /api/admin/sync`. The first sync is also queued automatically by the OAuth callback (`lib/platform/shopify-connect.js:92`, `startedBy: "connect"`).
- **Frontend effect:** as B7.
- **States:** as B7; `SyncCard` clamps 429 into plain words.
- **Proof:** `test:import-step`, `test:first-sync`, `test:dashboard`; `drill:dashboard`, `drill:connect`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** as B7.

### B10. Reindex search only (`POST /api/admin/sync {searchOnly:true}`)
- **Feature:** API only. `app/api/admin/sync/route.js:46-55`.
- **Who:** `sync.run` (admin+).
- **What it does:** re-pushes the local DB to Typesense inline, returns `searchIndexed` and any `searchError`.
- **Backend:** `runCatalogSync({searchOnly:true})` (`lib/sync.js:1167`) → `indexTypesense`. No audit row. Inline, so a large catalog can hit the 60 s function limit.
- **Frontend effect:** storefront search results.
- **States:** 500 with the error text.
- **Proof:** none named; the outbox reindex path is covered by `test:search-effective`.
- **Status:** Stub (API with **no UI caller**).
- **Gaps:** founders have no "rebuild search" button; no search index health or last-indexed view; the write is unaudited.

### B11. Connect Shopify (OAuth start and callback)
- **Feature:** `POST /api/admin/shopify/connect`, `GET /api/admin/shopify/callback`. UI: onboarding step 1 `components/admin/onboarding/ConnectPanel.js` (outside this file's screens, but these routes are in scope).
- **Who:** `settings.write` (admin+) on both (`connect/route.js:25`, `callback/route.js:51`). Staff or support at the callback get a 403 page "Only the owner or an admin can connect Shopify."
- **What it does:** founder enters the shop domain; the server saves it (while not locked), and if the Shopify app is set up returns an `authorizeUrl` and sets a 10-minute httpOnly nonce cookie. After Shopify redirects back, `finishFounderConnect` checks state, nonce and HMAC, exchanges the code, stores the token, registers webhooks, and queues the first sync. Redirects to `/admin/onboarding?step=import&connected=1` or `?step=connect&connect_error=<code>`.
- **Backend:** `lib/onboarding/connect.js` (`startFounderConnect`, `finishFounderConnect`), `lib/platform/shopify-connect.js` (`registerWebhooks` at `:83`, first sync at `:92`). Writes the tenant's control-plane config and encrypted secrets. Scopes live only in `lib/platform/oauth.js`. External: Shopify OAuth and Admin GraphQL (webhook registration).
- **Frontend effect:** catalog starts to fill; webhooks begin.
- **States:** locked (409), other store (409), suspended (409), not set up (200 `appReady:false`), 422 for bad domain; the callback has its own plain HTML refusal page.
- **Proof:** `test:shopify-connect`, `test:operator-onboarding`; `drill:connect`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no disconnect, no switch-store flow in the console, no view of granted scopes or token health, no re-register-webhooks button (CLI `pnpm webhooks:register`).

### B12. Shopify webhooks (inbound catalog freshness)
- **Feature:** `POST /api/shopify/webhooks` (`app/api/shopify/webhooks/route.js`). Not an admin screen; this is what keeps the Catalog fresh.
- **Who:** Shopify, verified by HMAC against each tenant's client secret.
- **What it does:** topics `PRODUCTS_CREATE/UPDATE/DELETE`, `COLLECTIONS_CREATE/UPDATE/DELETE`, `APP_UNINSTALLED`, plus order hints `REFUNDS_CREATE`, `FULFILLMENTS_*`, `ORDERS_CANCELLED` (`lib/platform/shopify-webhooks.js:82-94`). Catalog topics refetch the one product or collection and write it; deletes remove it. `app/uninstalled` flags the tenant and alerts the operator; the store keeps serving the cached catalog.
- **Backend:** receipt persisted to `webhook_inbox` + a `webhook_apply` job per tenant **before** the 2xx; applied after the response; the tick re-leases anything lost. Writes the same tables as sync.
- **Frontend effect:** a product/collection edit in Shopify reaches admin and storefront in seconds.
- **States:** bad signature 401, unknown shop 200 ignored, persist failure 500 (Shopify redelivers).
- **Proof:** `test:platform-sync`, `test:jobs`, `test:sync-generations`.
- **Status:** Working. Verified: suite.
- **Gaps:** **no inventory-level topic** is subscribed (no `INVENTORY_LEVELS_UPDATE`), so stock-only changes depend on `products/update` firing or a manual sync (verify with a live store); no in-console webhook health or last-received time; an uninstalled app shows nowhere in the store admin (operator alert only).

### B13. Scheduled full reconcile (`/api/jobs/sync-catalog`)
- **Feature:** `GET ?limit=N` (all active tenants) and `POST {tenant}` (`app/api/jobs/sync-catalog/route.js`).
- **Who:** `cronAuthorized` (Bearer `CRON_SECRET`). Not a merchant action.
- **What it does:** queues a resumable run per active tenant (`startedBy: "scheduled"`) and spends its remaining 45 s on first slices; the tick finishes them.
- **Backend:** `startCatalogSync`.
- **Frontend effect:** the "final backstop" for dropped webhooks.
- **States:** per-tenant `ok/error` list.
- **Proof:** `test:platform-sync` (queueing); no test of the schedule itself.
- **Status:** Partial. **It is not scheduled.** `vercel.json` has crons only for `/api/jobs/tick`, `/api/jobs/sync-shopify` (the order-push janitor, not catalog) and `/api/jobs/forward-events`. `docs/platform.md:72-74` says "no cron slot". So nothing reconciles a store whose webhooks were missed until the founder presses Sync. Verified: code-read.
- **Gaps:** add the daily cron; show "last full sync" age with a warning in the Catalog header (it shows "Last synced" but only of the last full run).

### B14. Legacy catalog API (`GET` without `view`, `?product=`, and `POST`)
- **Feature:** `app/api/admin/catalog/route.js:61-134` (the old 30-row list and the single-product read) and `:168-173` (`POST`).
- **Who:** `storefront.read` for the reads; `storefront.write` for the `POST`.
- **What it does:** the old list returns 30 products, all collections, the "customized" flag and pin counts. `?product=<gid>` returns one product with its published override. `POST` always answers **409 `StoreUsesDocumentsError`** ("use the documents editor").
- **Backend:** reads `products`, `collections`, published getters.
- **Frontend effect:** none.
- **States:** 404 unknown product; 409 on POST.
- **Proof:** `test:catalog-browse` (the "old answer"), `test:permissions` (route row).
- **Status:** Stub. No UI caller (`components/admin/editor/DocumentEditor.js:93` says the 30-row route "is not used any more"). `test:no-dead-code` does not flag it. Verified: code-read.
- **Gaps:** dead surface that still costs one release read per product and per collection on each call; remove or fence it.

---

## Offers

Stored in the tenant table `offers` (`id`, `type`, `label`, `enabled`, `starts_at`, `ends_at`, `config` JSON, `previous_config` JSON snapshot for undo, timestamps). The cart reads the active rows on **every** cart read (`lib/offers/store.js:81-92`, called from `lib/cart.js:142,219`), runs the pure engine (`lib/offers/engine.js:131`), and the checkout recomputes the same way server-side, so an edit is live on the shopper's next cart call. All money is recomputed on the server. Offers are **not** in the document/publish system.

Stacking, in the engine (`engine.js:119-237`): (1) line offers in `priority` order, each line claimed by **one** line offer only; (2) one coupon on the net subtotal; (3) free gifts, gated on the **pre-discount** subtotal, strictly over the threshold. An **exclusive** coupon (`combinable:false`) switches off phases 1 and 3 and applies to the full subtotal. A shopper can hold **one code** per cart (`carts.coupon_code`, `lib/cart.js:519`).

### B15. Offers list
- **Feature:** `/admin/offers` (`app/(console)/admin/(authed)/offers/page.js`, `components/admin/offers/OffersList.js`).
- **Who:** page and `GET /api/admin/offers`: `offers.read`, all four roles (`page.js:23`, `route.js:16`). `canWrite` = `offers.write` (staff+) adds "New offer" and the row switch; support sees neither (`OffersList.js:92,137`).
- **What it does:** each offer as one plain sentence ("what shoppers get"), kind badge, state badge (Live, Scheduled, Ended, Off), schedule in store time. Tabs: All, Live, Scheduled, Ended, Off, each with a count. Search by name or **code**. 50 per page. A bundle's own offer row says "Part of bundle X", links to the bundle and has no switch. Row switch turns an offer on or off; turning a **live** one off asks first. A warning appears when the typed name mentions rules that have since changed. Clicking a row opens B16.
- **Backend:** server render via `listOffers()` (`store.js:94`) + `offerTargetNames` + `storeCurrency` (`lib/offers/catalog.js`) + `merchantTz()`; refresh via `GET /api/admin/offers` (the only UI caller of that GET). Toggle: `PUT /api/admin/offers/<id> {enabled}` (B22).
- **Frontend effect:** none by viewing.
- **States:** empty "No offers yet" with New offer; "No offers match"; load error with Try again; per-row toggle error text.
- **Proof:** `test:offers-console` (reads for every role, support first), `test:offer-form`; `drill:offers`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no sort or column choice; no filter by type or target; no usage or revenue per offer (no "orders using this code", "discount given"); no duplicate/clone; no archive (delete is hard, B27); no bulk on/off; search is client-side over the full list (the list API returns every offer, un-paged); coupon codes are shown in clear to **support** (see defects); no folders/tags; no created-by or last-changed-by column (audit rows exist in the control plane but are not shown here).

### B16. Offer editor: create and edit (all kinds)
- **Feature:** `/admin/offers/new` and `/admin/offers/<id>` (`offers/[id]/page.js`, `components/admin/offers/OfferEditor.js`, `offerFormModel.js`, `OfferKindPicker.js`, `TargetField.js`, `ScheduleField.js`, `RefCombobox.js`).
- **Who:** read: `offers.read` (all). Save/delete/revert/switch: `offers.write` (staff+). `new` redirects support to the list (`[id]/page.js:25`). Support sees every field disabled, with "Try it" working (`OfferEditor.js:36,106`).
- **What it does:** pick a kind (B17-B20; fixed once saved), set the rules, a name (optional; blank gets an auto name that follows the rules), and a schedule in store time. A live sentence ("what shoppers get") and, on edit, a side-by-side "Live now / After you update" compare. Warnings and a "Still to do" list. Save is "Start offer" (new), "Update live offer" (live) or "Save changes" (off); disabled until there are changes. Leaving with unsaved changes asks first. New offers get an id from the kind, the code or target and a random suffix (`offerFormModel.js:123-145`). Server errors come back in plain words (`plainErrors`).
- **Backend:** `POST /api/admin/offers` (create; `OFFER_EXISTS` 409 on a taken id, `route.js:30`) and `PUT /api/admin/offers/<id>` (`[id]/route.js:46-63`). `upsertOffer` → `prepareOffer` → `validateOffer` + `scheduleWindow` + "collection must exist in this store" (`store.js:136-151`), then one insert-or-update that copies the previous settings into `previous_config` (`store.js:165-184`). Tables: writes `offers`; reads `collections`. Audit `offers.write` with `{type, enabled, starts_at, ends_at}` (never the code or amounts). Log `offer_saved`.
- **Frontend effect:** **on save, immediately:** the next cart read applies the offer (cart drawer lines, discounts, nudges, checkout total, the order snapshot and the Shopify order push discounts). Collection-targeted line offers also show their title on that collection page (`collectionOfferTitles`, `store.js:114`; `app/(storefront)/collections/[handle]/page.js:126,159`). A scheduled offer starts and ends by its window, with no action.
- **States:** loading target options (tags/types/collections) with retry; validation errors list; 409 exists; 422 invalid; database failure is a 5xx; read-only (support). Unknown id: not found page; a BUNDLE offer redirects to its bundle (`[id]/page.js:35`).
- **Proof:** `test:offer-form` (real route files, real simulator), `test:offers-console`, `test:offers-admin`, `test:offer-schedule`; `drill:offers` (staff create, change, go back, turn off, delete; support read-only).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no **draft or review step** (live on save; staff included); no preview of the cart on the storefront (only the simulator, B24); no per-offer usage cap, per-customer limit, first-order-only, customer-group or market restriction, product **exclusions**, stacking rules beyond "works with other offers" on coupons, or priority control (priority is fixed per kind, `offerFormModel.js:23`); no scheduled recurrence; no "created by / last edited by" display; no templates.

### B17. Offer kind: Buy some, get some free (`BXGY`)
- **Feature:** a kind in the offer form (`OfferKindPicker.js`, `TargetField.js`, `OfferEditor.js:236-246`).
- **Who:** `offers.write` to create or change; `offers.read` to view.
- **What it does:** target (one product, a tag, a type or a collection), "Shopper buys N, and gets M free".
- **Backend:** `validateOffer` BXGY branch (`validate.js:27-32`): scope `line`, `buy`/`free` integers ≥ 1, a target of one of six kinds. Engine `applyLineOffer` (`engine.js:72-90`): quantity is **summed across all matching lines**; free units = `floor(total / (buy+free)) × free`; the free units are the **cheapest** qualifying units; the discount is each such unit's full price.
- **Frontend effect:** the cart shows the discount on the line(s); progress nudges can say "add N more" (`lib/offers/progress.js`).
- **States:** warning when a free item is worth a lot (`FREE_ITEM_WARN_AT`: INR 2,000, USD 25 ..., `plain.js:449`).
- **Proof:** `test:offers` (engine property tests), `test:offer-progress`, `test:offer-form`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** free unit is always the cheapest in the target, not a chosen "gift" product; no cap on freebies per order; no "buy X (this product) get Y (another product)" form; no limit to once per customer.

### B18. Offer kind: Buy more, save more (`TIERED_QTY`)
- **Feature:** same form; steps editor with "Add a step" and remove (`OfferEditor.js:247-284`).
- **Who:** as B17.
- **What it does:** target plus steps "Buy N or more, get P% off".
- **Backend:** `validate.js:33-42`: each tier `minQty` integer ≥ 1, `percent` in (0, 90]. Engine (`engine.js:92-106`): quantity summed across matching lines, the **highest tier reached** applies to **all** units of the matching lines (not only the extra ones), rounded per line.
- **Frontend effect:** line discounts with label "<title> · P% off"; nudges show the next tier (`kind: "tier"`).
- **States:** as B17.
- **Proof:** `test:offers`, `test:offer-progress`, `test:offer-form`.
- **Status:** Working. Verified: suite.
- **Gaps:** percent only (no fixed-amount tiers); no step ordering check in the UI beyond the server's sort; no per-variant tiers.

### B19. Offer kind: Free gift over a spend (`FREE_GIFT`)
- **Feature:** same form (`OfferEditor.js:285-313`): "Cart total over", the gift picked with `RefCombobox` (variants), "Gift is worth".
- **Who:** as B17.
- **What it does:** when the **pre-discount** cart subtotal is strictly over the threshold, a gift line (the chosen variant, quantity 1, 100% off) is added.
- **Backend:** `validate.js:43-49`: scope `gift`, threshold > 0, `gift.variantId` a full variant GID, title required. Engine phase 3 (`engine.js:210-225`): `subtotal > threshold`. The gift is a **derived line, never stored in the cart** (`lib/cart.js:354-363` resolves its live title and SKU). Order snapshot stores it as `is_gift` (`lib/orders.js:290-303`); the Shopify push sends it as a 100%-off line (`lib/shopify-push.js:99-105`).
- **Frontend effect:** "free gift" line in the drawer; nudge "spend X more to unlock"; suppressed by an exclusive coupon.
- **States:** none specific.
- **Proof:** `test:offers`, `test:commerce` (gift eligibility), `test:offer-progress`, `test:offer-form`.
- **Status:** Partial. Works; but the gift's **stock is never checked** (`giftRows` selects no availability, `lib/catalog/effective.js:459-474`), nor is a gift variant that was later removed from Shopify (the line keeps its stored title). Verified: code-read.
- **Gaps:** no sold-out guard; threshold counts the pre-discount subtotal (which the form says) so a 50%-off cart still gets the gift; two gift offers add two gifts; no choose-your-gift; no gift quantity.

### B20. Offer kind: Discount code (`COUPON`)
- **Feature:** same form (`OfferEditor.js:314-348`): code, % or fixed amount, minimum order, "Works with other offers".
- **Who:** as B17.
- **What it does:** a shopper types the code in the cart. The code is upper-cased and limited to A-Z/0-9 in the field. A suggested code is filled in (`suggestCode`, `plain.js:270`). A warning appears if another offer already uses the code, but **Save is still allowed** (`OfferEditor.js:97-100`).
- **Backend:** `validate.js:59-71`: scope `order`, code `^[A-Z0-9]{3,20}$`, discount `percent` (> 0, ≤ 90) or `fixed` (> 0), `minSubtotal` ≥ 0, `combinable` boolean. Engine: `findCoupon` (`engine.js:9`) takes the **first** offer with that code; `couponAmount` (`:111`). Status words returned to the shopper: "Not a valid code", "Minimum spend ₹X for this code" (`engine.js:148-155`). Applied to the net subtotal after line offers; exclusive codes apply to the full subtotal and switch off other offers. The cart stores the typed code (`setCoupon`, `lib/cart.js:519`); orders store `coupon_code` when valid (`lib/orders.js:249`).
- **Frontend effect:** the coupon box in the cart drawer and checkout. **The cart never lists codes** (`lib/cart.js:299-302`, the 1.1.1 note). The only time a code is spoken to a shopper is when **they** typed it and are short of its minimum: "Add ₹X more to use CODE" (`lib/offers/progress.js:168`).
- **States:** invalid/min-spend messages; the code box clears nothing on its own.
- **Proof:** `test:offers`, `test:offer-form`, `test:offer-progress`, `test:cod-checkout`; `drill:offers`, `drill:mobile-cart`.
- **Status:** Partial. Works for one-code, percent-or-fixed discounts. Verified: suite.
- **Gaps:** **no usage limits** (total uses, per customer), no expiry other than the schedule window, no first-order-only, no minimum quantity, no product or collection scope, no free-shipping code, no BOGO-by-code, no bulk code generation, no unique single-use codes, no influencer/affiliate attribution, no per-code report; **duplicate codes are allowed server-side** (see defects).

### B21. Offer kind: Bundle offer (`BUNDLE`) in the offers list
- **Feature:** the linked offer row of every bundle, shown in the list and routed to the bundle editor (`OffersList.js:38`; `offers/[id]/page.js:35`).
- **Who:** read: `offers.read`; **no one** can change it from the offers screens (switch hidden; the API answers 409 `NOT_HERE`, `[id]/route.js:17-18,35,70`).
- **What it does:** shows "Part of bundle X" and links there. See B32-B38.
- **Backend:** `lib/bundles.js` keeps the row in sync in one batch (`writeRow`, `bundles.js:170-191`).
- **Frontend effect:** see Bundles.
- **States:** none here.
- **Proof:** `test:offers-console`, `test:commerce-exp`, `test:offer-schedule`.
- **Status:** Working. Verified: suite.
- **Gaps:** `POST /api/admin/offers` does **not** refuse `type: "BUNDLE"`, so a hand-made BUNDLE offer can be created that no screen can then edit or delete (see defects).

### B22. Turn an offer on or off
- **Feature:** the row switch in the list (`OffersList.js:92,137`) and the detail switch (`OfferEditor.js:172-177`); confirm dialog when switching off a live offer.
- **Who:** `offers.write` (staff+), `RoleGate`/`canWrite`.
- **What it does:** flips `enabled`. Turning off asks "Shoppers lose X on their next cart"; turning on is immediate.
- **Backend:** `PUT /api/admin/offers/<id> {enabled}` fast path (`[id]/route.js:38-44`) → `setOfferEnabled` (`store.js:294`). Audit `offers.write {enabled}`. Does not touch `previous_config`.
- **Frontend effect:** on the shopper's next cart read.
- **States:** toggle error under the header.
- **Proof:** `test:offers-console`, `test:offer-form`; `drill:offers`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no confirm when turning **on** an offer that is already in its window and would change prices immediately; **an edit save with no `enabled` in the body turns the offer ON** (`enabled: body.enabled !== false`, `[id]/route.js:51`, `route.js:37`): safe for the UI (always sends it), a footgun for the API.

### B23. Offer schedule (start and end)
- **Feature:** `ScheduleField` in the offer form (`components/admin/offers/ScheduleField.js`) and the same on bundles.
- **Who:** `offers.write`.
- **What it does:** optional start and end typed in **store time** (`merchantTz()`), saved as UTC ISO; start inclusive, end exclusive (`validate.js:84-99`). The list and editor say "starts in…", "ended…".
- **Backend:** `scheduleWindow`; `getActiveOffers` filters `starts_at <= now < ends_at` on every read (`store.js:88-90`), so the start and end take effect to the millisecond with no job. Offers whose window passed show as Ended.
- **Frontend effect:** the offer appears and disappears from carts exactly on the window; no storefront banner.
- **States:** error "start must be before end"; "Enter the start and end as a date and a time".
- **Proof:** `test:offer-schedule`; `drill:offers` schedule stage (`stage-schedule.mjs`).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** one window only (no recurring, no weekday/hour rules); no timezone-per-market; no "extend by a day" quick action; no calendar view of what is scheduled; no email or alert before an offer ends.

### B24. Offer simulator ("Try it")
- **Feature:** `components/admin/offers/SimulatePanel.js` in the editor; `POST /api/admin/offers/simulate`.
- **Who:** `offers.read`, all roles including support (it writes nothing; `simulate/route.js:14`).
- **What it does:** builds example carts from the store's **own products** (the closest cart that gets the offer and the closest that does not, plus steps for tiers), runs the real engine alone and together with the store's other live offers, shows totals, the shipping estimate, and notes ("another offer takes the discount first", "you have N other codes live"). Auto-runs as the form changes.
- **Backend:** `simulateOffer` (`lib/offers/simulate.js:25`): `validateOffer`, `exampleCatalog` (up to 500 variants), `getActiveOffers`, `offerExamples`, `checkExample`, `computeShipping`. No writes.
- **Frontend effect:** none.
- **States:** 422 with errors; "Nothing in your store matches this offer yet" / "no products with a price" (`plain.js:286-287`).
- **Proof:** `test:commerce` (simulator), `test:offer-form`, `test:offers-console`; `drill:offers` (support "Try it answers").
- **Status:** Working. Verified: suite, drill.
- **Gaps:** examples use only the store's products at base-market prices (no market/currency preview); cannot enter a **custom cart** or a customer; no simulation of subscription lines; no "which existing orders would this have changed" backtest.

### B25. Go back to previous offer settings
- **Feature:** "Before your last change" card with **Go back to previous settings** (`OfferEditor.js:196-213,486-510`); `POST /api/admin/offers/<id>/revert`.
- **Who:** `offers.write`.
- **What it does:** swaps the live settings with the snapshot taken at the last change (one level of undo; going back twice returns to where you started). The on/off switch stays as it was. A confirm dialog says whether shoppers will get it now, later, or never (ended/off).
- **Backend:** `revertOffer` (`store.js:224-264`): one guarded UPDATE that fails with 409 `CHANGED` if anyone saved since (`expect` = the snapshot's `replaced_at`); re-validates the snapshot first (422 if unusable). Bundles refused (`NOT_HERE`). Audit `offers.write {reverted:true}`. Also feeds PUB-04 "Recently published" (`listRecentOfferChanges`, `store.js:270`).
- **Frontend effect:** live on the next cart read.
- **States:** 404, 409 `NO_PREVIOUS` / `CHANGED` / `NOT_HERE`, 422.
- **Proof:** `test:offers-console`, `test:offer-form`; `drill:offers` ("goes back to the previous settings").
- **Status:** Working. Verified: suite, drill.
- **Gaps:** one level only; no full version history of an offer (who changed what, when); no restore after delete; a pre-0019 database saves offers with no way back.

### B26. Delete an offer
- **Feature:** Delete button in the editor (`OfferEditor.js:178-182,472-485`).
- **Who:** `offers.write` (staff+), hidden for support.
- **What it does:** confirm "can't be brought back", then removes the offer; shoppers lose it on their next cart.
- **Backend:** `DELETE /api/admin/offers/<id>` (`[id]/route.js:66-75`) → `deleteOffer` = **hard delete** of the row and its `previous_config`. Audit `offers.write {deleted:true}`. BUNDLE rows refused (`NOT_HERE`).
- **Frontend effect:** immediate, on the next cart read; past orders keep their snapshot.
- **States:** confirm dialog; error text.
- **Proof:** `test:offers-console`; `drill:offers` ("deletes it (asks first)").
- **Status:** Working. Verified: suite, drill.
- **Gaps:** hard delete for money-affecting config (the rest of the platform archives, "documents are archived, not deleted", CLAUDE.md); no archive state, no trash; the only record is the control-plane audit row (which holds no copy of the settings).

### B27. Offer target pickers
- **Feature:** "What is it for?" in the form (`TargetField.js`, `RefCombobox.js`); `GET /api/admin/offers/targets`; product/variant search via `GET /api/admin/refs` (`lib/admin/refs.js`).
- **Who:** `offers.read`.
- **What it does:** target = one product (by handle), "Products with a tag", "Products of one type", "Products in a collection", or the whole cart (gift/coupon). Tags, types and collections come as pick-lists with product counts and the dearest price (feeds the free-item warning).
- **Backend:** `offerTargetOptions` (`lib/offers/catalog.js:181-198`) reads every product's tags/type and groups them (top 300 each); collections: one grouped statement. Kinds the engine understands: `handle`, `productId`, `variantId`, `tag`, `productType`, `collection` (`validate.js:6`, `match.js`). The match uses Shopify's **raw** tags/type (`logic_tags`, `logic_type`), never the founder's display type.
- **Frontend effect:** decides which cart lines the offer touches.
- **States:** "Your tags and types couldn't load" with retry.
- **Proof:** `test:offer-form`, `test:offers-console`, `test:offer-schedule` (collection); `drill:offers`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** one target per offer (no "these 3 products", no "all except"); no variant-level pick in the form for BXGY/tiers (the engine supports `variantId`); target list capped at 300 tags; reads **all products** on each open (not paged); no vendor or price-range targets; a collection target is by handle, so renaming a collection in Shopify silently orphans an offer (the save checks existence only at write time).

### B28. AI offer ideas (drafts)
- **Feature:** Copilot task `offer_ideas` (`lib/ai/copilot.js:54,202,409-447`). UI is the Copilot panel (outside this file).
- **Who:** `offers.write`.
- **What it does:** suggests up to 3 offers (COUPON, TIERED_QTY, BXGY); caps discount at `MAX_PERCENT`; refuses claims it cannot back.
- **Backend:** `upsertOffer({ offer, enabled:false })`, so every idea is saved **Off**; audit `offers.write {source:"copilot", enabled:false}`; the offer links to `/admin/offers/<id>`.
- **Frontend effect:** none until the founder turns it on (consistent with "generators write drafts only").
- **States:** "Removed one suggestion: …" lines.
- **Proof:** `test:copilot`.
- **Status:** Working. Verified: suite.
- **Gaps:** AI coupon codes are **not checked for duplicates** against live codes; no schedule suggested.

### B29. Offers at the cart and at checkout (the engine's storefront effect)
- **Feature:** `lib/cart.js` `priceRows` (`:218-300`), `lib/offers/engine.js`, `lib/offers/progress.js`, checkout recompute, `lib/orders.js`, `lib/shopify-push.js`.
- **Who:** shopper (anonymous). Admin has no screen for this; it is what B15-B26 change.
- **What it does:** on every cart read: loads active offers, converts thresholds and amounts into the shopper's market currency (`convertOffer`, `lib/markets.js:98`), evaluates, builds gift lines, computes the shipping estimate and the drawer's nudges. At checkout the same code recomputes the total on the server; the order stores `applied_offers`, `discount_total`, `coupon_code`, and gifts as `is_gift` lines. The Shopify push sends the order with line and order-level discounts.
- **Backend:** no admin routes. Reads `offers`, `variants`, `products`, `collection_products`, `product_content_live`.
- **Frontend effect:** the numbers a shopper sees and pays.
- **States:** a market whose threshold cannot convert is handled by the "base run" (`cart.js:300-335`).
- **Proof:** `test:offers`, `test:commerce`, `test:offer-progress`, `test:markets`, `test:checkout-model`, `test:cod-checkout`, `test:mobile-buy`; `drill:checkout`, `drill:mobile-cart`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no order-level "discount by offer" breakdown in a report; ties between equal-priority offers (BXGY and tiers are both priority 30) are decided by database row order (`getActiveOffers` has no ORDER BY, `store.js:83-87`), with no UI to rank offers.

### B30. Cart nudges ("Add ₹X more...")
- **Feature:** `lib/offers/progress.js` (output in the cart response `progress`), shown in the cart drawer.
- **Who:** shopper. No admin control.
- **What it does:** up to 2 nudges (`MAX_NUDGES`): spend toward a gift or free shipping, the next tier, or the shopper's own coupon short of its minimum. Every nudge is **proved against the engine** before it is shown.
- **Backend:** `offerProgress` called from `priceRows` (`cart.js:~303`).
- **Frontend effect:** drawer messages and progress bar.
- **States:** none shown when no honest nudge exists (e.g. exclusive coupons with line offers).
- **Proof:** `test:offer-progress` (property test over 500 random carts); `drill:mobile-cart`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** founders cannot turn nudges off or edit their words; they follow offer titles.

### B31. Offers exposed to apps (plugin API)
- **Feature:** `lib/plugins/api-reads.js:84-93` (`offers`), granted by the `offers.read` plugin scope (`authz.js` `APP_PERMISSIONS`).
- **Who:** an installed app with that scope.
- **What it does:** live offers only: id, type, label, window, and "terms" (`title`, `target`, `buy`, `free`, `tiers`, `discount`, `threshold`, `minSubtotal`, `gift`, `items`, `price`). **A coupon's code, priority, scope and stacking switch are left out** (`OFFER_TERMS`, `:87`); an order's coupon label is flattened to "Coupon" (`:101-104`).
- **Backend:** `getActiveOffers`, `listOffers`.
- **Frontend effect:** none.
- **States:** paged.
- **Proof:** `test:app-tokens`, `test:apps`; `drill:apps`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** `terms.discount` still tells an app the percent of a hidden code; offers with `minSubtotal` show the minimum.

---

### Table: every offer type

All types live in the `offers` table with `config` JSON; the engine reads `type`, `scope`, `priority`. Validation: `lib/offers/validate.js`. Engine: `lib/offers/engine.js`. Every type is also bound by: id `^[a-z0-9][a-z0-9-]{2,60}$`, title ≥ 3 characters, `priority` ≥ 0.

| Id | Made by | What it does | Where it is applied | Limits |
|---|---|---|---|---|
| `BXGY` | Offer form ("Buy some, get some free") | Buy N of a target, M cheapest units free | Cart lines (phase 1 "line"), checkout, order, Shopify push; nudges | `buy`, `free` integers ≥ 1; target one of 6 kinds; priority 30; one line offer per line; quantity summed over all matching lines; no cap on freebies; `validate.js:27-32`, `engine.js:72` |
| `TIERED_QTY` | Offer form ("Buy more, save more") | Highest reached tier gives P% off **all** matching units | Cart lines (line), checkout, order, push | each tier `minQty` int ≥ 1, `percent` in (0, 90]; priority 30; percent only; `validate.js:33`, `engine.js:92` |
| `FREE_GIFT` | Offer form ("Free gift over a spend") | One free variant when pre-discount subtotal is **strictly over** the threshold | Derived gift line (scope "gift", phase 3); order `is_gift` line; push as 100% off | `threshold` > 0; `gift.variantId` full GID; `gift.title` required; priority 40; quantity 1; no stock check; suppressed by an exclusive coupon; `validate.js:43`, `engine.js:210` |
| `COUPON` | Offer form ("Discount code"); Copilot ideas (saved Off) | Code gives % or fixed off the net subtotal; optional minimum; combinable or exclusive | Order scope (phase 2); shopper types the code; order stores `coupon_code` | code `^[A-Z0-9]{3,20}$`; percent in (0, 90]; fixed > 0 and never more than the base; `minSubtotal` ≥ 0; priority 50; one code per cart; no usage cap; duplicate codes allowed; `validate.js:59`, `engine.js:111` |
| `BUNDLE` | Bundle editor only (`lib/bundles.js`) | These exact variants together for one price; applies once per complete set; the saving is allocated to the component lines | Line scope; priority 5 (before all others); cart, checkout, push | `items` ≥ 2 variants, each `quantity` int ≥ 1; `price` > 0; creation through the offers API is **not** blocked (see defects); `validate.js:50`, `engine.js:42` |
| `SUBSCRIPTION` | **Server only** (`lib/subscriptions/pricing.js subscriptionOffer`) | Subscribed lines get their locked percent off | Line scope; claimed first; never stored | Dropped if a stored row claims it (`cart.js:219`); no admin screen here (subscriptions area) |
| (legacy config) | `lib/offers/config.js` | Seven BeastLife demo offers (BEAST10, FLAT200, SOLO25, a BCAA BXGY, whey tiers, a shaker gift) | Seeded **once** into the legacy store by `scripts/migrate.js:70-80`; seeded into a platform store only if `applyTenantSchema(..., {seedBrandOffers:true})` (`lib/platform/provision.js:187-202`, default off) | Also the engine's default `offers` argument (`engine.js:9,131`); every real caller passes its own list |

---

## Bundles

A bundle is a curated set of **variants** with a fixed total price. Table `bundles` (`id` `bun-…`, `slug`, `title`, `description`, `items` JSON `[{variantId, quantity}]`, `bundle_price`, `enabled`, `starts_at`, `ends_at`). Each bundle keeps one linked `offers` row (`bundle-<id>`, type `BUNDLE`, priority 5), written **in the same batch** (`lib/bundles.js:170-191`), so the cart, checkout, order and Shopify push treat it as an ordinary offer and there is no second money path. A bundle can only be switched on if the compatibility gate passes (`bundleCompat`, `lib/bundles.js:47`; rules in `lib/commerce/bundle-compat.js`: at least 2 products, no duplicates, whole positive quantities, one currency, price above zero, every component exists and is in stock, **and the price saves money**).

### B32. Bundles list
- **Feature:** `/admin/bundles` (`app/(console)/admin/(authed)/bundles/page.js`, `components/admin/bundles/BundlesList.js`).
- **Who:** page and `GET /api/admin/bundles`: `offers.read`, all roles (`page.js:22`, `route.js:44`). `canWrite` = `offers.write`.
- **What it does:** each bundle with its products and quantities, its price struck against the sum of the parts, the saving, whether it can be sold now (sentences from structured reasons, `lib/commerce/bundle-words.js`), the schedule status, "On your home page", and an on/off switch. Turning off asks first when the live home page shows the bundle, or when that could not be checked. Delete is in the editor and asks first (B36).
- **Backend:** `listBundles` (`bundles.js:341-370`) reads `bundles`, runs `bundleCompat` per bundle (2-3 statements each), and reads `document_refs` for the live home (`bundleIdsOnLiveHome`, `:394`). The list API (`GET`) has **no UI caller** (the page renders from the library and refreshes with `router.refresh()`).
- **Frontend effect:** none by viewing.
- **States:** empty list with New bundle; "unknown" home-use state is said in words; a pre-migration tenant returns `[]` (swallowed `catch`, `bundles.js:365`).
- **Proof:** `test:offers-console`, `test:bundle-form`, `test:commerce-exp`, `test:commerce-blocks`; `drill:offers`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no search, no filter, no paging; no sales per bundle; one compat query set per bundle on every page load (N bundles = about 3N statements); no duplicate/clone; no archive.

### B33. Bundle editor: create and edit
- **Feature:** `/admin/bundles/new`, `/admin/bundles/<id>` (`components/admin/bundles/BundleEditor.js`, `BundleCheck.js`, `components/admin/shared/RefPicker.js`).
- **Who:** read: `offers.read`. Save: `offers.write` (staff+). `new` redirects support to the list. Support's page shows the bundle with disabled fields and the check computed on the server (`bundles/[id]/page.js:27-33`).
- **What it does:** name, description (1,000 chars), products **picked** (never typed) with quantities, price, schedule (store time), "Turn on after saving". Shoppers' link `/bundles/<slug>` shown read-only; the slug is generated from the name, with `-2`, `-3` on a clash (`slugBase`, `bundles.js:250`). Save on a **live** bundle that would stop being sellable is refused (422 `BUNDLE_INCOMPATIBLE`, "nothing was saved"); it is never turned off quietly.
- **Backend:** `POST /api/admin/bundles` with `{create}` (new; `createBundle`, `bundles.js:273`) or `{bundle}` (edit; `upsertBundle`, `:208`). Component ids must be variant GIDs, else 422 "Pick the product again." (`route.js:39-41`). Writes `bundles` + `offers` in one `libsql.batch` (a slug race becomes `SLUG_TAKEN` 409). Items with the same variant are merged. Audit `offers.write` on `bundle:<slug>` with `{enabled, components, starts_at, ends_at}`.
- **Frontend effect:** **on save, if the bundle is on and in its window:** `/bundles/<slug>` shows it, bundle blocks on pages show it, and the cart prices it whenever the exact set is present. **A bundle goes live straight from the editor with no CMS publish**, but a CMS page that uses it is live only when that page is published.
- **States:** debounced live check (B34); 409 link taken; 422 with reasons; windows start-after-end; leave guard; "This store can't schedule bundles yet" on a database one migration behind.
- **Proof:** `test:bundle-form`, `test:commerce-exp`, `test:offer-schedule`, `test:offers-console`; `drill:offers` (price that saves nothing: off, with words).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** variant-level components only (no "any variant of this product", no quantity ranges, no mix-and-match "pick any 3"); no bundle image or per-bundle SEO; no per-market price; **bundle price is one fixed number** (no percent-off-bundle); no stock limit per bundle; no bundle report; no one-click "build from a product page".

### B34. Bundle live check (the compatibility gate)
- **Feature:** the check card in the editor and per-row reasons (`BundleCheck.js`); `POST /api/admin/bundles {check}`.
- **Who:** `offers.write` (the POST); support gets the pre-computed result from the page.
- **What it does:** shows the parts' sum, the saving, and for each problem a plain sentence on the row ("sold out", "no longer in the catalog", "price saves nothing").
- **Backend:** `bundleCompat` (reads `variants`, then `products` through `effective.byIds`). No writes, no audit.
- **Frontend effect:** none.
- **States:** checking, check failed message, ready.
- **Proof:** `test:bundle-form`, `test:commerce-exp`.
- **Status:** Working. Verified: suite.
- **Gaps:** the check is a point-in-time read: a component that sells out after the bundle is on does **not** switch the bundle off (the storefront page says "can't be bought"; the cart prices the set only if it is in the cart); no alert to the founder when a live bundle becomes unsellable.

### B35. Turn a bundle on or off
- **Feature:** switch in the list; "Turn on after saving" in the editor.
- **Who:** `offers.write`.
- **What it does:** on runs the full gate and the offer-engine validation and refuses with reasons; off keeps the bundle row but disables its offer in the same batch.
- **Backend:** `POST {enable:{id, enabled}}` → `setBundleEnabled` (`bundles.js:318-332`). Audit `offers.write {enabled}`.
- **Frontend effect:** immediate, on the next page or cart read.
- **States:** 422 with problems; the list shows "can't be turned on: <words>".
- **Proof:** `test:offers-console`, `test:commerce-exp`; `drill:offers`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** turning off a bundle that a CMS block uses leaves the block empty or "unavailable" (said in the confirm text only).

### B36. Delete a bundle
- **Feature:** Delete in the editor (asks, and says when the home page shows it).
- **Who:** `offers.write`.
- **What it does:** removes the bundle and its linked offer in one batch.
- **Backend:** `POST {remove:{id}}` → `deleteBundle` (`bundles.js:334`): **hard delete** of both rows. Audit `offers.write {removed:true}`.
- **Frontend effect:** `/bundles/<slug>` stops resolving; blocks that referenced it render the "deleted" state (`test:commerce-blocks`).
- **States:** confirm dialog; error text.
- **Proof:** `test:commerce-blocks` (deleted state), `test:offers-console`.
- **Status:** Working. Verified: suite.
- **Gaps:** hard delete (no archive); no check that a **published** page still references it, unlike quizzes (B42); the 301 for the dead link is absent.

### B37. Bundle schedule
- **Feature:** `ScheduleField` in the bundle editor, status badge in list and editor.
- **Who:** `offers.write`.
- **What it does:** optional start/end; the same instants are mirrored onto the offer row, so the cart and the bundle page never disagree (`bundles.js:98-103,115`).
- **Backend:** `windowFor` + `bundleScheduleReady` (migration 0038).
- **Frontend effect:** `getBundle` returns nothing outside the window (`bundles.js:413-416`); the shopper does not see it, then does.
- **States:** "scheduled" bundle state; start must be before end.
- **Proof:** `test:offer-schedule`; `drill:offers` stage-schedule (anonymous shopper does not see it, then does).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** as B23.

### B38. Inline "Create a bundle" inside the document editor
- **Feature:** `components/admin/editor/fields/BundleControl.js` opens `BundleForm` (`components/admin/bundles/BundleForm.js`) in a dialog. Outside the Bundles screens, but it writes bundles.
- **Who:** `offers.write` (the same POST). A user who can edit pages but not offers cannot save it.
- **What it does:** name, products, price; "Create bundle" with `{create:{…, enable:true, mustPass:true}}` (`BundleForm.js:204`), so the bundle is created **on and live at once** (the dialog says so).
- **Backend:** as B33.
- **Frontend effect:** the bundle is purchasable immediately even though the page that links it is still a draft.
- **States:** passes or refused with reasons.
- **Proof:** `test:bundle-form`, `test:commerce-blocks`.
- **Status:** Working. Verified: suite.
- **Gaps:** an editing action creates live commerce, outside the draft/publish model.

---

## Quizzes

Product-finder quizzes. Deterministic: options carry catalog tags; the score is a tally of tags (`lib/quiz-rules.js:45-55`); the result is the available products with the most matching tags (`lib/quiz.js:92`). No AI at run time. Table `quizzes` (`slug`, `title`, `intro`, `questions` JSON, `enabled`). Limits: 10 questions, 6 answers each, 5 tags each, prompt 300 chars, label 120 (`quiz-rules.js:10-42`). Storefront page `/quiz/<slug>` and `POST /api/quiz/<slug>`.

### B39. Quizzes list
- **Feature:** `/admin/quizzes` (`app/(console)/admin/(authed)/quizzes/page.js`, `components/admin/quizzes/QuizList.js`).
- **Who:** every signed-in role (no page gate; the list reads are `storefront.read`). "New quiz" is `RoleGate` on `storefront.write`.
- **What it does:** title (row link), address `/quiz/<slug>`, On/Off, question count, updated, and how many pages link to it. Search by title or address.
- **Backend:** `listQuizzes` + `quizUsage` (`lib/admin/quiz-usage.js`: `document_refs` of published versions plus a text scan of unarchived drafts for `/quiz/<slug>`). The GET API has no UI caller.
- **Frontend effect:** none.
- **States:** empty (with New quiz), no match; read failure returns `[]` for a pre-migration store.
- **Proof:** `test:quizzes-ui`; `drill:quizzes`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no completion or conversion numbers; no sort; no filter by On/Off; no duplicate; no archive.

### B40. Quiz editor: create and edit
- **Feature:** `/admin/quizzes/new`, `/admin/quizzes/<slug>` (`QuizEditor.js`, `QuestionList.js`, `TagPicker.js`, `quiz-words.js`).
- **Who:** read: all roles. Save: `storefront.write` (staff+) **while the quiz is Off**; changing a quiz that is On needs `storefront.publish` (admin+) (`app/api/admin/quiz/route.js:77-85`). Support: every field disabled.
- **What it does:** title, intro, address (generated from the title, locked after the first save), up to 10 questions with 2 to 6 answers, each answer with up to 5 catalog tags picked from the store's own tags with product counts (a tag no product carries shows a warning). Inline messages per field after the first Save press; the server's 422 uses the same `problems`. Leave guard.
- **Backend:** `POST /api/admin/quiz {quiz, enabled?, create?}` → `validateQuiz` then `upsertQuiz` (`lib/quiz.js:28`), which for a caller without publish writes **only if the stored quiz is still Off** in the same statement (`onlyIfOff`, 409/403 `QUIZ_NOW_ON`). Audit `storefront.write` (or `storefront.publish` when the quiz was or becomes On). `create:true` refuses an address already taken (409).
- **Frontend effect:** only when On: `/quiz/<slug>` and any page link show it. Saved Off quizzes are invisible to shoppers (`getQuiz` returns null when disabled, `quiz.js:48`).
- **States:** 422 problems; 403 `QUIZ_NEEDS_PUBLISH`; 409 taken.
- **Proof:** `test:quizzes-ui` (support first; staff cannot turn On), `test:commerce-exp`; `drill:quizzes`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** tag-weight scoring only (no per-answer weights, no branching or skip logic, no free text, no images on answers); no "result page copy" or per-result product pick (results are always "top tags → products"); no translations; no analytics (starts, completions, answer mix, resulting products, email captures).

### B41. Turn a quiz On or Off
- **Feature:** On/Off controls in the editor; new quizzes can be saved and turned On in one step ("Turn on" checkbox).
- **Who:** `storefront.publish` (admin, owner). Staff see it disabled with the reason; the API answers 403 `QUIZ_NEEDS_PUBLISH` (`route.js:80-81`).
- **What it does:** sets `enabled` through the same POST.
- **Backend:** `upsertQuiz`; audit `storefront.publish`.
- **Frontend effect:** `/quiz/<slug>` goes live or goes 404, and `/api/quiz/<slug>` answers or 404s, on the next request.
- **States:** as B40.
- **Proof:** `test:quizzes-ui`; `drill:quizzes` ("the API refuses {enabled:true} with 403" for staff).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no schedule for a quiz (no start or end date), unlike offers and bundles.

### B42. Delete a quiz
- **Feature:** `DeleteQuizDialog.js`.
- **Who:** `storefront.write` for an Off quiz; `storefront.publish` for an On one.
- **What it does:** asks first. **Refused (409 `QUIZ_IN_USE`) when any live page or unarchived draft links to it**, listing the pages and offering "turn it off instead".
- **Backend:** `POST {remove:{slug}}`: `quizPages` read, then **one guarded DELETE** that re-checks state, live refs and drafts inside the statement (`guardedDeleteQuiz`, `lib/admin/quiz-usage.js:68`). Hard delete. Audit.
- **Frontend effect:** the quiz stops existing; pages that linked to it cannot exist by this rule.
- **States:** 409 `QUIZ_IN_USE`, 409 `QUIZ_CHANGED`, 403.
- **Proof:** `test:quizzes-ui`; `drill:quizzes` (home draft links to it: Delete says it cannot be deleted).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** hard delete with no archive; the draft check is a text match for `/quiz/<slug>` (over-matches by design).

### B43. Quiz "Try it"
- **Feature:** `QuizTry.js` in the editor; `GET /api/admin/quiz?view=try&tags=a,b`.
- **Who:** `storefront.read`, all roles (it writes nothing).
- **What it does:** answer the quiz as it is on screen (saved or not, On or Off). Scoring runs in the browser with the same `scoreQuiz`; the picks come from `recommendProducts`.
- **Backend:** `recommendProducts` → `cardRows({availableOnly:true, logic:true})`: reads **every** available product and scores in JS (`quiz.js:92-104`).
- **Frontend effect:** none.
- **States:** loading; error; "no matches".
- **Proof:** `test:quizzes-ui`; `drill:quizzes`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** reads the whole catalog per call (fine to a few thousand products, not beyond); on the public API this is also per request.

### B44. Quiz tag list and "where it is used"
- **Feature:** `TagPicker.js` (tags with product and in-stock counts) and the "used on" panel; `GET /api/admin/quiz?view=tags` and `?view=usage&slug=`.
- **Who:** `storefront.read`.
- **What it does:** lists Shopify's raw tags lowercased with counts; lists pages (live and draft) that link to a quiz.
- **Backend:** `quizTags` (reads `cardRows`), `quizPages`. The editor page calls the libraries directly, so these two GET views have **no UI caller**.
- **Frontend effect:** none.
- **States:** a store without the documents tables returns an empty usage map.
- **Proof:** `test:quizzes-ui`.
- **Status:** Working (library) / Stub (the two GET views). Verified: suite.
- **Gaps:** quizzes score on **raw Shopify tags**, so a founder who renames tags in Shopify silently breaks recommendations; no warning on a sync that removes a tag a quiz uses.

### B45. Public quiz result and optional email (storefront)
- **Feature:** `POST /api/quiz/<slug>` (`app/api/quiz/[slug]/route.js`), the `/quiz/<slug>` page.
- **Who:** shopper (anonymous); same-origin only; 10 per minute per IP.
- **What it does:** scores answers, returns top tags and up to 4 products. If the shopper ticks consent and gives an email, sends **one** email with the picks (24-hour per-address dedupe; honeypot field `website`). A store that has never published takes no quiz answers.
- **Backend:** `getQuiz`, `scoreQuiz`, `recommendProducts`; `notify` (`type: "quiz_result"`) via the job queue. Reads/writes `notifications`.
- **Frontend effect:** the picks list and an email to the shopper. **The founder receives nothing and the console shows nothing**: the route's comment says the email is "stored as a contact message so the merchant console sees it", but only a `notifications` row to the shopper is written; no screen lists quiz emails.
- **States:** 403 closed store, 404 unknown or Off quiz, 429.
- **Proof:** `test:commerce-exp` (scoring, recommendations).
- **Status:** Partial. Verified: code-read (suite for scoring).
- **Gaps:** no lead capture to a list or CRM; no founder-visible results; a shopper-supplied email address can be mailed from the store's sender (see defects).

---

## Experiments

A/B tests of the **home page hero only** (`TARGET_KINDS = ["hero"]`, `lib/experiments.js:36`). Tables: `experiments` (plan, status `draft|running|paused|completed`, salt, `adopted_variant`), `experiment_exposures` (one row per unit and experiment), `experiment_conversions` (one row per experiment and order). The honesty rules are in code: the plan **freezes at start**; assignment is a pure hash of `salt|slug|unit` (FNV-1a, 0-9,999 buckets over the weights); **no winner talk while running**, below `min_sample`, or under a sample-ratio mismatch (chi-square, alpha 0.001); the one metric is orders per visitor; one running or paused test per target.

### B46. Experiments list
- **Feature:** `/admin/experiments` (`experiments/page.js`, `components/admin/experiments/ExperimentsList.js`).
- **Who:** every signed-in role (the page reads the library; the API read is `storefront.read`). "New experiment" for `storefront.write` (staff+).
- **What it does:** tabs All, Running, Drafts, Paused, Completed with counts; each row: name, status, what it changes ("Home page hero"), split ("control 50% / b 50%"), started. Row opens B47's detail page.
- **Backend:** `listExperiments` (`experiments.js:223`) reads `experiments`. `GET /api/admin/experiments` has **no UI caller**.
- **Frontend effect:** none.
- **States:** read failure ("Couldn't read your experiments just now", Try again); empty; read-only line for support.
- **Proof:** `test:growth-ui`; `drill:growth`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no search or sort; no experiment history of who started or ended it; no delete or archive (drafts live forever); no clone, although the server error text for a completed test says "clone it instead" (`experiments.js:185`) and no clone action exists.

### B47. Create or edit a draft experiment
- **Feature:** `ExperimentForm.js` in a sheet (from the list, and "Edit the plan" on a draft's page).
- **Who:** `storefront.write` (staff+). The sheet is only mounted for writers.
- **What it does:** name, short name (slug), hypothesis, target (hero), 2 to 6 variants with weights that add to 100 (first must be `control`, which carries no change), per-variant hero title, highlight, subtitle and optional primary/secondary buttons (relative links only), minimum sample per variant (default 200, minimum 50). Problems listed in plain words.
- **Backend:** `POST /api/admin/experiments {experiment}` → `validateExperiment` / `upsertExperiment` (`experiments.js:118,147`); refuses a plan that is not a draft. Variant payloads are allow-listed per target (`cleanVariantPayload`). Audit `storefront.write` on `experiment:<slug>`.
- **Frontend effect:** none until started.
- **States:** 422 with the plan's own problems.
- **Proof:** `test:growth` (freeze, validation), `test:growth-ui`; `drill:growth` (creates in the sheet).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** hero text only (no image, layout, price, offer, product-page or checkout tests); one metric (orders per visitor), no revenue-per-visitor, add-to-cart or secondary guard metrics; no traffic-percentage (all visitors are in the test, only the split varies); no audience targeting; no hypothesis template.

### B48. Start or resume an experiment
- **Feature:** Start (draft) and Resume (paused) on the detail page (`AnalysisPanel.js:176-206`), with a confirm dialog.
- **Who:** `storefront.publish`, **admin and owner only**. Staff see the button disabled with "Starting shows shoppers a variant, so it needs an owner or admin" and the API answers 403 (`route.js:51`).
- **What it does:** moves the plan to Running, creates a random salt on first start, freezes the plan. Refuses: no hypothesis written; another test running or paused on the same target.
- **Backend:** `POST {start:{slug}}` → `startExperiment` (`experiments.js:181-205`). Audit `storefront.publish {status:"running"}` only when the status changed.
- **Frontend effect:** **at once on the home page**: each visitor (identified by the `_unit` cookie) gets a stable variant of the live hero; their first view is recorded as an exposure.
- **States:** confirm; 403; 422 with the reason.
- **Proof:** `test:growth` (assignment, freeze), `test:growth-ui` (staff 403, admin 200, audited as publish); `drill:growth` (admin starts it; staff disabled).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no scheduled start; no start-time preview of what each variant looks like on the live page (the preview shows the live hero and names the test); no guard for a running test when the home page is republished (the variant overlays the new hero's fields).

### B49. Pause an experiment
- **Feature:** Pause button on a running test.
- **Who:** `storefront.write` (staff+).
- **What it does:** shoppers see the control again; exposures stop; Resume (B48) needs publish.
- **Backend:** `POST {pause:{slug}}` → `setExperimentStatus(slug, "paused")` (`experiments.js:207`). Audit `storefront.write {status}`.
- **Frontend effect:** immediate (the page reads `status = 'running'` per request).
- **States:** "start it first" for a draft; "completed is final".
- **Proof:** `test:growth-ui`; `drill:growth` (reads only).
- **Status:** Working. Verified: suite.
- **Gaps:** none beyond the staff-pauses / admin-resumes asymmetry (intended: pausing is safe, resuming shows variants).

### B50. Complete an experiment
- **Feature:** Complete (running or paused), confirm dialog.
- **Who:** `storefront.write` (staff+).
- **What it does:** stops the test for good, stamps `ended_at`, and unlocks the results.
- **Backend:** `POST {complete:{slug}}` → `setExperimentStatus(slug, "completed")`. Audit `storefront.write`.
- **Frontend effect:** the control shows for everyone.
- **States:** "completed is final".
- **Proof:** `test:growth`, `test:growth-ui`.
- **Status:** Working. Verified: suite.
- **Gaps:** staff can end an admin's running test, throwing away the "no peeking" rule's intent without publish rights; no auto-complete on reaching the sample size; no "complete and keep winner" one step.

### B51. Experiment results (analysis)
- **Feature:** "Results" card on `/admin/experiments/<slug>` (`AnalysisPanel.js`); `GET /api/admin/experiments?analyze=<slug>`.
- **Who:** `storefront.read` (all roles). The page reads the library directly; the GET has no UI caller.
- **What it does:** per variant: share, visitors, orders; **rate is hidden until the test is completed** ("no peeking"). Reasons results cannot be read are listed in words (still running, too few visitors per variant, a split that looks broken). When allowed: the verdict ("X did better, unlikely to be chance" or "no clear difference").
- **Backend:** `analyzeExperiment` (`experiments.js:234-301`): counts `experiment_exposures` by variant; counts `experiment_conversions` joined to exposures. Verdict from `compareTopTwo`: two-proportion z-test of the two best rates, 95%.
- **Frontend effect:** none.
- **States:** "Couldn't read the results"; blocked reasons.
- **Proof:** `test:growth`, `test:growth-ui`; `drill:growth` (support reads).
- **Status:** Partial. The numbers work, but **"Orders" counts orders, not distinct converting visitors** (`countAll()` over joined order rows), and the rate is orders divided by visitors; a visitor who orders twice is counted twice, which is not what the z-test assumes. Revenue is stored per conversion (`total`) and returned by the API but **not shown**. Verified: code-read (suite for the rest).
- **Gaps:** no confidence interval, effect size, revenue, or time series; the verdict compares only the top two variants (no correction for more than two); no CSV export; no per-day exposure chart; no exclusion of bots.

### B52. Keep a variant (adopt as a draft)
- **Feature:** "Keep" with a variant picker on a completed experiment (`AnalysisPanel.js:69-90,150`).
- **Who:** `storefront.write` (staff+). Publishing the resulting draft needs `storefront.publish` in the editor.
- **What it does:** writes the chosen variant's text **over the current hero as a draft** (merge: buttons, badge and image stay). Keeping `control` records the choice and drafts nothing. Warns in words when the draft cannot be published yet and what to fix.
- **Backend:** `POST {adopt:{slug, variant}}` → `adoptVariant` (`experiments.js:303-338`): refuses unless completed; `writeContentDrafts({hero:{value, merge:true}})` (`lib/content-writes.js`), documents mode saves a `doc_home` draft. Audit `storefront.write {adopted}`.
- **Frontend effect:** none until the founder publishes the home page.
- **States:** 409 for concurrent edits or a stale document; 422 issues.
- **Proof:** `test:growth` (adoption as draft), `test:growth-ui`.
- **Status:** Working. Verified: suite.
- **Gaps:** no one-click publish; adoption can be re-run and overwrite a later hand-edit of the hero draft.

### B53. Serving, exposure and conversion recording (storefront)
- **Feature:** `app/(storefront)/page.js:61-71` (serve a variant), `POST /api/exp` (exposure), `lib/payment-settle.js:49` (conversion).
- **Who:** shopper. The founder (a preview cookie, or any console cookie) is never counted and never gets a variant (`isFounderRequest`, `experiments.js:453`).
- **What it does:** the hero shows the variant the unit hashes into. The page pings `/api/exp {slug}`; the server re-derives the variant, so a client cannot vote itself into one; first exposure wins (`INSERT OR IGNORE`). When an order is **settled (paid)** every running experiment the unit was exposed to gets one conversion row per order (`recordConversions`, `experiments.js:479`).
- **Backend:** reads `experiments`; writes `experiment_exposures`, `experiment_conversions`. Rate limit 60 per minute per IP (`app/api/exp/route.js:15`). Unit cookie `_unit`; ids `[a-z0-9-]{8,64}`.
- **Frontend effect:** the home hero; a preview shows the live hero plus a note naming the test (`components/preview/ExperimentNote.js`).
- **States:** a pre-migration store serves the live hero.
- **Proof:** `test:growth`; `test:preview-experiments` is named in the code comment but **no `scripts/test-preview-experiments.js` exists** (see defects).
- **Status:** Working. Verified: suite (`test:growth`).
- **Gaps:** a visitor who clears cookies is a new unit; no cross-device identity; a COD order converts at **placement** (`COD_PENDING`, `lib/payment-settle.js:48`), so cancelled or undelivered COD orders still count; any client can post exposures for made-up units (60/min/IP) to skew a split.

---

## Automations

Merchant rules: **a trigger, optional conditions, one email action**. Tables `automations`, `automation_runs` (unique `(automation_id, event_key)`), `automation_flags` (`disable_all`). Triggers: `order_placed` (fired when a payment settles, `lib/payment-settle.js:50`) and `return_requested` (`lib/returns.js:65`). Actions: `notify_merchant` (email to the store's support address) and `email_customer`. There are no scripts, no webhooks out, no money paths (`lib/automations.js:1-12`). Guard order in `runOne` (`:178-265`): disable-all, rule paused, **dedupe claim**, conditions, **marketing consent on that order**, quiet hours, daily cap.

### B54. Automations: rules list and on/off
- **Feature:** `/admin/automations` (`automations/page.js`, `components/admin/automations/RulesList.js`).
- **Who:** page and API read: `settings.read` = **admin and owner only** (`page.js:20`, `route.js:21`). Staff and support see "Your role can't view automations" and **no rule, run or setting is read for them**.
- **What it does:** each rule with its trigger, conditions in words ("total at least 500, cash on delivery"), action, quiet hours, cap, an on/off switch, Edit, Dry run, Remove. A banner when everything is switched off.
- **Backend:** `listAutomations`, `automationRuns({limit:30})`, `automationsDisabled` (`lib/automations.js`); `POST {enable:{id, enabled}}` → `setAutomationEnabled`; audit `settings.write`. A new rule is saved Off unless the form says On.
- **Frontend effect:** an enabled rule acts on the next matching order or return.
- **States:** empty list; first read fails: words with Try again (`RulesList.js:73-90`); a pre-migration store reads as "disabled" (`automationsDisabled` returns true on error, so nothing runs).
- **Proof:** `test:growth-ui` (no-access for staff and support, first), `test:growth`; `drill:growth` ("staff: automations is the no-access page").
- **Status:** Working. Verified: suite, drill.
- **Gaps:** two triggers only (no abandoned cart, shipped, delivered, refund, review request, back in stock, birthday); two actions only (no WhatsApp/SMS from here, no tag, no webhook); no delay or sequence; no template library or merge fields beyond the order id; no segment conditions (product, collection, first order, city); staff cannot see or run them even read-only.

### B55. Create or edit a rule
- **Feature:** `RuleSheet.js` ("New rule", "Edit rule").
- **Who:** `settings.write` (admin, owner).
- **What it does:** name, trigger, minimum total, payment method (any, online, COD), action, subject, text (2,000 chars), quiet hours (merchant-local `HH:MM`, may cross midnight), daily cap (1-500, default 25), starts On or Off. `email_customer` is allowed only on `order_placed` (the consent lives on the order).
- **Backend:** `POST {automation, id?, enabled}` → `validateAutomation` / `upsertAutomation` (`automations.js:55,93`); audit `settings.write {trigger, action, enabled}`.
- **Frontend effect:** none until it fires.
- **States:** 422 with the rule's own problems; plain-words error in the sheet.
- **Proof:** `test:growth`, `test:growth-ui`.
- **Status:** Working. Verified: suite.
- **Gaps:** plain-text body only (no HTML, no brand template); **no unsubscribe link** is appended to a marketing email (the consent check is the only guard); no test-send to yourself; no per-rule history beyond the global recent-runs list.

### B56. Dry run
- **Feature:** Dry run button on a rule; `POST {dry_run:{id}}`.
- **Who:** `settings.write`.
- **What it does:** evaluates every guard (conditions, consent, quiet hours, cap) against the **latest real order** (or a synthetic one) and says what it **would** do, sending and recording nothing.
- **Backend:** `runOne(rule, {key:"dry", order}, {dryRun:true})`. Reads `orders`. For a `return_requested` rule it still uses the latest **order**, not a return.
- **Frontend effect:** none.
- **States:** "WOULD send email_customer to …" or the reason it would be skipped.
- **Proof:** `test:growth`, `test:growth-ui`.
- **Status:** Working. Verified: suite.
- **Gaps:** no pick-an-order control; no rendered preview of the email.

### B57. Kill switch (turn all automations off or on)
- **Feature:** a button and confirm on the page header.
- **Who:** `settings.write`.
- **What it does:** sets `automation_flags.disable_all`. While on, every rule records "skipped: disable-all is active".
- **Backend:** `POST {disable_all:{disabled}}` → `setAutomationsDisabled`. Audit `settings.write` on `automations:disable_all`.
- **Frontend effect:** no emails from rules.
- **States:** confirm.
- **Proof:** `test:growth`, `test:growth-ui`.
- **Status:** Working. Verified: suite.
- **Gaps:** none (no scheduled pause).

### B58. Remove a rule
- **Feature:** Remove with confirm ("The rule is deleted and stops running. Its past runs stay in the list.").
- **Who:** `settings.write`.
- **What it does:** deletes the rule.
- **Backend:** `POST {remove:{id}}` → `deleteAutomation` (**hard delete**; runs keep `automation_id` and show "A removed rule"). Audit.
- **Frontend effect:** stops firing.
- **States:** confirm.
- **Proof:** `test:growth-ui`.
- **Status:** Working. Verified: suite.
- **Gaps:** no archive or copy; Retry on a run of a removed rule fails ("its rule no longer exists").

### B59. Recent runs and Retry
- **Feature:** `RunsTable.js`; `POST {retry:{run}}`.
- **Who:** read: `settings.read`; Retry: `settings.write`.
- **What it does:** last 30 runs: Sent, Failed, Skipped, Running, Dry run, the reason, when (UTC). Retry re-runs a **failed** run against the same event key.
- **Backend:** `automationRuns`, `retryRun` (`automations.js:281`): deletes the failed claim, then `runOne` again. Audit `settings.write {retried}`.
- **Frontend effect:** a retried success sends the email.
- **States:** only failed runs retry.
- **Proof:** `test:growth`, `test:growth-ui`.
- **Status:** Partial. A run whose process died after the claim stays `pending` ("Running") forever and **cannot be retried** (retry accepts `failed` only). A notification that fails to queue (no recipient) is still recorded as **"Sent"** (see defects). Verified: code-read.
- **Gaps:** only 30 runs, no paging, filter or per-rule view; times shown in UTC, not store time.

### B60. Triggering and delivery (backend)
- **Feature:** `runAutomationsFor` (`lib/automations.js:267`) called after payment settles and after a return request; delivery through `lib/notifications.js notify` (queued, idempotent key `aut_<rule>_<event>`, consent class `marketing` with reference `order:<id>:consent@checkout`).
- **Who:** system.
- **What it does:** best-effort after the money committed; never blocks an order. Quiet hours **skip**, they do not defer. The cap counts "done" runs in the last 24 h.
- **Backend:** reads `automations`, `orders`; writes `automation_runs`, `notifications`, jobs `send_notification`.
- **Frontend effect:** emails to the shopper or the store.
- **States:** skipped reasons are recorded in words.
- **Proof:** `test:growth`.
- **Status:** Working. Verified: suite.
- **Gaps:** no delivery status shown on the run (opened, bounced); no per-shopper cap across rules.

---

## Every page.js and route.js in this area

**Pages** (`app/(console)/admin/(authed)/…`):

| Path | Route | Gate on the page |
|---|---|---|
| `catalog/page.js` | `/admin/catalog` (also `?product=` / `?collection=` redirect to the editor) | signed in only; data `storefront.read` |
| `offers/page.js` | `/admin/offers` | `offers.read` (`:23`) |
| `offers/[id]/page.js` | `/admin/offers/<id>` and `/new` | `offers.read` (`:23`); `new` needs `offers.write` (`:25`); a BUNDLE row redirects to its bundle |
| `bundles/page.js` | `/admin/bundles` | `offers.read` (`:22`) |
| `bundles/[id]/page.js` | `/admin/bundles/<id>` and `/new` | `offers.read` (`:24`); `new` needs `offers.write` |
| `quizzes/page.js` | `/admin/quizzes` | signed in only; reads are `storefront.read` |
| `quizzes/[slug]/page.js` | `/admin/quizzes/<slug>` and `/new` | `new` needs `storefront.write` (`:23-24`); On/Off and edits of an On quiz need `storefront.publish` |
| `experiments/page.js` | `/admin/experiments` | signed in only; reads are `storefront.read` |
| `experiments/[slug]/page.js` | `/admin/experiments/<slug>` | signed in only; Start/Resume `storefront.publish`, rest `storefront.write` |
| `automations/page.js` | `/admin/automations` | `settings.read` (`:20`) |
| `settings/sync/page.js` | `/admin/settings/sync` | `settings.read` (`:22`) |

Not pages, but they have `loading.js` skeletons: catalog, offers, bundles, quizzes, quizzes/[slug], experiments, experiments/[slug], automations.

**Routes** (`app/api/…`):

| Path | Methods | Action | Notes |
|---|---|---|---|
| `admin/catalog/route.js` | GET, POST | `storefront.read`, `storefront.write` | GET has four `view=` modes (UI) plus two legacy modes (no UI); POST is a fixed 409 |
| `admin/sync/route.js` | GET, POST | `storefront.read`, `sync.run` | POST: start, `{retry}`, `{searchOnly}`; rate limit 6/min |
| `admin/shopify/connect/route.js` | POST | `settings.write` | onboarding |
| `admin/shopify/callback/route.js` | GET | `settings.write` | OAuth return |
| `admin/offers/route.js` | GET, POST | `offers.read`, `offers.write` | |
| `admin/offers/[id]/route.js` | GET, PUT, DELETE | `offers.read`, `offers.write` | BUNDLE rows refused |
| `admin/offers/[id]/revert/route.js` | POST | `offers.write` | |
| `admin/offers/targets/route.js` | GET | `offers.read` | |
| `admin/offers/simulate/route.js` | POST | `offers.read` | no writes |
| `admin/bundles/route.js` | GET, POST | `offers.read`, `offers.write` | POST actions: `check`, `create`, `bundle`, `enable`, `remove` |
| `admin/quiz/route.js` | GET, POST | `storefront.read`, `storefront.write` (+ `storefront.publish` rules) | GET views: list, `?slug`, `usage`, `tags`, `try` |
| `admin/experiments/route.js` | GET, POST | `storefront.read`, `storefront.write` (+ `storefront.publish` for start) | POST: `experiment`, `start`, `pause`, `complete`, `adopt` |
| `admin/automations/route.js` | GET, POST | `settings.read`, `settings.write` | POST: `automation`, `enable`, `remove`, `disable_all`, `dry_run`, `retry` |
| `quiz/[slug]/route.js` | POST | anonymous shopper | same-origin, 10/min |
| `exp/route.js` | POST | anonymous shopper | exposure; 60/min |
| `shopify/webhooks/route.js` | POST | Shopify HMAC | catalog freshness |
| `jobs/sync-catalog/route.js` | GET, POST | cron secret | **not scheduled** |
| `jobs/tick/route.js` | GET | cron secret | runs `catalog_sync` slices (every minute in `vercel.json`) |
| `jobs/sync-shopify/route.js` | GET, POST | cron secret | order-push janitor (not the catalog) |
| `jobs/forward-events/route.js` | GET | cron secret | not catalog |

Shared route used by the offer and bundle pickers: `admin/refs/route.js` (variant and product search, gated inside `lib/admin/refs.js`).

Route-level role coverage is the guard table in `scripts/test-permissions.js` (every route file and method has a row, each role is tried, signed-out is 401, cross-origin writes are 403). `test:support-reads` and `test:quizzes-ui`, `test:offers-console`, `test:growth-ui`, `test:catalog-browse` each add their own support-first checks.

---

## B-routes with no UI caller

| Route | What it does | Caller |
|---|---|---|
| `GET /api/admin/catalog` with no `view` (30-row list) and `?product=<gid>` | the old catalog reads | none; `DocumentEditor.js:93` says it is not used |
| `POST /api/admin/catalog` | always 409 "use the documents editor" | none |
| `POST /api/admin/sync {searchOnly:true}` | reindex Typesense inline | none |
| `GET /api/admin/offers/<id>` | one offer | none (pages read `getOfferRow` directly) |
| `GET /api/admin/bundles` | list with compat and `usedOnHome` | none (page reads the library; only `POST` is called) |
| `GET /api/admin/quiz` list, `?slug=`, `?view=usage`, `?view=tags` | quiz reads | none (pages read libraries; only `?view=try` is called by `QuizTry.js`) |
| `GET /api/admin/experiments` list and `?analyze=<slug>` | experiments and analysis | none (pages read libraries; only `POST` is called) |
| `GET /api/jobs/sync-catalog` | full reconcile | no cron entry and no caller in the repo |

None of these is a security hole (each is gated and in the permission table); they are surface to keep tested or to remove.

## B-UI with no working backend

- **Nothing in this area has a button without a backend.** Every control traced reaches a route.
- Controls that **depend on a missing step**: "Sync from Shopify" is disabled for a store with no linked Shopify (`SyncHeader.js:74`); real-Shopify sync has no browser drill.
- Text that promises something the product does not do: the server error for a completed experiment says "clone it instead" (`lib/experiments.js:185`) and there is no clone action; the quiz route comment says the shopper's email "is stored as a contact message so the merchant console sees it" and the console shows nothing.

---

## B-enterprise gaps, ranked

1. **Offers have no guard rails for money.** Live on save with no draft, review, approval or second pair of eyes; staff (who cannot publish a page) can start a 90%-off site-wide code. No usage caps (total or per customer), no expiry beyond the date window, no first-order-only, no minimum quantity, no product or collection scope on coupons, no exclusions, no free-shipping or single-use/bulk codes.
2. **No reporting for any selling feature.** No per-offer or per-code uses, discount given, revenue or margin; no bundle sales; no quiz starts, completions or captured emails; experiments show visitors and orders only (no revenue, no time series). The order screen shows a coupon code and little else.
3. **No bulk, import or export anywhere.** Catalog has no bulk actions or CSV export; offers and bundles have no import, export, duplicate, or bulk on/off; no archive for any of them (offers, bundles, quizzes, automations are hard-deleted).
4. **Sync is a manual, all-or-nothing button with a hole in the safety net.** No scheduled full reconcile is running (B13); no inventory webhook topic; no run history, skipped-item list or diff before prune; no per-product or per-collection resync; no search-reindex button; failures notify only while the page is open.
5. **Offers cannot be ranked, previewed on the real storefront, or restricted by market, customer group or channel.** Priority is fixed per kind (BXGY and tiers tie); only one level of undo; the simulator uses the store's own products at base prices and cannot take a custom cart.
6. **Experiments are hero-text only.** One target (home hero), one metric, no revenue metric, no traffic allocation, no audience, no clone, no delete.
7. **Quizzes are single-path tag tallies.** No branching, no result copy per outcome, no images, no lead capture the founder can see, no scheduling, no analytics.
8. **Automations are two triggers and one email.** No abandoned cart, shipped, delivered, refund or review triggers; no delay or sequence; no merge fields, template or HTML; no unsubscribe link; no WhatsApp or SMS action here; staff and support cannot see them.
9. **Catalog is read-only and narrow.** No sort, no filters beyond content and stock, no tags/vendor/price columns, no images, no "which offers, bundles and quizzes use this product", no sales per product.
10. **No usage limits on the plan** for any of these objects, so no upsell path and no protection against a runaway catalog or offer list.

## B-possible defects to verify

Each is from reading code; none was reproduced.

**Coupon codes (the 1.1.0 / 1.1.1 question).** Coupons were briefly **listed publicly in the cart in 1.1.0**; this was **removed in 1.1.1** (`lib/cart.js:299-302` comment: a code is a secret the founder hands out; offers have no "public" flag). Checked for any other exposure:
- The cart response, progress nudges, and shopper-facing offer titles carry no code. The only spoken code is the one the shopper **typed** ("Add ₹X more to use CODE", `lib/offers/progress.js:168`), and the coupon label in the applied-offers list ("Coupon CODE") is only present when that code is valid.
- Collection pages show line-offer titles only (`collectionOfferTitles`, `store.js:114-120`: `scope === "line"` and collection target). Titles of line offers are founder-typed; a founder who types a code into a line offer's name would publish it.
- The plugin API removes the code and flattens an order's coupon label to "Coupon" (`lib/plugins/api-reads.js:87,101-104`). The AI copilot never receives codes (`lib/ai/insights.js` sends bundle titles only; copilot only writes).
- **Still exposed inside the console:** every role including **support**, and a Storeasy operator under a support grant, reads every code in clear in the offers list, the offer detail and `GET /api/admin/offers` (`offers.read` is in `SUPPORT`, `authz.js:19`; the list also searches by code). Support is meant to be the least-trusted role. Decide whether codes should be masked for support. The order screen also prints the code used (`components/admin/orders/OrderLines.js:50`).
- **Guessing:** the cart answers "Minimum spend ₹X for this code" for a real code that is under its minimum but "Not a valid code" for a wrong one (`engine.js:148-155`), which confirms a guess. The cart route is limited to 60 requests per minute per IP, and that limiter is **per server instance** unless Upstash is configured (`lib/rate-limit.js:54-110`). Codes can be 3 characters. No lockout or slowdown on repeated wrong codes.

**Offers**
1. **A hand-made BUNDLE offer can never be turned off or deleted.** `POST /api/admin/offers` does not refuse `type: "BUNDLE"` (the guards are only in `PUT` and `DELETE`, `[id]/route.js:35,70`), `validateOffer` accepts it, and then every change is refused `NOT_HERE`; the offer page redirects to a bundle that does not exist (`[id]/page.js:35`). It also skips the bundle gate (no saving check, no stock check). Needs `offers.write` and a direct API call; fix by refusing the type in `POST`.
2. **Duplicate coupon codes are accepted by the server.** Only the form warns (`OfferEditor.js:97-100`); `findCoupon` takes the **first row** and `getActiveOffers` has no `ORDER BY` (`store.js:83-87`), so which duplicate applies is undefined. The Copilot's coupon ideas are not de-duplicated either (`lib/ai/copilot.js:426`).
3. **`PUT /api/admin/offers/<id>` without `enabled` turns the offer on; without `startsAt`/`endsAt` it clears the schedule** (`[id]/route.js:51-53`; same pattern in `POST`). The UI always sends both; an API or script caller can switch a paused or scheduled offer live by omission.
4. **Free gift: no stock or catalog check.** `giftRows` selects no availability (`effective.js:459-474`), and a gift variant removed from Shopify keeps its stored title; checkout can promise and push a gift line that cannot ship.
5. **Ties between equal-priority line offers** (BXGY and tiers are both 30) resolve by row order, with no UI to rank (`offerFormModel.js:23`).
6. **Hard deletes** of offers (`store.js:303`), bundles, quizzes and automations, against the project rule that content is archived.
7. **Latent hazard:** `evaluateOffers` and `findCoupon` default to the BeastLife demo offers in `lib/offers/config.js` (`engine.js:9,131`) if a caller omits `offers`. Every current caller passes its own list. Separately, `scripts/migrate.js:70-80` seeds those seven offers **enabled** (BEAST10 10% off, FLAT200, SOLO25 25% off) into whatever database `.env.local` points at; production keeps `TURSO_DB_URL` for the legacy store (prod-deploy notes), so `pnpm migrate` or `db:reset` aimed at it would put those codes live. Platform stores are neutral by default (`provision.js:187`).
8. **Bundle stale-ness:** a live bundle whose component sells out stays "on" (no job re-checks); the founder is not told (B34).
9. **Cost:** `listBundles` runs the compat check per bundle; the bundle editor page calls `listBundles()` to find one bundle (`bundles/[id]/page.js:31`); `GET /api/admin/offers` returns every offer un-paged; `offerTargetOptions` reads every product; `listCollections` does a published read per collection. All fine for a small store, slow past a few hundred.

**Sync and catalog**
10. **No scheduled catalog reconcile** (B13). Missed webhooks leave the catalog stale until someone presses Sync.
11. **No inventory webhook topic** in `WEBHOOK_TOPICS` (`lib/platform/shopify-webhooks.js:82-94`); stock-only changes may not arrive until the next sync (confirm against a live Shopify store).
12. **Prune removes products Shopify stops sending** (`pruneGeneration`, `lib/sync.js:914-946`) with no preview and no founder-visible list; a sync run against the wrong credentials after a source change is stopped ("source changed") but a store pointed at a smaller catalog would delete the rest.
13. `POST /api/admin/sync {searchOnly}` runs inline with no audit row and can reach the 60 s limit.
14. The legacy catalog GET modes still run a published read per product and per collection each call (`route.js:61-134`) though nothing calls them.

**Quizzes**
15. **The public quiz endpoint can send a store-branded email to any address** a visitor types, once per address per day, 10 requests per minute per IP, with only a honeypot (`app/api/quiz/[slug]/route.js:18-61`). No captcha or double opt-in.
16. The quiz comment promises the console sees the lead; it does not (B45).
17. `recommendProducts` scans every available product on each public call (`quiz.js:92-104`).

**Experiments**
18. Conversions are counted per **order**, not per converting visitor (B51); COD orders count at placement, so cancelled COD orders still convert (B53).
19. The code comment at `lib/experiments.js:438` names `test:preview-experiments`; **no such suite exists** (`scripts/`, `package.json`). The cookie-name match it promises is therefore unchecked.
20. Staff can **complete** (end) a test an admin started; the "no peeking" rule does not stop a premature end, and a completed test cannot restart.

**Automations**
21. **A rule with no support email is recorded as "Sent".** `notify()` stores a `failed` notification when the recipient is empty (`lib/notifications.js:37-38`), but `runOne` settles the run as `done` with reason "notify_merchant →  (failed)" (`automations.js:259`), and that run then counts against the daily cap.
22. A run whose process dies after the claim stays `pending` and cannot be retried (`retryRun` takes `failed` only, `:281-285`).
23. `email_customer` is marketing mail with **no unsubscribe link**; the consent reference is the only control.
24. Dry run of a `return_requested` rule evaluates the latest order, not a return (`route.js:62-65`).

**Permissions and policy**
25. **Edit is not publish, except here.** Staff may start live offers, create live bundles (including from inside the page editor, `BundleForm.js:204`) and edit Off quizzes, while page publishing is denied to staff (`authz.js:11-15`). Decide whether `offers.write` should split into write and publish, as quizzes and experiments already do.
26. Pause and Complete of an experiment need only `storefront.write`, while Start/Resume need `storefront.publish`.

**Coverage**
27. No browser drill presses the real "Sync from Shopify" or opens Settings → Products from Shopify with a live run; the real Shopify path is covered only by suites with a fake Shopify.
28. `test:no-dead-code` does not flag the eight no-UI routes above.


---

## C. Orders, money and customers

Store admin (`/admin`): orders, returns, payment recovery, the Shopify push, subscriptions, reviews, dashboard, analytics, insights, shopper notifications and privacy. Traced from code at commit `9bcea6a1` (version 1.2.2) on 2026-12-16, read-only. Paths are relative to the repo root. **Nothing here was run**; every status says how it was checked (`code-read`, `suite`, `drill`). Suites and drills were read, not executed.

### Facts that apply to every record in C

- **Roles** are in `lib/platform/authz.js`: `SUPPORT` at :19 (`orders.read`, `reviews.read`, `subscriptions.read`, `storefront.read`, ...), `STAFF` at :20 (adds `returns.decide`, `reviews.moderate`, `subscriptions.manage`, `storefront.write`), `ADMIN` at :21 (adds `orders.push`, `orders.cancel`, `settings.read`, `settings.write`, `sync.run`), `OWNER` at :22. So: **cancel and push are owner and admin only; staff may decide returns, moderate reviews, pause or cancel subscriptions; support reads only.**
- **The gate** on every admin API is `requireAdmin(request, action)` (`lib/admin-auth.js:153-183`): a cross-origin write is a 403 first; a merchant session is checked against `roleAllows`; the shared bootstrap password is an `owner` actor (:169-171); an operator under a support grant is the `support` role (:172-179, "Support access is read-only" on a write). Pages call `adminActor(...)` and `roleAllows(...)` themselves (for example `orders/page.js:28-30`).
- **Support redaction** is one function pair in `lib/admin/order-view.js`: `redactsPii(role)` is true only for `support` (:14); `redactOrderForRole` nulls `email, phone, name, address_line1/2, city, state, pincode, country, customer_id`, nulls `snapshot`, swaps `sync_error` and event `meta.error` for fixed words (`SUPPORT_PUSH_ERROR`, :25), and sets `pii_redacted` (:40-51). Every role loses `cart_id` and `idempotency_key` (:19, :43). Returns lose `reason` and `note` (:55-58). Reviews lose `email`, `orderId`, `rejectReason` (`lib/reviews/moderate.js:89-92`). Subscriptions lose customer and cancel reason (`lib/subscriptions/console.js:10,23-24`). The order search of support matches order id only (`lib/admin/orders.js:39-48`).
- **Tenant scoping:** every read here runs inside `withTenant` through `tfetch` (pages) or `tenantHandler` (routes). The store comes from the host, never from a body id.
- **Audit** (`lib/platform/audit.js`, control plane) is written for: order cancel (`orders.cancel`), push (`orders.push`), reconcile (`orders.reconcile`), return decisions (`returns.decide`), subscription pause and cancel (`subscriptions.pause|cancel`), review moderation (`reviews.approve|reject|hide|restore|reply`), insights (`storefront.write`). No read is audited. The order timeline (`order_events`, tenant database) is a second, separate trail.
- **Money:** numbers in the store currency; a market order's reports and refunds are in the base currency (`COALESCE(base_total, total)`, `lib/reporting.js:50-60`).
- **No customer list, no customer profile, no CSV of orders, no invoices, no order notes or tags, no order edits, no partial refund action, no fulfilment action** exist anywhere in the admin (see "Enterprise gaps").
- **Money never moves from Storeasy.** There is no Razorpay refund call (`lib/razorpay.js` holds create, fetch order, fetch payments and webhook verify only). A refund is done by hand in Razorpay and/or Shopify (`docs/refunds.md` is current on this point, `docs/orders.md` "Still open" is also current: no abandoned-order cleanup, no COD collection state).

Contents: [Order status machine](#order-status-machine) · [Records C1-C40](#records) · [Shopper notifications](#shopper-notifications) · [Paths](#every-pagejs-and-routejs-in-this-area) · [Routes with no UI](#routes-with-no-ui-caller) · [UI with no working backend](#ui-with-no-working-backend) · [Enterprise gaps](#enterprise-gaps-ranked) · [Possible defects](#possible-defects)

---

## Order status machine

One workflow column `orders.status` (`lib/orders.js:39-61`), one money column `payment_status` (`pending | paid | cod`), and three columns mirrored from Shopify by reconcile (`financial_status`, `fulfillment_status`, `refunded_total`; `lib/order-projection.js:106-116`). Each transition is a compare-and-set that writes an `order_events` row in the same batch (`lib/orders.js:361-413`).

| From | To | Triggered by | Who or what | Notes |
|---|---|---|---|---|
| (new) | `pending_payment` | `POST /api/checkout` `razorpay_create` | Shopper | `lib/orders.js:191`; Razorpay order minted; same key reopens same payable order |
| (new) | `cod_pending` | `POST /api/checkout` `cod` | Shopper | After the COD code check when the store requires it (`lib/checkout/cod-otp.js`); `payment_status` = `cod` |
| `pending_payment` | `paid` | Razorpay `payment.captured` webhook; browser verify; durable `payment_confirm` job | System | `markOrderPaid` (`lib/orders.js:430`), `lib/payment-settle.js:84,133-139`; sets `paid_at`, `payment_status=paid`; a different payment id on a paid order throws |
| `pending_payment` | `cancelled` | Merchant Cancel | owner, admin | `lib/order-cancel.js`; no Razorpay call to close the payable order (late capture is flagged, see C16) |
| `pending_payment` | `cancelled` | Renewal replaced by a new attempt | System | `lib/subscriptions/renewal.js` `supersedeRenewalAttempt`: raw SQL, bypasses `transitionOrder` |
| `paid`, `cod_pending` | `syncing_shopify` | Push begins (`beginShopifySync`, `lib/orders.js:487`) | System: `after()` after checkout or webhook, `shopify_push` job, sweep (daily cron and a 2-order sweep per payment webhook); owner or admin: Push button | `sync_attempts + 1` |
| `syncing_shopify` | `synced` | `completeShopifySync` after Shopify total equals captured total | System | Sets `shopify_order_id`, `synced_at`; `lib/shopify-push.js:284` |
| `syncing_shopify` | `sync_failed` | Push threw, `RECONCILE_MISMATCH`, or stale worker reclaimed after 10 minutes | System | `failShopifySync`; `shopify-push.js:253,304,358-364` |
| `sync_failed` | `syncing_shopify` | Retry | System sweep with backoff `60 s * 2^(n-1)`; owner or admin: Push button | Refused for good once `sync_attempts >= 5` (`shopify-push.js:223`, see D1) |
| `paid`, `sync_failed`, `synced`, `cod_pending` | `cancelled` | Merchant Cancel | owner, admin | A paid order needs a pasted `rfnd_` id (`order-cancel.js:28-35`); an order in Shopify is cancelled there first (restock, no refund, no email) |
| `synced`, `paid`, `cod_pending`, `sync_failed` | `cancelled` | Shopify says cancelled (webhook `orders/cancelled` or Refresh) | System, owner or admin | `order-projection.js:134-139`; no refund check on this path |
| `cancelled` | (none) | | | Terminal. A payment captured later raises the late-payment flag (C16) |
| `syncing_shopify` | `cancelled` | not allowed | | The Cancel button is hidden while an order is pushing (`orders/[id]/page.js:70`) |
| `cod_pending` | `paid` | **not modelled** | | COD cash collection never changes status or `payment_status` (D9) |

Return requests have their own small machine (`lib/returns.js:112-118`): `requested -> approved | rejected`, `approved -> completed | rejected`. Subscription statuses: `active | paused | cancelled`, with cycle states `due | ordered | skipped | skipped_off | missed` (`lib/subscriptions/store.js`, `components/admin/subscriptions/SubscriptionDetail.js:20`). Review states: `pending | approved | rejected | hidden` (`lib/reviews/moderate.js:15-24`).

---

## Records

### Orders

### C1. Orders list
- **Feature:** Orders list, `/admin/orders` (`app/(console)/admin/(authed)/orders/page.js`, `components/admin/orders/OrdersList.js`, `OrderFilters.js`).
- **Who:** `orders.read` (page `orders/page.js:30`, nav `lib/admin/nav.js:25`): owner, admin, staff, support. Support sees the customer column as "Hidden for support" (`OrdersList.js:55-61`) and the name/email are nulled server-side (`orders/page.js:54`).
- **What it does:** shows the newest 50 orders: id, placed time (store timezone), customer, payment (COD or Online), status badge, a "Shopify" column (`In Shopify - <number>`, `Failed: <error>`, `Sending`, `Not sent yet`, `lib/admin/order-view.js:192-198`) and total. A row opens the order. "Load more" pages by an opaque `(created_at, id)` cursor.
- **Backend:** `listOrders` and `orderStatusCounts` (`lib/admin/orders.js:54-85`, table `orders`; limit 50, cap 100); `GET /api/admin/orders` for the next page (`app/api/admin/orders/route.js:11-20`, `orders.read`). Cursor, migration 0029 index.
- **Frontend effect:** none outside this screen. The dashboard "Orders to act on" links into it with `?status=` (C28).
- **States:** empty ("No orders yet"); empty filtered ("No orders match", Clear filters); loading skeleton (`orders/loading.js`); error boundary with Try again (`orders/error.js`); load-more error keeps the rows and offers Try again (`OrdersList.js:98-105`).
- **Proof:** `test:orders-console` (list, cursor, ids, API for every role, components); `drill:orders` (owner list, 375 px no sideways scroll, support masked).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no column choice, no sort, no date filter or date range, no saved views, no bulk select or bulk actions, no CSV export, no tags or notes column, no fulfilment or refund column (financial and fulfilment status exist on the row but are not listed), no customer link, no market/currency filter, no count of total orders when filtered by search beyond the tab counts.

### C2. Orders search
- **Feature:** Search box on `/admin/orders` (`OrderFilters.js:75-89`), GET form to `?q=`.
- **Who:** `orders.read`. Support searches **order id only** (`lib/admin/orders.js:39-48`; hint line `OrderFilters.js:91`); everyone else searches id, email, phone, or the Shopify order number (tail of `shopify_order_id`, `#` stripped).
- **What it does:** contains-match, case-insensitive, up to 100 characters; the tab counts follow the same search.
- **Backend:** `filtered()` in `lib/admin/orders.js:32-51` (`LIKE %term%` on `orders.id/email/phone/shopify_order_id`).
- **Frontend effect:** address keeps `?q=`; list remounts (`orders/page.js:62`).
- **States:** empty result as C1.
- **Proof:** `test:orders-console` section 2 and 3 (support's email, phone and Shopify number match nothing); `drill:orders` (support's email search lists nothing; owner finds by email).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no search by customer name, product, SKU, coupon, AWB, Razorpay payment id or amount; `%` and `_` typed by the user act as wildcards (not escaped); no scoped operators (`status:`, `date:`).

### C3. Order status tabs and payment filter
- **Feature:** Status tabs (All, Pending payment, COD pending, Paid, Pushing, Pushed, Push failed, Cancelled) with live counts, and "Any payment / Cash on delivery / Online", on `/admin/orders` (`OrderFilters.js:51-74`, `lib/admin/order-view.js:151-190`).
- **Who:** `orders.read`; all roles.
- **What it does:** each control is a link that changes `?status=` or `?payment=`; unknown values fall back to "all".
- **Backend:** `orderStatusCounts` is one grouped query under the same payment and search filters (`lib/admin/orders.js:80-85`); the list adds `status` when it is one of `ORDER_STATUS`.
- **Frontend effect:** none outside.
- **States:** a tab with count 0 shows an empty filtered state.
- **Proof:** `test:orders-console` (counts follow filters); `drill:orders`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the tabs are the internal push states ("Pushing", "Pushed", "Push failed"), not merchant states (Unfulfilled, Fulfilled, Refunded, Returned, Needs attention); no fulfilment or refund tabs; no combined filters beyond status plus payment.

### C4. Order detail (read view)
- **Feature:** Order page, `/admin/orders/[id]` (`orders/[id]/page.js`, `OrderHeader.js`, `OrderLines.js`, `OrderTimeline.js`).
- **Who:** `orders.read` (`orders/[id]/page.js:51`): all roles. Support's Customer card reads "Hidden for support" and the page receives no snapshot, no contact, no address (:116-123); a push error shows as "Shopify refused this order. An owner or admin can see why."
- **What it does:** header with id and Copy, status badge, Shopify financial and fulfilment badges, payment method and placed time; items with image, variant, quantity, line total, gift badge and "Shopify title: X, SKU: Y" when the shopper saw another title; totals (subtotal, discounts with coupon code, prepaid discount, shipping or "Free", total, refunded); Customer card (name, email, phone, address); Payment and sync card (placed, paid, Razorpay payment or order id, Shopify order number, push attempts, "View in Shopify" link); Shipments, Refunds, Timeline (C6); COD check line (C17); Shipment card (C7); a red failure box when `sync_failed` with the error and attempt count (:85-93).
- **Backend:** `getOrder` (orders, order_items, order_events; `lib/orders.js:629`), `getOrderProjection` (order_refunds, order_fulfillments; `lib/order-projection.js:174`), `trackingForOrder`, `codCheckChannel`, `merchantTz`; Shopify admin URL built from the shop domain (`lib/admin/shopify-admin-url.js`). `GET /api/admin/orders/[id]` returns the same data (`app/api/admin/orders/[id]/route.js:19-28`).
- **Frontend effect:** none; read only. A cancelled or refunded order shows on the shopper's order page (`app/(storefront)/orders/[orderId]/page.js`: CANCELLED badge, "Fully/Partially refunded - amount").
- **States:** loading skeleton (`[id]/loading.js`); not-found page for an unknown id (`[id]/not-found.js`); error boundary (`orders/error.js`).
- **Proof:** `test:orders-console` (section 4 pages, section 5 components); `test:support-reads`; `test:order-projection`; `drill:orders`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no customer history ("3rd order, LTV"), no order notes, no tags, no internal comments, no order edit (items, address, shipping), no invoice or packing slip, no GST breakdown, no "returns on this order" section (return requests are not shown on the order page, only on the Returns tab), no resend of any shopper message, no link to the shopper's account, no print, no previous/next order, no activity attributed to a staff member (the timeline shows reason text but not who).

### C5. Order totals and discount lines
- **Feature:** the Items card on the order page (`OrderLines.js`).
- **Who:** `orders.read`.
- **What it does:** shows money as stored; a market order shows lines in the charged currency and the refund in the base currency (`refundCurrency`, :71).
- **Backend:** `order_items`, `orders` money columns; Shopify title and SKU from `order_items.catalog_title/sku` (migration 0018) or the snapshot (`order-view.js:71-81`).
- **Frontend effect:** none.
- **States:** none special; empty items cannot occur.
- **Proof:** `test:order-catalog`, `test:orders-console`.
- **Status:** Working. Verified: suite.
- **Gaps:** no tax (GST) line or HSN, no per-line discount allocation (the offer discount is one order-level amount, `shopify-push.js:142-150`), no cost or margin.

### C6. Shipments, refunds and timeline (mirrored from Shopify)
- **Feature:** three cards on the order page: "Shipments (n)", "Refunds", "Timeline" (`OrderTimeline.js`).
- **Who:** `orders.read`; support sees the same cards, with event errors replaced by fixed words.
- **What it does:** Shipments lists each Shopify fulfilment parcel (carrier, tracking number linked to the carrier's page, status, time). Refunds lists each Shopify refund (time, note, amount). Timeline is the `order_events` trail oldest first: `from -> to`, time, and the note, reason or error from `meta`. A "Phone/Email confirmed by code" line shows for COD orders that passed the code check.
- **Backend:** `order_fulfillments` and `order_refunds` are rebuilt only by `reconcileOrderProjection` (C10), which runs on the Refresh button and on four Shopify webhooks: `refunds/create`, `fulfillments/create`, `fulfillments/update`, `orders/cancelled` (`lib/platform/shopify-webhooks.js:50-56`, topics at :82-96). The webhooks must be registered per store (`pnpm webhooks:register`, comment at :90).
- **Frontend effect:** the shopper's order and account pages show the same shipments and refunds (`app/(storefront)/orders/[orderId]/page.js:107-152`). A fulfilment makes the Reviews plugin create invites (C25) and fires a WhatsApp "shipped" message (C35).
- **States:** "No shipments yet", "No refunds recorded", "No events recorded".
- **Proof:** `test:order-projection` (dedup, out-of-order, two parcels, watermark); `test:orders-console`.
- **Status:** Partial. Verified: suite. Works as a mirror; there is no way to create a shipment or a refund from Storeasy, and the mirror depends on webhook registration and on `orders/updated` and `orders/paid` not being subscribed (D9).
- **Gaps:** no fulfilment action (mark shipped, add tracking, split shipment), no refund action, no partial refund, no restock choice, no timeline entry for staff comments, no who-did-it on events.

### C7. Shipment (Shiprocket) card
- **Feature:** "Shipment" card on the order page sidebar (`components/admin/orders/ShipmentCard.js`).
- **Who:** `orders.read`; support sees it (it holds no customer details: scans keep time, hub and activity only).
- **What it does:** AWB, courier, courier's words, expected date, delivered date, return AWB, last checked, latest scan.
- **Backend:** `trackingForOrder` (`lib/shipments.js:39-48`, table `shipment_tracking`, migration 0041), written by the Shiprocket sweep and `POST /api/parcel-updates` (`lib/couriers/tracking.js`); an out-for-delivery or delivered scan emits `order.delivery_updated` (:84-87).
- **Frontend effect:** WhatsApp "delivered" message when that app is on (C35).
- **States:** renders nothing without a parcel (`ShipmentCard.js:22`).
- **Proof:** `test:shiprocket` (courier layer, tracking writes). The card itself has no named test; code-read for the card.
- **Status:** Partial. Verified: code-read. Needs a Shiprocket connection (set up under Apps/Settings, not in this area); nothing shows for stores without it.
- **Gaps:** read-only; no create shipment, no print label, no pickup, no courier choice, no NDR or RTO handling, no COD remittance view.

### C8. Late-payment banner
- **Feature:** red alert on the order page when money was captured for an order already cancelled (`components/admin/orders/LatePaymentBanner.js`, `lib/late-payment.js`).
- **Who:** `orders.read`; all roles see it (event meta is not redacted for support).
- **What it does:** says "A payment arrived for a replaced order; refund it", names the Razorpay payment id and amount, and gives the three refund steps.
- **Backend:** `recordPaymentOnCancelled` (`lib/late-payment.js:15-46`) writes one `order_events` row per order and payment (a single `INSERT ... WHERE NOT EXISTS`), logs, and `notify`s the store's support email, else the owner's email (`notification type payment_on_replaced_order`, :31-41). Called from `markOrderPaid` when the order is `cancelled` (`lib/orders.js`, the `INVALID_TRANSITION` branch).
- **Frontend effect:** merchant email only; the shopper is not told.
- **States:** hidden when there is no flag.
- **Proof:** `test:payment-recovery`, `test:subscriptions` (replaced renewal attempt).
- **Status:** Working. Verified: suite.
- **Gaps:** no row in the dashboard "Orders to act on" (C28), no "mark as refunded" to clear the banner, and no one-click refund.

### C9. Push to Shopify (button)
- **Feature:** "Push to Shopify" on the order page (`components/admin/orders/OrderActions.js:52-59`; `POST /api/admin/orders/[id]` `{action:"push"}`).
- **Who:** `orders.push` (`app/api/admin/orders/[id]/route.js:41`): owner, admin. Staff and support do not see the button (`RoleGate` mode hide; page `can.push`, `orders/[id]/page.js:68`). The button shows only when the order is `paid`, `cod_pending` or `sync_failed` (`canPush`, `lib/shopify-push.js:47`).
- **What it does:** runs one push attempt now and answers in plain words (sent, already in Shopify, a push is already running, "can't be sent from this status", total mismatch, dead after n attempts, failed). The page then refreshes.
- **Backend:** `pushOrderToShopify` (`shopify-push.js:215-319`): builds a Shopify draft order from the immutable snapshot (lines at catalog price, gifts as 100%-off lines, one order-level fixed discount, custom shipping line, `bl_order_id`, Razorpay ids as attributes, tag = order id), completes it with `paymentPending` for COD, checks Shopify's total equals the captured total, flags overselling (alert), then `synced`. Tables: `orders`, `order_events`. Shopify Admin GraphQL. Audit `orders.push` (`route.js:69`). Unknown order: 404 with no audit row (:47). A thrown Shopify error: 502 with fixed words, raw text in the log only (:71-77).
- **Frontend effect:** the order gets `shopify_order_id`, the "In Shopify" badge and "View in Shopify"; the list's Shopify column updates; the dashboard queue count falls (C28).
- **States:** busy "Sending..."; toast for each answer (`lib/admin/order-view.js:116-127`); an order not pushable shows the explanation in the failure box.
- **Proof:** `test:shopify-push` (idempotency, retry, dead letter, mismatch, stale); `test:orders-console` (API roles, plain words); `drill:orders` (admin push on the roles store, which has no Shopify, answers in words).
- **Status:** Partial. Verified: suite, drill. Works until an order has used 5 attempts; after that the button is offered but can never succeed (D1).
- **Gaps:** no "reset attempts" or "force re-push", no way to edit an order's address or items before a retry (the usual cause of a refusal is a bad address or a removed variant), no bulk "push all failed", no per-order view of the Shopify error history beyond the timeline.

### C10. Refresh from Shopify (reconcile)
- **Feature:** "Refresh from Shopify" on the order page (`OrderActions.js:60-67`; `POST ... {action:"reconcile"}`).
- **Who:** `orders.push`: owner, admin; shown only when the order has a `shopify_order_id` (`page.js:69`).
- **What it does:** refetches the Shopify order and rebuilds refunds, fulfilments, financial and fulfilment status and refunded total; if Shopify says the order is cancelled it moves the local order to `cancelled` when the state machine allows.
- **Backend:** `reconcileOrderProjection` (`lib/order-projection.js:49-159`): watermark on `updatedAt`, deletes then re-inserts `order_refunds` and `order_fulfillments` (:102-105), updates `orders`, emits `order.fulfilled` once to apps (:120-127), adopts cancellation (:134-139). Audit `orders.reconcile`. Answers 409 when Shopify no longer has the order.
- **Frontend effect:** the order page, the shopper's order page (refunds, shipments), dashboard refunds, plugin events (reviews invites, WhatsApp shipped).
- **States:** busy "Refreshing..."; "not in Shopify yet" and "Shopify no longer has this order" are explained (`order-view.js:129-136`).
- **Proof:** `test:order-projection`; `test:orders-console`.
- **Status:** Working. Verified: suite. The delete-then-insert is not one transaction (D6).
- **Gaps:** one order at a time; no "refresh all"; no scheduled reconcile as a safety net when a webhook is missed (webhooks are the only automatic path); `orders/paid`, `orders/updated`, `orders/fulfilled`, `orders/edited` are not subscribed.

### C11. Cancel order
- **Feature:** "Cancel order" button and dialog (`OrderActions.js:68-77`, `CancelDialog.js`; `POST ... {action:"cancel", reason?, refundId?}`).
- **Who:** `orders.cancel` (`route.js:41`): owner, admin. Shown only when the status allows a cancel (`canTransition`, `page.js:70`).
- **What it does:** asks for an optional reason (200 characters); if the payment was captured it demands a Razorpay refund id (`rfnd_` plus 8+ letters or digits) pasted in, and keeps the button off until it is valid. The server cancels the order in Shopify first (restock yes, refund no, customer email no, reason as staff note), then moves the local order to `cancelled` with the reason, refund id and refunded amount in the event. An order already cancelled in Shopify is adopted as success.
- **Backend:** `cancelOrder` (`lib/order-cancel.js:15-77`), `transitionOrder`; Shopify `orderCancel` mutation; refusals are 409 `INVALID_TRANSITION` / `REFUND_REQUIRED`, 502 `SHOPIFY_CANCEL_FAILED`, 422 `REFUND_ID_INVALID`. Audit `orders.cancel` even when refused (`route.js:58`).
- **Frontend effect:** status "Cancelled" on list, order page, dashboard (cancelled orders drop out of sales, `lib/reporting.js:28`) and the shopper's order page ("This order was cancelled... refund processed to the original payment method").
- **States:** busy "Cancelling..."; the answer stays in the dialog with what was typed (`CancelDialog.js:48,52`).
- **Proof:** `test:orders-console` (API: refund id format, roles, 404 no audit); `test:order-projection`; `drill:orders` (owner cancels, page reads Cancelled).
- **Status:** Partial. Verified: suite, drill. The cancel works; the refund half is manual and unverified (D7).
- **Gaps:** no automatic refund, no partial cancel, no cancel reason list, no shopper email on cancel (the dialog says so), no restock choice, no cancel of a pushing order, `refunded_total` and `financial_status` are not set by a cancel with a pasted refund id, so a cancelled-and-refunded order shows no refund line unless Shopify has one.

### C12. Refunds (the whole flow)
- **Feature:** there is no refund screen. The refund features are: the Refunds card (C6), the refund id field in the cancel dialog (C11), the dashboard row "refunds from your payment provider aren't showing here yet" (C28), and the runbook in `docs/refunds.md`.
- **Who:** `orders.read` to see, `orders.cancel` to record a refund id; nobody can issue a refund.
- **What it does:** shows refunds that Shopify holds. To refund, the merchant opens Razorpay (and Shopify), then comes back (see `LatePaymentBanner` steps and the dialog text).
- **Backend:** `order_refunds` mirror only. `lib/razorpay.js` has no refund call; the Razorpay webhook ignores every event but `payment.captured` (`app/api/razorpay/webhook/route.js:52`).
- **Frontend effect:** the shopper sees "Fully/Partially refunded" and the amount once Shopify's refund is mirrored.
- **States:** "No refunds recorded".
- **Proof:** `test:order-projection` (mirror); none for issuing.
- **Status:** Stub (mirror only; no issuing path). Verified: code-read.
- **Gaps:** no full refund, no partial refund, no refund reason, no refund to store credit, no COD refund by bank or UPI, no refund of shipping or COD fee choice, no refund approval step, no refund report, no Razorpay refund webhook (`refund.processed`, `refund.failed`), no check of the pasted id against Razorpay.

### C13. Returns list
- **Feature:** Returns tab, `/admin/orders?view=returns` (`components/admin/orders/ReturnsList.js`, `OrderFilters.js:33-44`).
- **Who:** `orders.read` (`orders/page.js:30`, `GET /api/admin/returns` `route.js:19`): all roles. Support sees status, order link and amount, with "Reason hidden for support" (`ReturnsList.js:68-70`; `redactReturnForRole`).
- **What it does:** lists open requests (requested, approved) first and "Resolved (n)" below: status badge, order link, requested date, the shopper's reason, the store's note, order total. The tab shows an open count.
- **Backend:** `listReturns` (`lib/returns.js:98-110`: `return_requests` joined to `orders`; limit 50, cap 200). The shopper creates a request from their account (`requestReturn`, `lib/returns.js:30-70`: only inside the window `returns_window_days` (default 14), not for never-completed or cancelled orders, not when fully refunded, one open request per order, reason 10-1000 characters), which also emails the store's support address (`return_requested`) and fires `return_requested` automations.
- **Frontend effect:** the shopper's order page shows the request status chip (`components/account/ReturnRequest.js:26`).
- **States:** "No open return requests"; resolved section.
- **Proof:** `test:orders-console` (staff decides, support redacted); `drill:orders` (Returns tab opens for each role); `test:growth` for the automation.
- **Status:** Partial. Verified: suite, drill. The list is capped at 50 rows with no paging, so the open-count badge and older open requests are wrong once there are more than 50 requests (D3).
- **Gaps:** no return reasons list or photos, no return shipping label or pickup, no exchange, no store-credit, no restock on receipt, no link from the order page to its return, no filter or search, no return report, no return window setting shown here (it is `returns_window_days` config).

### C14. Decide a return (approve, mark received, reject)
- **Feature:** Approve / Mark received / Reject buttons and note dialog on each open request (`ReturnsList.js:77-97,174-196`; `POST /api/admin/returns`).
- **Who:** `returns.decide` (`app/api/admin/returns/route.js:28`): owner, admin, staff. Support does not see the buttons (`RoleGate` hide).
- **What it does:** moves a request `requested -> approved | rejected`, `approved -> completed | rejected`, with an optional 500-character note shown back to the store. Approval moves no money and no stock.
- **Backend:** `decideReturn` (`lib/returns.js:112-126`), table `return_requests`; audit `returns.decide` (`route.js:33`); a database failure answers through `infraResponse`.
- **Frontend effect:** the shopper's account shows the new status chip on their order. No email, no WhatsApp, no note shown to the shopper from this code path (the dialog text says "The shopper is told" and "The shopper sees the rejection and your note", `ReturnsList.js:42-44`; see D5).
- **States:** busy "Saving..."; 401/403 "Your role can't decide returns"; 4xx "This request changed since you opened it".
- **Proof:** `test:orders-console` (staff may decide, support 403); `drill:orders`.
- **Status:** Partial. Verified: suite. The status check is a read followed by an unconditional update (D4).
- **Gaps:** no automatic refund on receipt, no refund link, no notification to the shopper, no bulk decide, no reason for rejection list, no return-to-warehouse flow.

### C15. Shopify push engine and its failures (background)
- **Feature:** the automatic push and retry of every paid or COD order, the failure state and the alerts. No screen of its own; it shows through C1, C4, C9 and C28.
- **Who:** system; the merchant sees it. Support sees the state but never the raw error (`order-view.js:25-47`).
- **What it does:** right after checkout or payment, `runOrderEffects` queues a durable `shopify_push` job and tries a push at once (`lib/shopify-push.js:323-335`, `lib/payment-settle.js:43-59`). Failures retry with exponential backoff (60 s base, 5 attempts) from a daily cron (`GET /api/jobs/sync-shopify`, `CRON_SECRET`), a small sweep on each Razorpay webhook (`app/api/razorpay/webhook/route.js:118-120`), and the `jobs/tick` worker. A stale `syncing_shopify` row is failed after 10 minutes. After 5 attempts the order stays `sync_failed` with its snapshot, one alert goes out (`ALERT_WEBHOOK_URL`, Slack-style JSON, always `console.error`), and the cron re-alerts daily with a digest. A total mismatch is recorded (`RECONCILE_MISMATCH`, the Shopify gid is kept) and alerted. Overselling is accepted and alerted (`oversell_flagged`).
- **Backend:** `lib/shopify-push.js`, `lib/orders.js` (sync helpers), `app/api/jobs/sync-shopify/route.js`, `lib/platform/worker.js:118`, `lib/alerts.js`, `/api/health` (dead count, `app/api/health/route.js:51-55`); tables `orders`, `order_events`, `jobs`. Operator CLI: `pnpm push:shopify [id]`, `pnpm order:trace`.
- **Frontend effect:** status badge "Shopify push failed" (red), failure box with the error and attempts (owner, admin, staff) or fixed words (support), the dashboard queue rows "n orders didn't reach Shopify" and "...sending to Shopify for over an hour" (C28).
- **States:** `sync_failed` with attempts below 5 retries by itself; at 5 it is dead (D1).
- **Proof:** `test:shopify-push` (13 cases: shape, COD pending, adoption, retries, dead letter with exactly one alert, mismatch, stale reclaim, backoff, sweep limits); `test:payment-recovery`; live notes in `docs/orders.md`.
- **Status:** Partial. Verified: suite. Strong until the dead end in D1; the alerting needs `ALERT_WEBHOOK_URL`, which is not set in production (per `platform.md` facts), so a dead order alerts only to the log.
- **Gaps:** merchant gets no email or in-app notification when a push fails (only the dashboard row on their next visit); no merchant-visible attempt log; no "pause pushing"; Shopify is a hard dependency for every order (a store with a broken Shopify token piles up `sync_failed`).

### C16. Payment capture, recovery and late payments (background)
- **Feature:** how an online payment becomes a paid order, including outages and double paths. No screen.
- **Who:** system.
- **What it does:** `payment.captured` webhook is the authority; the browser's verify call is optimistic; whichever lands first wins and the other is a no-op. A database outage after capture answers the browser `202 {pending:true}` and queues a `payment_confirm` job. The webhook checks signature, amount and currency, heals the buyer's cart, and queues the sweep. `runOrderEffects` runs on every replay: clear cart (only if untouched since), push, purchase event, experiment conversion, automations, subscriptions, and plugin events. A capture on a cancelled order is flagged (C8). A second, different payment id on a paid order is refused loudly.
- **Backend:** `app/api/razorpay/webhook/route.js`, `lib/payment-settle.js:68-139`, `lib/orders.js:430-470`, `lib/razorpay.js` (`verifyRazorpaySignature`, webhook verify), `lib/platform/jobs.js`. Razorpay.
- **Frontend effect:** order moves to `paid`; shopper's confirmation page shows Paid; cart is cleared.
- **States:** webhook answers 400 bad signature, 200 processed or ignored, 5xx for transient.
- **Proof:** `test:payment-recovery` (39 cases with a fake Turso that commits and loses the response), `test:orders` (idempotency), `drill:checkout`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** `pending_payment` orders are never cleaned up or expired (no abandoned-order job; `docs/orders.md` "Still open"), so the "Pending payment" tab only grows (D22); the merchant has no "send payment link" or "mark as paid"; only `payment.captured` is handled (no `payment.failed`, no `refund.*`); no payments or settlements report.

### C17. Cash on delivery and the COD code
- **Feature:** COD orders and the COD code check, as the merchant sees them. Configuration lives in Settings (checkout, shipping), outside this area.
- **Who:** `orders.read` for everything here (all roles).
- **What it does:** a COD order is created `cod_pending` with `payment_status=cod`, pushed to Shopify as payment pending, and shown "Cash on delivery". When the store requires a code, the shopper confirms a 6-digit code (5 minutes, 5 tries, caps per cart, phone, address and IP) before the order is placed; the order records when it was verified and by what (`cod_verified_at`, channel from the notifications row): "Phone confirmed by code" for SMS, "Email confirmed by code" for email. The order page shows that line (`OrderTimeline.js:85-89`).
- **Backend:** `lib/checkout/cod-otp.js` (`sendCodOtp`, `verifyCodOtp`, `requireVerified`, `consumeChallenge`, `codCheckChannel` :299), `lib/checkout/payment-terms.js`, `lib/messaging/sms.js` (stub only; refused in production), `lib/notifications.js` (email through `notify`; the code is stripped from the stored body once sent or expired, `redactSentCodes`), `app/api/checkout/route.js` (`cod_otp_send`, `cod_otp_verify`); dashboard row for COD orders still `cod_pending` after 15 minutes (C28).
- **Frontend effect:** shopper gets the code email; the order shows as COD in the list, filter "Cash on delivery", and reports.
- **States:** an order can sit in `cod_pending` when the push is slow; once pushed it is `synced` + `cod` for ever.
- **Proof:** `test:cod-checkout` (68 cases including a 1,000-cart brute force on the prepaid nudge); `drill:checkout` stage-cod.
- **Status:** Partial. Verified: suite, drill. There is no SMS provider in production (`lib/messaging/sms.js:6-9`), so the code goes by email, which proves the email and not the phone.
- **Gaps:** no COD collected state, no mark-as-delivered or mark-as-paid, no RTO (return to origin) state, no COD remittance or reconciliation with the courier, COD orders count as sales the moment they are placed (D9), no COD fraud or risk score, no per-pincode COD block shown on the order.

### Subscriptions

### C18. Subscriptions list
- **Feature:** `/admin/subscriptions` (`app/(console)/admin/(authed)/subscriptions/page.js`, `components/admin/subscriptions/SubscriptionTable.js`).
- **Who:** `subscriptions.read` (page :18, `GET /api/admin/subscriptions` `route.js:18`; nav `nav.js:27`): owner, admin, staff, support. Support sees "Hidden for your role" in the Customer column; the API sends no customer and no cancel reason.
- **What it does:** filter links All / Active / Paused / Cancelled; each row shows product and variant, "qty every N days, P% off", status, next due (or "Paused until"), next amount (today's price through the checkout's own pricing and payment terms), customer; a View button opens the detail (C19).
- **Backend:** `consoleList` (`lib/subscriptions/console.js:30-35`) over `listSubscriptions` (`lib/subscriptions/store.js:190`, limit 100, max 200, newest first), `renewalFigures` (`lib/subscriptions/renewal.js:30-50`, prices every live row on every page load through `previewRenewals`), tables `subscriptions`, `customers`, `products`, `variants`.
- **Frontend effect:** none.
- **States:** "No subscriptions yet" / "No <status> subscriptions"; no loading or error file of its own (inherits the console's).
- **Proof:** `test:subscriptions` (through the real admin route, roles); `test:support-reads`; `drill:growth` and `drill:plugins` do not cover it. No drill.
- **Status:** Working. Verified: suite.
- **Gaps:** no search, no paging beyond 100, no sort, no CSV, no counts per status, no revenue (MRR), churn or retention view, no filter by product or customer, no "overdue" or "missed" filter.

### C19. Subscription detail
- **Feature:** side sheet opened from a row (`components/admin/subscriptions/SubscriptionDetail.js`; `GET /api/admin/subscriptions?id=`).
- **Who:** `subscriptions.read`; support sees no customer and no cancel reason.
- **What it does:** status, next due, next amount, customer name and email, first order id, cancel reason, and a history of cycles (due, ordered, skipped, skipped because the app was off, missed) each with its due date, order id and order total.
- **Backend:** `consoleDetail` (`console.js:38-57`): `subscription_cycles` (newest 50, `store.js:205`) and `orders` totals.
- **Frontend effect:** none.
- **States:** "Loading the subscription..."; error in red; empty history message.
- **Proof:** `test:subscriptions`.
- **Status:** Working. Verified: suite.
- **Gaps:** order ids are plain text, not links to the order; no link to the customer; only the newest 50 cycles; no price history; no payment-method detail (there is none: nothing is charged automatically).

### C20. Pause or cancel a subscription for a customer
- **Feature:** "Pause" and "Cancel subscription" in the detail sheet (`SubscriptionDetail.js:115-146`; `POST /api/admin/subscriptions {action, id, reason}`).
- **Who:** `subscriptions.manage` (`route.js:31`): owner, admin, staff. Support's buttons are disabled by `RoleGate` with the reason "Your role can look at subscriptions but not change them."
- **What it does:** needs a reason (1-200 characters, goes to the audit log; a cancel stores `store: <reason>` as the cancel reason). Pause applies to an active subscription with no end date. Cancel applies to active or paused.
- **Backend:** `merchantAction` (`lib/subscriptions/actions.js:140-147`), one conditional UPDATE naming the state it leaves, so a double press changes it once; audit `subscriptions.pause|cancel` (`route.js:36`).
- **Frontend effect:** the shopper's account shows the new state; the sweep stops reminding. The shopper is **not** emailed. Only the shopper can resume a paused subscription (`resume` is in the shopper action list only, `actions.js:126`), so a store pause has no end and no store-side resume (D10).
- **States:** conflict 409 "changed while you were looking"; 422 when the reason is missing; 404.
- **Proof:** `test:subscriptions` (roles, audit, conflicts).
- **Status:** Partial. Verified: suite.
- **Gaps:** no resume, no skip next delivery, no change of interval, quantity or variant for a customer, no refund or credit, no notification to the shopper, no bulk pause (for a stock-out), no reason list.

### C21. Subscription renewals and reminders (background, merchant-visible effects)
- **Feature:** how deliveries come due. No screen; effects show in C18-C19 and in orders.
- **Who:** system (plugin sweep `lib/plugins/first-party/subscriptions/sweep.js`), shopper.
- **What it does:** a subscribed line on a placed order becomes a subscription (`createSubscriptionsFor`, from `runOrderEffects`, only for a signed-in customer's order). When a delivery is within the reminder window, the sweep marks the cycle due and emails the shopper once ("Your next delivery is due on <date>", with the price today and a link to their account). The shopper pays for each delivery from their account as an ordinary checkout under the idempotency key `sub:<id>:<cycle>`. A delivery not paid after the grace period is "missed"; two missed in a row pause the subscription and email the shopper. Nothing is charged automatically.
- **Backend:** `lib/subscriptions/{store,renewal,pricing,actions}.js`, the sweep, `lib/payment-settle.js:55`, migration 0044, `app/api/account/subscriptions/route.js` (shopper actions: skip, pause, resume, swap, change, cancel).
- **Frontend effect:** renewal orders appear in Orders like any order (no label that they are renewals, other than the cycle in the subscription history); emails in the notifications table below.
- **States:** a store with the plugin off reads "skipped_off" cycles.
- **Proof:** `test:subscriptions` (1,137 lines: engine, cart, renewals, sweep, racing attempts, roles).
- **Status:** Working. Verified: suite. By design not auto-charging: this is "pay when reminded", not recurring billing.
- **Gaps:** no auto-charge (no Razorpay subscriptions or mandates), so retention depends on the shopper returning; no dunning beyond one reminder; no store-side settings screen was found in this area (plugin settings live under Apps); no orders-list marker or filter for renewal orders; no revenue view.

### Reviews

### C22. Review queue (list and filters)
- **Feature:** `/admin/reviews` (`app/(console)/admin/(authed)/reviews/page.js`, `components/admin/reviews/ReviewQueue.js`, `ReviewRow.js`).
- **Who:** `reviews.read` (page :16, `GET /api/admin/reviews` `route.js:18`): owner, admin, staff, support. Support sees rating, text, product, display name, status and reply, but not email, order id or reject reason.
- **What it does:** tabs Pending / Approved / Rejected / Hidden with counts; filter by 1-5 stars and by product; each row: stars, title, body, display name, "Verified buyer" badge, product, date, store reply, reject reason.
- **Backend:** `listQueue` (`lib/reviews/moderate.js:41-85`): `reviews` joined to `products` and `orders`; newest 50 of the chosen state (cap 200), counts per state, product filter list (200). Reviews are created only from a signed invite link (`submitReview`, `lib/reviews/store.js:133`), always as `pending`, never auto-approved.
- **Frontend effect:** the storefront shows only approved reviews (stars, list, JSON-LD) when the Reviews app is installed and its blocks are on.
- **States:** per-tab empty text; a store one migration behind reads as empty (`moderate.js:82`); no loading or error file of its own.
- **Proof:** `test:reviews` (82 cases incl. moderation as every role, anonymous shopper sees approved only); `drill:plugins` stage-reviews; `test:support-reads`.
- **Status:** Working. Verified: suite, drill (the plugin drill).
- **Gaps:** no paging beyond 50 (D11), no search, no sort by rating or date, no date filter, no export, no review import (Judge.me, Yotpo, CSV), no photo or video reviews, no manual "add a review", no edit or delete of a review (the only removal is Hide/Reject), no auto-approve rules or profanity filter, no per-product average on this screen, no "Verified buyer" distinction (it is always true), no link from a review to its order for admin and above.

### C23. Moderate reviews (approve, reject, hide, restore, bulk)
- **Feature:** row buttons and the bulk bar (`ReviewQueue.js:71-119`, `ReviewRow.js:79-85`; `POST /api/admin/reviews {action, ids, reason?}`).
- **Who:** `reviews.moderate` (`route.js:32`): owner, admin, staff. Support: buttons hidden (`RoleGate`), API 403.
- **What it does:** Approve (from pending or rejected), Reject (from pending or approved; optional internal reason up to 200 characters), Hide (approved only), Restore (hidden only). Approve and Reject take up to 50 selected rows (pending tab only); Hide and Restore are one at a time. A review that is not in a state the action applies to is skipped and counted.
- **Backend:** `moderate` (`moderate.js:97-122`): one `UPDATE ... WHERE id IN (...) AND status IN (from)`, then audit `reviews.<action>` and `invalidateTenantCache("plugins")` so the storefront updates. 404 and 409 answers in plain words.
- **Frontend effect:** the review appears or disappears on the product page, the "all reviews" page (`app/(storefront)/products/[handle]/reviews/page.js`), the star rating under the price and the AggregateRating JSON-LD.
- **States:** toast "n reviews updated"; error toast.
- **Proof:** `test:reviews` section 4; `drill:plugins` stage-reviews.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the reviewer is never told of an approval or a rejection; no canned reject reasons; no undo; no moderation history view (audit only); no bulk hide.

### C24. Reply to a review
- **Feature:** "Reply" / "Edit reply" dialog (`components/admin/reviews/ReplyDialog.js`; `POST {reply:{id,text}}`).
- **Who:** `reviews.moderate`: owner, admin, staff.
- **What it does:** a public reply up to 1,000 characters; empty text removes it.
- **Backend:** `reply` (`moderate.js:125-138`): updates `reply, reply_by, reply_at`; audit `reviews.reply`; cache invalidation. Allowed on a review in any state (a reply on a pending or rejected review is stored but not shown).
- **Frontend effect:** shown under the review on the storefront when the app's "Show store replies" setting is on (`lib/plugins/first-party/reviews/manifest.js`).
- **States:** 422 too long; 404.
- **Proof:** `test:reviews`.
- **Status:** Working. Verified: suite.
- **Gaps:** one reply per review; no reply templates; the reviewer is not notified of the reply.

### C25. Review invites (automatic) and the review write page
- **Feature:** how reviews are asked for. The settings (invite emails, days after fulfilment, show replies) are under Apps, not on the Reviews screen.
- **Who:** system; shopper.
- **What it does:** when Shopify reports a fulfilment, the Reviews app makes one invite per distinct product on the order, with a signed link valid for a set time (`createInvites`, `lib/reviews/store.js:64`). Links show on the shopper's order page ("Review <product>"). If "Email buyers a review invite" is on, the sweep emails the buyer (once per order, default 7 days after fulfilment, never to an opted-out address; a footer link opts the address out for the store). The shopper writes 1-5 stars, a title, a body of 20-2000 characters and a display name; a second submit of one link makes one review.
- **Backend:** `lib/plugins/first-party/reviews/{handlers,sweep,manifest}.js`, `lib/reviews/{store,tokens,words}.js`, `app/api/reviews/route.js`, pages `app/(storefront)/reviews/write` and `.../optout`; tables `review_invites`, `reviews`, `review_optouts`; `notify` type `review_invite`.
- **Frontend effect:** storefront write page, order-page links, review email (see notifications table).
- **States:** link refused when used, expired, tampered or from another store (one answer).
- **Proof:** `test:reviews` sections 2, 3, 5; `test:plugin-sweeps`.
- **Status:** Partial. Verified: suite. Depends on the Shopify fulfilment webhook being registered and on the Reviews app being installed and on (`reviewsActive`, `store.js:46-54`); the admin Reviews screen is reachable without the app.
- **Gaps:** no way to send an invite by hand or resend one; no invite for a COD order that is never fulfilled in Shopify; no incentives or coupons; no reminder; the invite email is sent as "transactional" (`sweep.js:76`).

### Dashboard

### C26. Dashboard sales summary
- **Feature:** four cards on `/admin/dashboard` (`components/admin/dashboard/SalesSummary.js`, `lib/admin/dashboard.js:41-62`): Today so far, Last 7 days, Last N days (or "Refunds, last 7 days" on the 7-day view), Average order.
- **Who:** the page needs `storefront.read` (all roles, `dashboard/page.js:45`); the sales numbers need `orders.read` (:47), so all four roles see them. Cards carry no customer data.
- **What it does:** net sales (gross minus refunds) and order count per period in the store's timezone; a "No orders yet" prompt for a new store (open or not yet open).
- **Backend:** `salesRollup` (`lib/reporting.js:53-101`): counts every order whose status is paid, COD pending, syncing, synced or push-failed (`SALE_STATUSES`, :28) created in the last N days, subtracts `order_refunds` by refund date, buckets by day in `merchantTz()`; `freshness`, `coverage`. A part that cannot be read shows "Couldn't read your sales just now".
- **Frontend effect:** none.
- **States:** loading skeleton (`dashboard/loading.js`), error (`dashboard/error.js`), per-part "couldn't check", new-store message.
- **Proof:** `test:dashboard` (fixed clock, midnight edge, roles with planted canaries); `test:reporting`; `drill:dashboard` (owner and support, three widths).
- **Status:** Working. Verified: suite, drill. Numbers are a local projection ("Shopify is authoritative", `reporting.js:99`).
- **Gaps:** only 7, 30, 90 days (no custom range, no compare to the previous period, no month to date); no gross vs net vs discounts vs shipping vs taxes split; no new vs returning customers; no sales by channel, product, market or payment method on the dashboard; no goals; no scheduled email report; the order query has no limit (D26).

### C27. Dashboard range switch and sales chart
- **Feature:** "7 / 30 / 90 days" nav (`RangeSwitch.js`, `lib/admin/dashboard-ranges.js`) and the daily chart with a hidden data table (`SalesChart.js`).
- **Who:** `orders.read`: all roles.
- **What it does:** `?days=` changes every card and the chart; the current range is marked.
- **Backend:** same rollup as C26; dense series with zero days (`dashboard.js:44-49`).
- **Frontend effect:** none.
- **States:** chart hidden when sales cannot be read.
- **Proof:** `drill:dashboard` (each range, chart table has a row per day); `test:dashboard`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no hover compare, no orders-versus-revenue toggle, no export of the series.

### C28. Dashboard "Orders to act on"
- **Feature:** the action queue card (`components/admin/dashboard/ActionQueue.js`, `lib/admin/dashboard.js:70-150`).
- **Who:** `orders.read`; all roles. Rows carry counts and order ids only; the contact-message row's fix link is shown only with `settings.read` (:137-140).
- **What it does:** lists, with a real count: orders that didn't reach Shopify (link to the Push failed tab); orders sending for over an hour (up to 5 order links); refunds that Shopify shows but the mirror hasn't (financial status refunded with no refunded amount); open return requests (link to the Returns tab); COD orders not sent to Shopify after 15 minutes; apps' webhooks paused by the system; contact messages whose notification failed. An unreadable part says "Couldn't check ...".
- **Backend:** `actionQueue` / `queueParts`: one count query each on `orders`, `return_requests`, `plugin_endpoints`, `contact_messages` and `notifications`.
- **Frontend effect:** none.
- **States:** "Nothing needs you right now"; per-row unknown.
- **Proof:** `test:dashboard` (each row, links, support); `drill:dashboard`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no row for a payment captured on a cancelled order (C8), dead-lettered pushes are not distinguished from retrying ones, no row for old `pending_payment` orders, no row for subscriptions missed or pending reviews (those two have a nav item but no queue row), no snooze or assign, no email or push digest.

### C29. Dashboard store status, sync and publishing cards
- **Feature:** Store status card and banner (`StoreStatus.js`), "Bringing in your products" card (`SyncCard.js`), Publishing card (`PublishingCard.js`). They belong to other areas (onboarding, catalog sync, documents) but sit on this page.
- **Who:** `storefront.read` for all; "Run again" on a failed import needs `sync.run` (admin, owner; gated by `gateAction`, `dashboard/page.js:90`); the Shopify domain only with `settings.read` (`dashboard.js:171-176`).
- **What it does:** open or closed with the onboarding count, maintenance, address and Shopify connection, product count and last sync, push coverage percent; first-import progress and Run again; documents waiting to publish, schedules and recent publishes with links into the editor.
- **Backend:** `storeStatus`, `catalogSyncStatus`, `publishingCard`; `GET/POST /api/admin/sync`.
- **Frontend effect:** none directly; Run again re-imports the catalog.
- **States:** each part is read on its own and says "Couldn't check" when it fails.
- **Proof:** `test:dashboard`; `drill:dashboard` (support sees a disabled Run again with the reason).
- **Status:** Working. Verified: suite, drill. Owned by other atlas sections; recorded here for the page.
- **Gaps:** none specific to orders.

### Analytics and insights

### C30. Analytics: sales numbers and coverage
- **Feature:** `/admin/analytics` top band (`app/(console)/admin/(authed)/analytics/page.js`, `AnalyticsTables.js` `SalesNumbers`, `CoverageNote`, `AnalyticsRange`).
- **Who:** `orders.read` (page :26; nav :18): all roles. The page passes only aggregate fields (`pick`, :20).
- **What it does:** orders, gross, refunds, net and average order for the last 7, 30 or 90 days, and a note saying what share of sales the behavioural numbers can see (purchase events from consenting shoppers divided by sales).
- **Backend:** `salesRollup`, `coverage` (`lib/reporting.js:121-145`).
- **Frontend effect:** none.
- **States:** a failed read shows "Couldn't read your analytics just now" with Try again (`AnalyticsError`); loading skeleton (`analytics/loading.js`).
- **Proof:** `test:reporting` (14 cases); `drill:growth` (support read pass on each range).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no custom date range, no comparison, no segment filters, no saved report, no scheduled report, no refund rate, return rate or COD rate, no cohort or LTV, no repeat-purchase rate, no profit.

### C31. Analytics: funnel
- **Feature:** Funnel card (`components/admin/analytics/FunnelCard.js`).
- **Who:** `orders.read`: all roles.
- **What it does:** seven steps from "Saw a product list" to "Bought" as bars with count and share of the biggest step, plus "product opens that ended in a purchase" percent; a hidden table for screen readers.
- **Backend:** `funnel` (`lib/reporting.js:190-209`): counts consented `events` by name. Counts are events, not sessions or visitors.
- **Frontend effect:** none.
- **States:** "No shopper activity recorded in this range yet."
- **Proof:** `test:reporting`; `drill:growth`.
- **Status:** Working. Verified: suite, drill. Honest about being a consented-only sample.
- **Gaps:** no sessions or visitors, no drop-off by device or source, no abandoned-cart count or recovery, no checkout step detail (payment failed, COD code failed).

### C32. Analytics: top products, searches, campaigns, devices and CSV
- **Feature:** four tables with a Download CSV button each (`AnalyticsTables.js`, `CsvButton.js`).
- **Who:** `orders.read`: all roles (aggregates only; the CSV is built in the browser from the rows on screen).
- **What it does:** top products by revenue and units (from the order snapshots, newest 500 orders, titles as shoppers see them now); search terms with zero-result flags (newest 1,000 search events); campaign views by campaign and source (2,000 events); device split (5,000 events, coarse user-agent classes). CSV cells starting `= + - @` are quoted against spreadsheet formulas.
- **Backend:** `topProducts`, `searchTerms`, `campaignViews`, `deviceSplit` (`lib/reporting.js:237-348`).
- **Frontend effect:** none.
- **States:** per-table empty states; "truncated" note on top products only.
- **Proof:** `test:reporting`; `test:growth-ui`; `drill:growth`.
- **Status:** Partial. Verified: suite. Samples are capped silently except top products (D14).
- **Gaps:** no CSV of orders, customers, subscriptions or reviews anywhere; top products ignore refunds and returns; no product detail report; no inventory, no customer, no coupon or offer performance here (offers have their own screen), no GA4 or Meta link-out.

### C33. Insights (AI ideas)
- **Feature:** `/admin/insights` (`app/(console)/admin/(authed)/insights/page.js`, `components/admin/insights/InsightsList.js`; `GET|POST /api/admin/insights`). Note: this is an AI storefront-ideas screen, not an analytics report.
- **Who:** read `storefront.read` (`route.js:22`; nav `nav.js:51`): all roles. Generate, Apply, Dismiss, Restore need `storefront.write` (`route.js:28`): owner, admin, staff (buttons hidden by `RoleGate` for support, `InsightsList.js:77,159-205`).
- **What it does:** "Generate ideas" asks the AI model for up to 5 proposals from facts about the store (catalog count, top sellers from recent orders, zero-result searches, current hero, bundles). Each proposal cites the fact ids it used, names a target (hero, announcement or none) and may carry a draft. "Apply as draft" saves the hero or announcement draft through the normal CMS door; nothing goes live. Dismiss and Restore change its status. The page shows the monthly token budget left.
- **Backend:** `lib/ai/insights.js`: `gatherTenantFacts` (:52), `assertNoPii` (:123, no emails or phone numbers reach the prompt), `validateProposals` (:132: allowlisted components, real fact ids, invented evidence rejected), `aiBudget` (:164), `generateInsights` (:203), `listInsights` (newest 20), `setInsightStatus`, `applyInsightDraft` (:268, via `lib/content-writes.js`); table `ai_insights`; usage ledger `ai_tokens`; the model provider (`lib/ai/provider.js`). Audit action is `storefront.write` for all four writes (`route.js:34,41,47`).
- **Frontend effect:** an applied draft appears in the editor as a draft for the home page or announcement bar.
- **States:** "not set up" when no real AI provider key exists (stub is treated as not configured); budget spent is refused with the numbers; 503 when the provider is down; load failure with Try again.
- **Proof:** `drill:growth` (insights not-set-up state, support read-only); `test:growth` for the engine.
- **Status:** Partial. Verified: suite, drill. The generate path was not exercised against a real model.
- **Gaps:** ideas are limited to hero and announcement copy; no ideas about orders, products, pricing, retention or inventory; the audit action name hides whether a row was a generate, dismiss or apply (D20); no history beyond 20.

### Notifications and privacy

### C34. Shopper and merchant notification pipeline
- **Feature:** the one send path for tenant messages (`lib/notifications.js`): every message is a durable `notifications` row first, delivered by a `send_notification` job with retries, idempotent by key. The full list of shopper messages is in the table below.
- **Who:** system. The log is visible to roles that can open Integrations (not in this area; `app/(console)/admin/(authed)/integrations/page.js` lists the last 20 notifications and 20 contact messages).
- **What it does:** `notify` refuses a marketing message with no consent reference (:28); records a no-recipient message as failed at once (:36-52); queues the job, or sends inline when there is no job queue (:55-66). `deliverNotification` sends through Resend with the store's name as the sender and writes `sent` or `failed` on the row (:75-93). Without `RESEND_API_KEY`, production fails the send (nothing printed), other environments log a mock and say so on the row (`lib/mail.js:27-37`).
- **Backend:** `lib/notifications.js`, `lib/mail.js`, `lib/platform/jobs.js`, `lib/platform/worker.js:139`; table `notifications` (type, recipient, subject, body, status, error, provider id, consent class and ref, idempotency key); erasure blanks recipient and body (`lib/privacy.js:130-136`).
- **Frontend effect:** emails to shoppers; a contact-message failure raises a dashboard row (C28).
- **States:** `queued | sent | failed`; failures keep the error text.
- **Proof:** no suite is named for the notification service; it is exercised inside `test:cod-checkout`, `test:subscriptions`, `test:reviews`, `test:whatsapp`, `test:privacy`.
- **Status:** Working. Verified: suite (indirect).
- **Gaps:** no merchant-editable email templates, no store branding in emails (plain text only, `sendMail({text})`), no order confirmation, shipping or cancellation email (see table), no email log per order, no resend button, no bounce or complaint handling, no unsubscribe list for non-review mail, no SMS in production (`lib/messaging/sms.js:6-9`), no notification settings screen.

### C35. WhatsApp order updates (app)
- **Feature:** WhatsApp messages for order placed, shipped, delivered and cart reminder, from the first-party WhatsApp app (`lib/plugins/first-party/whatsapp/*`, `lib/messaging/whatsapp.js`). Configured under Apps; recorded here because it is the only built-in order-status message to shoppers.
- **Who:** configuration `apps.manage` (admin, owner); no screen in this area.
- **What it does:** when the app is on, a template is approved by the founder, and the shopper gave "updates" consent bound to their cart or account, it sends: order placed (event `order.created`), shipped (`order.fulfilled`, with the tracking link if the carrier gave one), delivered (`order.delivery_updated` = delivered from Shiprocket). One message per order and kind (`wa:<kind>:<orderId>`). Cart reminders are marketing, capped and quiet-hours aware.
- **Backend:** handlers `lib/plugins/first-party/whatsapp/handlers.js`, templates `templates.js:9-14`, `sendGated`, `sendWhatsApp` (`lib/messaging/whatsapp.js:178-`), rows in `notifications` as `whatsapp_<kind>`; provider stub outside production, Meta Cloud API when configured.
- **Frontend effect:** WhatsApp message to the shopper.
- **States:** skipped with a reason when no consent, no approved template, redacted order, or no provider.
- **Proof:** `test:whatsapp`.
- **Status:** Partial. Verified: suite. Needs a Meta connection and consent capture; no cancelled or refunded message exists.
- **Gaps:** no cancellation, refund, return-approved or payment-failed message; no per-order message history on the order page.

### C36. Privacy panel (merchant view)
- **Feature:** Settings, Privacy (`app/(console)/admin/(authed)/settings/privacy/page.js`, `components/admin/settings/PrivacyPanel.js`; `GET /api/admin/privacy`).
- **Who:** `settings.read` (`app/api/admin/privacy/route.js:16`): owner and admin. Staff and support get a no-access state.
- **What it does:** read-only. Shows the cookie consent version and purposes, how long data is kept, the number of redacted orders, and the 50 newest privacy requests (kind, status "Done / Needs Storeasy's team / Received", date, note).
- **Backend:** `listPrivacyRequests` (`lib/privacy.js:254`), counts on `orders.redacted_at` and `events.consent`.
- **Frontend effect:** none.
- **States:** loading and error through `ReadState`; "No privacy requests yet".
- **Proof:** `test:privacy` (22 cases: redaction, router); no drill.
- **Status:** Working. Verified: suite. Read only by design.
- **Gaps:** the merchant cannot start, approve, export or track the deadline of a request; no data-export download for a `data_request`; no consent log search; no cookie banner editor here.

### C37. Privacy erasure (customer redact, from Shopify)
- **Feature:** automatic redaction when Shopify sends `customers/redact` (`lib/privacy.js:215-241`, router `lib/platform/shopify-webhooks.js:61-68`).
- **Who:** system; the merchant sees the result in C36. Audit `privacy.customer_redact` (system actor).
- **What it does:** matches orders by email or last 10 digits of the phone, nulls name, email, phone, address, strips contact and address from the snapshot, stamps `redacted_at`, deletes the events tied to those orders and carts, blanks the recipient and body of messages to that person, deletes their reviews, review invites and review opt-out, revokes WhatsApp consents and cart reminders, deletes the customer account, sessions, codes, wishlist and addresses, and cancels and unlinks their subscriptions. Money and sync columns stay.
- **Backend:** `redactCustomer` (`lib/privacy.js:67-196`), `recordRequest`, `completeRequest`; tables `orders, events, notifications, reviews, review_invites, review_optouts, customers, customer_*`, `subscriptions`, `privacy_requests`.
- **Frontend effect:** the person's data disappears from the order page (name and address show empty) and storefront reviews disappear.
- **States:** idempotent; replays find nothing.
- **Proof:** `test:privacy`, `test:reviews`, `test:subscriptions`, `test:whatsapp` (each checks its own erasure).
- **Status:** Partial. Verified: suite. `return_requests.reason`, `contact_messages` and the request's own row keep the person's data (D12).
- **Gaps:** no merchant-initiated erasure from the console (only Shopify's webhook or an operator), no confirmation to the shopper, no export, no `shop/redact` automation (alert only).

### C38. Privacy data request (export)
- **Feature:** `customers/data_request` (`lib/privacy.js:200-222`).
- **Who:** system; merchant sees "Needs Storeasy's team" in C36.
- **What it does:** records a `manual` request and sends an operator alert; no data is compiled.
- **Backend:** `handlePrivacyWebhook`, `sendAlert` (warn).
- **Frontend effect:** the row in C36.
- **States:** stays `manual` for ever; nothing marks it done.
- **Proof:** `test:privacy` (router records it).
- **Status:** Stub. Verified: suite. The alert text says "manual until the MC25 console lands".
- **Gaps:** no export, no completion step, no deadline tracking.

### C39. Orders and customer data as seen by apps (scopes)
- **Feature:** custom and first-party apps may be granted `orders.read` ("See your orders, without customer details") through the install dialog (`lib/platform/authz.js:48`). Apps receive order events `order.created` and `order.fulfilled` (`lib/plugins/events.js`).
- **Who:** `apps.manage` to install; no scope reaches customer contact details (owner decision, `authz.js:43-45`).
- **What it does:** webhooks to a merchant's own endpoint carry order id, totals and lines without contact fields.
- **Backend:** `lib/plugins/{events,topics,deliveries}.js`.
- **Frontend effect:** none in this area.
- **States:** endpoint pauses after repeated failures and raises a dashboard row (C28).
- **Proof:** `test:apps`.
- **Status:** Working. Verified: suite. Recorded here only because it carries order data out of the store.
- **Gaps:** no public order API, no CSV or API export of orders for a merchant (a product direction, not a defect).

### C40. Customers (not built)
- **Feature:** there is **no customer screen**. Shoppers have accounts (`customers`, passwordless email code; `lib/customers.js`), a wishlist, saved addresses, subscriptions, returns and reviews, all visible to the shopper at `/account`. The merchant has none of it.
- **Who:** n/a. The only merchant views of a person are the Customer card on one order (C4), the Customer column on subscriptions (C18) and the email on one review (admin and above).
- **Backend:** `customers`, `customer_otps`, `customer_sessions`, `customer_addresses`, `customer_wishlists` exist; `customer_id` is on orders, reviews, returns and subscriptions; `lib/admin/order-view.js:10` already treats `customer_id` as PII.
- **Status:** Stub (data model without a screen). Verified: code-read.
- **Gaps:** customer list, profile (orders, spend, address book, subscriptions, reviews, returns, notes, tags), search, segments, marketing consent view, export, merge, block, anonymise from the console.

---

## Shopper notifications

Channels are email (Resend, plain text, sender display name = the store's name, `lib/mail.js:17-24`), SMS (stub only; refused in production) and WhatsApp (Meta Cloud API, app-gated). All rows are written to `notifications` first (C34).

| # | Message | Trigger | Channel | Template (where the words live) | Sent only if |
|---|---|---|---|---|---|
| 1 | Sign-in code (`customer_otp`) | Shopper asks for an account code | Email | `lib/customers.js:104-110` ("Your sign-in code: NNNNNN", 10 minutes) | Always; capped at 3 live codes per email per hour |
| 2 | Cash-on-delivery code (`cod_otp`) | Shopper at checkout, COD, store requires the check | Email (SMS if the store chose it and a provider exists; none does in production) | `lib/checkout/cod-otp.js:136-138` ("Your <store> order code") | Store setting requires it; caps per cart, phone, address, IP |
| 3 | Review invite (`review_invite`) | Sweep, `send_after_days` (default 7) after Shopify reports the fulfilment | Email | `lib/plugins/first-party/reviews/sweep.js:22` (`inviteEmail`), links plus opt-out | Reviews app on and "Email buyers a review invite" on; not opted out |
| 4 | Subscription reminder (`subscription_reminder`) | Sweep, delivery enters the reminder window | Email | `lib/plugins/first-party/subscriptions/sweep.js:51-64` ("Your next delivery is due on <date>") | Subscriptions app on; once per cycle |
| 5 | Subscription auto-paused (`subscription_paused`) | Sweep, second missed delivery in a row | Email | `sweep.js:71-82` ("Your subscription is paused") | Same |
| 6 | Merchant-written email (`automation_email_customer`) | Rule on "order placed", with conditions | Email | The founder's rule text plus "Order <id>" (`lib/automations.js:242-245`) | Marketing consent saved on that order; outside quiet hours; under the rule's daily cap; not disabled-all |
| 7 | WhatsApp order placed (`whatsapp_order_confirmed`) | `order.created` plugin event (prepaid once paid, COD once placed) | WhatsApp | `lib/plugins/first-party/whatsapp/templates.js:9` | App on, template approved, live "updates" consent for the phone |
| 8 | WhatsApp order shipped | `order.fulfilled` (from a Shopify fulfilment) | WhatsApp | `templates.js:10` (tracking link when the carrier gave one) | Same |
| 9 | WhatsApp order delivered | Shiprocket scan "delivered" | WhatsApp | `templates.js:11` | Same, plus Shiprocket connected |
| 10 | WhatsApp cart reminder | Sweep on a held cart | WhatsApp | `templates.js:12` | Same, marketing caps and quiet hours |

Merchant-facing messages from this area (to the store's support email, else the owner): `return_requested` (`lib/returns.js:51`), `payment_on_replaced_order` (`lib/late-payment.js:31`), `contact_message` (`lib/notifications.js:136`), `app_webhook_paused` (`lib/plugins/deliveries.js:109`), `automation_notify_merchant`. There is **no "new order" email to the merchant** unless a rule is built for it.

**Not sent by Storeasy at all:** order confirmation email (placed, paid or COD), shipping or tracking email, delivery email, cancellation email (the cancel dialog says "the customer is not emailed"), refund email, return received, return approved or rejected, payment failed, subscription cancelled by the store, review approved or replied to, abandoned cart email. `docs/refunds.md` says Shopify emails the refund notice when the refund is made in Shopify. Whether Shopify itself emails an order confirmation for orders pushed as draft orders was **not verified** (the draft carries the shopper's email, `shopify-push.js:123`). The shopper's only always-available record is the guest status link and the account order page.

---

## Every page.js and route.js in this area

Pages (`app/(console)/admin/(authed)/`):
- `app/(console)/admin/(authed)/page.js` (index redirect to dashboard or onboarding)
- `app/(console)/admin/(authed)/orders/page.js`
- `app/(console)/admin/(authed)/orders/[id]/page.js`
- `app/(console)/admin/(authed)/subscriptions/page.js`
- `app/(console)/admin/(authed)/reviews/page.js`
- `app/(console)/admin/(authed)/dashboard/page.js`
- `app/(console)/admin/(authed)/analytics/page.js`
- `app/(console)/admin/(authed)/insights/page.js`
- `app/(console)/admin/(authed)/settings/privacy/page.js`
- Support files: `orders/error.js`, `orders/loading.js`, `orders/[id]/loading.js`, `orders/[id]/not-found.js`, `dashboard/error.js`, `dashboard/loading.js`, `analytics/loading.js`, `insights/loading.js`. `subscriptions` and `reviews` have none (they inherit `(authed)/error.js` and `(authed)/loading.js`).

Admin API (`app/api/admin/`):
- `app/api/admin/orders/route.js` (GET)
- `app/api/admin/orders/[id]/route.js` (GET, POST push | reconcile | cancel)
- `app/api/admin/returns/route.js` (GET, POST)
- `app/api/admin/subscriptions/route.js` (GET list or `?id=`, POST pause | cancel)
- `app/api/admin/reviews/route.js` (GET, POST moderate | reply)
- `app/api/admin/insights/route.js` (GET, POST generate | dismiss | restore | apply)
- `app/api/admin/privacy/route.js` (GET)

Public and system routes that feed this area:
- `app/api/checkout/route.js` (orders, COD code, Razorpay order, verify)
- `app/api/razorpay/webhook/route.js` (payment captured)
- `app/api/shopify/webhooks/route.js` (refunds, fulfilments, cancel, privacy)
- `app/api/jobs/sync-shopify/route.js` (push sweep; POST one order), `app/api/jobs/tick/route.js` (job worker)
- `app/api/health/route.js` (dead pushes in health)
- `app/api/parcel-updates/route.js` (Shiprocket)
- `app/api/reviews/route.js` (shopper writes a review), `app/api/account/route.js` (returns request), `app/api/account/subscriptions/route.js` (shopper subscription actions), `app/api/messaging/{consent,stop}/route.js`, `app/api/whatsapp/webhook/route.js`

Storefront pages that show this area's data: `app/(storefront)/orders/[orderId]/page.js`, `app/(storefront)/account/orders/[orderId]/page.js`, `app/(storefront)/reviews/write/page.js`, `app/(storefront)/reviews/optout/page.js`, `app/(storefront)/products/[handle]/reviews/page.js`.

Libraries: `lib/orders.js`, `lib/admin/orders.js`, `lib/admin/order-view.js`, `lib/order-cancel.js`, `lib/order-projection.js`, `lib/shopify-push.js`, `lib/payment-settle.js`, `lib/late-payment.js`, `lib/razorpay.js`, `lib/returns.js`, `lib/shipments.js`, `lib/notifications.js`, `lib/mail.js`, `lib/privacy.js`, `lib/reporting.js`, `lib/admin/dashboard.js`, `lib/admin/dashboard-ranges.js`, `lib/ai/insights.js`, `lib/reviews/*`, `lib/subscriptions/*`, `lib/checkout/cod-otp.js`, `lib/messaging/{sms,whatsapp}.js`, `lib/automations.js`.

---

## Routes with no UI caller

| Route | Method | Who calls it today |
|---|---|---|
| `app/api/admin/orders/[id]/route.js` | GET | Nothing in `app` or `components`; the page reads `getOrder` directly. Used by suites (`test:orders-console`, `test:support-reads`) and any script. |
| `app/api/admin/returns/route.js` | GET | Nothing; the page reads `listReturns` directly. Only POST is called by the UI. |
| `app/api/admin/reviews/route.js` | GET | Nothing; the page reads `listQueue` directly. Only POST is called. |
| `app/api/admin/subscriptions/route.js` | GET list (no `id`) | Nothing; the page reads `consoleList` directly. `?id=` and POST are called by the detail sheet. |
| `app/api/jobs/sync-shopify/route.js` | POST `{orderId}` | Operators and scripts only (needs `CRON_SECRET`). |

Because these GETs duplicate what the pages read, the API and the page can drift; the suites test the API, the drills test the page.

## UI with no working backend

| UI | Problem |
|---|---|
| "Push to Shopify" on a dead-lettered order (C9) | The page says "Fix the cause in Shopify, then use Push to Shopify" (`orders/[id]/page.js:90`) and `pushAnswer` says "try again" (`order-view.js:124`), but the backend refuses at 5 attempts for ever (`shopify-push.js:223`). |
| Returns dialog copy "The shopper is told to send the items back" and "The shopper sees the rejection and your note" (`ReturnsList.js:42-44`) | No message is sent; the shopper sees only a status chip when they next open their account (`components/account/ReturnRequest.js`). It is unverified whether the note is shown there. |
| "Pause" on a subscription (C20) | There is no store-side resume and no end date; the screen offers no way back. |
| Reviews screen when the Reviews app is not installed | The nav item and page work (`reviewsActive` is not checked by the admin), but nothing creates reviews, so the screen is empty for ever with the copy "New reviews from buyers land here first". |
| Orders-list "Returns" count badge | Counts open requests among the newest 50 only (`orders/page.js:36,51`). |
| Cancel dialog "Razorpay refund id" | The value is checked for shape only; nothing confirms the refund exists, matches the amount, or belongs to this order. |

---

## Enterprise gaps, ranked

1. **No refund, cancel-and-refund, partial refund or return-refund action.** Every refund is manual in Razorpay and Shopify, the pasted refund id is unchecked, and Razorpay refund events are ignored. (C11, C12, C14)
2. **No order management beyond view, push and cancel:** no edit (items, address, shipping), no notes or tags, no fulfilment or shipment creation, no invoices or GST documents, no packing slips, no mark-COD-collected, no RTO state. (C4, C6, C17)
3. **No customer list or profile and no segments.** The data exists (accounts, subscriptions, reviews, returns) and nothing shows it; no customer notes, tags, LTV or repeat rate. (C40)
4. **Shopper communication is thin:** no order confirmation, shipped, delivered, cancelled, refund or return-decision email; no editable email templates; WhatsApp only for placed, shipped, delivered and only when connected. No merchant "new order" alert. (Notifications table, C34, C35)
5. **List and reporting tooling:** no date filters, saved views, bulk actions, CSV export of orders, customers or subscriptions, no custom ranges, no scheduled reports, no comparison periods, no revenue by product, channel or payment; analytics are consented-event samples. (C1, C2, C26, C30-C32)
6. **Failure handling for money and sync:** a dead Shopify push cannot be retried, no abandoned `pending_payment` cleanup, no payment-link resend, no merchant alert on a push failure. (C9, C15, C16)
7. **Subscriptions are reminders, not billing:** no auto-charge, no store-side resume, skip or change, no MRR or churn view, no notification of a store-side pause or cancel. (C20, C21)
8. **Reviews:** no import, no photos, no edit or delete, no auto-approve rules, no paging past 50, no reviewer notification. (C22-C25)
9. **Privacy:** read-only panel, no merchant-initiated erase or export, data requests stay manual, request rows keep the person's contact details. (C36-C38)
10. **Audit and roles:** no order-level "who did it" on the timeline, no finer split between cancelling and refunding, staff cannot see push errors' raw text but can pause and cancel subscriptions without a second approval.

---

## Possible defects

Each is code-read unless noted; none was run. Severity is a guess for triage.

- **D1 (high). A dead-lettered Shopify push can never be retried.** `pushOrderToShopify` returns `{dead:true}` whenever `sync_attempts >= 5` (`lib/shopify-push.js:223-224`), the sweep skips it (:369-372), and no code resets `sync_attempts` (a repository search for writes finds only the increment, `lib/orders.js:494-496`). The order page and the toast still tell the owner to fix the cause and push again (`orders/[id]/page.js:90`, `order-view.js:124`). A paid order with a bad address stays unsynced until someone edits the database. Related: after a `RECONCILE_MISMATCH` the Shopify gid is saved (:256) and every retry adopts the same order and mismatches again until it dies (D2).
- **D2 (medium).** A total mismatch cannot be corrected from the console (no way to accept the Shopify total, cancel the Shopify order, or re-price), so it always ends dead (D1).
- **D3 (medium). Returns list and open-count capped at 50 rows.** `listReturns({})` defaults to 50 (`lib/returns.js:98`); the Orders page uses it for the badge and the tab (`orders/page.js:36,51`), with no paging. Older open requests become invisible once 50 newer ones exist, and the badge undercounts (the dashboard counts correctly, `dashboard.js:108`).
- **D4 (low). `decideReturn` has no compare-and-set.** It reads the status, checks it, then updates by id only (`lib/returns.js:114-123`), so two staff members acting together can approve and reject the same request; the last write wins and both are audited.
- **D5 (medium). Return decisions and store-side cancellations tell the shopper nothing.** Copy in `ReturnsList.js:42-44` says the shopper is told; no `notify` exists in `decideReturn` (`lib/returns.js:112-126`). The same holds for a store-side order cancel and a store-side subscription pause or cancel.
- **D6 (medium). Reconcile is not atomic.** It deletes `order_refunds` and `order_fulfillments` and inserts the new rows one statement at a time (`lib/order-projection.js:102-105`); a crash between them leaves an order with no refunds until the next reconcile, and two reconciles for one order at once (two webhooks) can collide on the refund primary key. The `updatedAt` watermark is checked only at the start.
- **D7 (medium). A pasted refund id is trusted.** Any string matching `rfnd_[A-Za-z0-9]{8,}` unlocks the cancel of a captured order (`order-view.js:111`, `lib/order-cancel.js:29`); there is no check with Razorpay, no amount check, no check that one id is not reused on another order. A cancel with a refund id also leaves `refunded_total` and `financial_status` unset (`order-cancel.js:67-75`).
- **D8 (low). Net sales can be understated.** `salesRollup` subtracts every refund by refund date but counts only orders whose status is a sale status (`lib/reporting.js:28,57-65`); an order that was refunded in Shopify and then cancelled (or refunded in a window after its order left the window) is not in gross but its refund is in refunds.
- **D9 (medium). COD collection and Shopify "paid" are not mirrored.** `cod_pending` never reaches a paid state (`lib/orders.js:51`); `payment_status` stays `cod`; Shopify topics `ORDERS_PAID` and `ORDERS_UPDATED` are not subscribed (`lib/platform/shopify-webhooks.js:82-96`), so marking a COD order paid in Shopify does not reach Storeasy until a refund, fulfilment or cancel webhook triggers a reconcile (and reconcile does not copy `payment_status`). COD orders are counted as sales when placed, returned-to-origin COD orders are never netted out, and the dashboard cannot show cash collected.
- **D10 (medium). A store-side subscription pause has no end.** `merchantAction("pause")` passes no date (`lib/subscriptions/actions.js:146`) and only shoppers can resume (`SHOPPER = {skip, pause, resume, ...}`, :126; no merchant resume). The sheet says "Paused until resumed" (`SubscriptionDetail.js:80`). The shopper is not told.
- **D11 (low). Silent list caps with no paging:** reviews 50 (`lib/reviews/moderate.js:41,53`), subscriptions 100 and cycles 50 (`lib/subscriptions/store.js:190,205`), returns 50, privacy requests 50, notifications 20. The review tab counts show the true totals, so the screen can say "Pending 80" and list 50.
- **D12 (medium). Erasure leaves personal data.** `privacy_requests` stores the email and phone of the person (`lib/privacy.js:29-46`) and `completeRequest` only changes status and notes (:48-54); `return_requests.reason` and `contact_messages` (name, email, message) are not touched by `redactCustomer`. A `customers/redact` therefore does not fully erase.
- **D13 (low). `redactCustomer` reads every unredacted order** into memory and filters in JavaScript (`lib/privacy.js:73-84`); it scales with store size and runs inside a webhook job.
- **D14 (low). Analytics samples are silent.** Search terms read 1,000 events, campaigns 2,000, devices 5,000 (`lib/reporting.js:282,304,325`) with no "truncated" flag; top products reads 500 orders and does flag it (:245-246). Top-product revenue ignores refunds.
- **D15 (low). Order search treats `%` and `_` as wildcards** and uses `LIKE` over email and phone (`lib/admin/orders.js:41-47`); index coverage for those columns was not checked.
- **D16 (low). Dashboard "Last N days" window is a rolling 24-hour multiple**, `since = now - N*24h` (`lib/reporting.js:46`), while the series is N calendar days in the store's zone (`dashboard.js:44-49`); the oldest day can be partial and the card can disagree with the sum of the series by a few orders. The sales query also has no row limit.
- **D17 (medium). No expiry of `pending_payment` orders.** No job closes or cancels them (searching `lib`/`app` finds none; `docs/orders.md` lists it as open). A payment captured days later still pays an old order, and the Pending payment tab and its count only grow.
- **D18 (low). Review-invite emails are sent as consent class "transactional"** (`lib/plugins/first-party/reviews/sweep.js:76`) although they ask for a review; an opt-out link exists, but the class bypasses the marketing-consent rule that `notify` enforces for marketing mail.
- **D19 (low). Refunds made only in Razorpay are invisible.** The webhook ignores every event except `payment.captured` (`app/api/razorpay/webhook/route.js:52`), and the mirror reads Shopify only; a refund made in the Razorpay dashboard without a Shopify refund never appears, and the dashboard refund row only catches the reverse mismatch.
- **D20 (low). Insights audit and idempotency.** Generate, dismiss, restore and apply are all audited as `storefront.write` (`app/api/admin/insights/route.js:34,41,47`), so the trail cannot tell them apart; `applyInsightDraft` does not refuse an already-applied insight (`lib/ai/insights.js:268-285`); `setInsightStatus` does not check that the id exists (:256-258).
- **D21 (low). Subscriptions list does pricing work on every load.** `renewalFigures` prices every live row (`lib/subscriptions/console.js:32-34`, `renewal.js:30-50`) for up to 100 rows per page view.
- **D22 (low). No cleanup of the "late payment" flag.** It stays on the order for ever, with no "refunded" acknowledgement (C8), and does not appear in the dashboard queue.
- **D23 (info). Docs.** `docs/orders.md` still names `scripts/cancel-order.js` and `pnpm order:cancel` as the cancel route in places and "BL-" ids; the console now cancels (S51). `docs/refunds.md` sections A to C describe the CLI as the route and do not mention the console dialog. Not a code defect.


---

## D. Access, settings and setup

Store admin (`/admin`), merchant side: sign-in and recovery, invites, the console shell, onboarding, every Settings tab, Team, Billing, Integrations and the support-access card. Traced from code at commit `9bcea6a1` (version 1.2.2) by a read-only pass. Paths are relative to the repo root.

**Nothing here was run.** Every status says how it was checked: `code-read`, `suite` (a named unit suite covers it) or `drill` (a named browser drill covers it). "Suite" and "drill" mean the suite or drill is written to cover the behaviour; I read them, I did not run them. See `docs/atlas/README.md` for the template and the status words.

Contents: [Facts](#facts-that-apply-everywhere) · [Permission matrix](#permission-matrix) · [Navigation per role](#navigation-per-role) · [Records D1–D51](#records) · [Every page and route](#every-page-and-route-in-this-area) · [Routes with no UI caller](#routes-with-no-ui-caller) · [UI with no working backend](#ui-with-no-working-backend) · [Enterprise gaps](#enterprise-gaps-ranked) · [Possible defects](#possible-defects-to-verify) · [Audit rows this area writes](#audit-rows-this-area-writes)

---

### Facts that apply everywhere

- **Roles** are `owner ⊇ admin ⊇ staff ⊇ support`, one per membership (`memberships.role`), per store. The role is read fresh from the control plane on every request (`lib/platform/sessions.js:116-127`), so a role change or removal bites on the next click, open tabs included. There are no custom roles.
- **One gate on APIs:** `requireAdmin(request, action)` (`lib/admin-auth.js:153-186`).
  - Any write action, and any mutating method even under a `.read` action, gets the same-origin check first (403 `Cross-origin request rejected`; `lib/admin-auth.js:144-151`, `lib/platform/authz.js:40`).
  - Then, in order: a live merchant session with a membership on THIS store; the bootstrap (shared password) cookie, acting as `owner`; an operator under an open support grant, acting as `support`; else 401.
  - A signed-in role that lacks the action gets 403 `Your role (<role>) can't do that`; a support-grant operator gets 403 `Support access is read-only`.
- **The store comes from the request host**, never from a URL or body (`tenantHandler`, `lib/tenant-request`); `currentTenant()` is the only store any route here touches.
- **One gate on pages:** each page calls `adminActor()` (`lib/admin-auth.js:130-136`), redirects to `/admin/login` when nobody is signed in, and renders `NoAccess` (`components/admin/settings/NoAccess.js`) for a role without the page's action. The `(authed)` layout also redirects when there is no actor (`app/(console)/admin/(authed)/layout.js:45-46`). Support-grant operators reach the same pages as `support`.
- **Merchant session:** a 7-day absolute lifetime, no sliding renewal, no idle timeout (`lib/platform/sessions.js:14`). Cookie `_admin` (httpOnly, SameSite=Lax, Secure in production). Token stored as SHA-256 (`sessions.token_hash`). A password change revokes every session of that user (`lib/platform/identity.js:94-100`).
- **Bootstrap mode:** while a store has no member users, the store's shared password (`tenants.secrets.admin_password`) still signs in as `owner` (`lib/admin-auth.js:63-82`, `app/api/admin/login/route.js:76-90`). The first membership switches it off. A lookup failure denies, it never re-opens the bootstrap (`admin-auth.js:77-81`). Legacy mode (no `PLATFORM_DB_URL`) uses a derived token.
- **Audit is best effort.** `audit()` swallows write failures unless `strict` is passed (`lib/platform/audit.js:47-67`); no route in this area passes `strict`. Diffs are redacted for key names matching `password|secret|token|key|credential|authorization` and capped at 2 KB (`audit.js:17-33`).
- **Settings are live on save.** `PUT /api/admin/settings` patches the control-plane tenant row (`patchTenant`, `lib/platform/control.js:198`); the storefront uses it "within a minute" (30 s host cache). There is no draft, no publish step, no version history and no conflict check on settings. Two admins on different tabs do not overwrite each other (each tab sends only its own section; `components/admin/settings/SaveBar.js:11-17`); two on the same tab are last-writer-wins per key.
- **Secrets are write-only.** `settingsView` returns `has_*` flags only (`lib/admin/settings.js:44-47,56-61`); a blank secret field keeps the stored value (`:310-311,323-324`). Secrets are stored encrypted in `tenants.secrets_enc`.
- **The `_default` store** (environment config, no control-plane row) is read-only here: `PUT /api/admin/settings` answers 409, Team, Domains and Billing answer "needs the platform control plane", onboarding shows one sentence.
- **Env-gated parts:** everything account-based needs `PLATFORM_DB_URL`; invite and reset mail need `RESEND_API_KEY` and `MAIL_FROM` (without them the invite link is shown for copying and a reset link is logged as sent but nothing is delivered); paid plans need `PLATFORM_RAZORPAY_*`; SMS codes need an SMS provider; the founder's Shopify connect needs the store's Shopify app (client id and secret), which only Storeasy's team sets up.
- **Not mine, but called by my screens:** `/api/admin/documents` (the publish flow in the Open-store dialog), `/api/admin/media` (the Brand step's logo picker), `/api/admin/refs`, `/api/admin/support-entry` (platform side of support access). Covered by the other atlas sections.

---

### Permission matrix

From `lib/platform/authz.js:19-22` (role sets) and `:37` (`roleAllows`). Support = `SUPPORT` (line 19); Staff = Support + 6 writes (line 20); Admin = Staff + 11 (line 21); Owner = Admin + `team.owner` (line 22). Generated by calling `roleAllows` for each string in `ACTIONS` (`:35`).

| Action | owner | admin | staff | support |
|---|---|---|---|---|
| `offers.read` | yes | yes | yes | yes |
| `orders.read` | yes | yes | yes | yes |
| `storefront.read` | yes | yes | yes | yes |
| `upsells.read` | yes | yes | yes | yes |
| `apps.read` | yes | yes | yes | yes |
| `reviews.read` | yes | yes | yes | yes |
| `subscriptions.read` | yes | yes | yes | yes |
| `offers.write` | yes | yes | yes | - |
| `storefront.write` | yes | yes | yes | - |
| `upsells.write` | yes | yes | yes | - |
| `returns.decide` | yes | yes | yes | - |
| `reviews.moderate` | yes | yes | yes | - |
| `subscriptions.manage` | yes | yes | yes | - |
| `orders.push` | yes | yes | - | - |
| `orders.cancel` | yes | yes | - | - |
| `storefront.publish` | yes | yes | - | - |
| `sync.run` | yes | yes | - | - |
| `settings.read` | yes | yes | - | - |
| `settings.write` | yes | yes | - | - |
| `audit.read` | yes | yes | - | - |
| `team.manage` | yes | yes | - | - |
| `apps.manage` | yes | yes | - | - |
| `themes.manage` | yes | yes | - | - |
| `team.owner` | yes | - | - | - |

Reading the matrix:

- **There are only three real tiers for settings:** owner and admin hold every settings, audit, team (except `team.owner`), sync and billing action; staff and support hold none of them. `settings.read` and `settings.write` are held by the same roles, so a "read-only settings" role does not exist.
- **Owner vs admin differ only in `team.owner`.** Admin can do everything an owner can, including changing payment keys, disconnecting integrations, buying plans and inviting other admins. Only an owner can grant or change owner, revoke an owner invite, or transfer ownership.
- **`APP_PERMISSIONS`** (`authz.js:45-49`) is the plugin scope list (storefront, offers, orders reads); not used by this area.
- **Action asked per route** (what each route in this area calls `requireAdmin` with):

| Route and method | Action | Roles that pass |
|---|---|---|
| `GET /api/admin/team` | `team.manage` (`team/route.js:64`) | owner, admin |
| `POST /api/admin/team` invite / role / remove / revoke-invite | `team.manage` (`:78`), plus owner checks inside | owner, admin |
| `POST /api/admin/team` with `role:"owner"` or `action:"transfer"` | `team.owner` (`:77-78`) | owner |
| `GET/PUT /api/admin/settings` | `settings.read` (`:34`) / `settings.write` (`:41`) | owner, admin |
| `GET/POST /api/admin/domains` | `settings.read` (`:33`) / `settings.write` (`:43`) | owner, admin |
| `GET /api/admin/audit` | `audit.read` (`:42`) | owner, admin |
| `GET/POST /api/admin/billing` | `settings.read` (`:21`) / `settings.write` (`:27`) | owner, admin |
| `GET /api/admin/integrations`, POST `test` | `settings.read` (`:18`, `:26`) | owner, admin |
| POST `/api/admin/integrations` `revoke` | `settings.write` (`:26`) | owner, admin |
| `GET /api/admin/onboarding` | `storefront.read` (`:19`) | all four |
| `POST /api/admin/onboarding` | `settings.write` (`:31`) | owner, admin |
| `POST /api/admin/shopify/connect`, `GET .../callback` | `settings.write` (`:25`, `:51`) | owner, admin |
| `GET /api/admin/stores` | `storefront.read` (`:14`) | all four |
| `GET /api/admin/help`, `GET /api/admin/privacy` | `settings.read` (`help:30`, `privacy:16`) | owner, admin |
| `GET /api/admin/support-access` | `audit.read` (`:19`) | owner, admin |
| `POST /api/admin/support-access` | `team.manage` (`:26`) | owner, admin |
| `GET /api/admin/sync` | `storefront.read` (`:31`) | all four |
| `POST /api/admin/sync` | `sync.run` (`:41`) | owner, admin |
| `GET /api/admin/first-run`, `GET /api/admin/brand-step` | `storefront.read` | all four |
| `POST /api/admin/first-run`, `POST /api/admin/brand-step`, `POST /api/admin/policy-start` | `storefront.write` (`first-run:44`, `brand-step:51`, `policy-start:35`) | owner, admin, staff |
| `login`, `logout`, `recover`, `reset`, `accept-invite`, `handoff`, `maintenance-pass` | none (exempt; each has its own proof: password, token, or session) | anyone |

The route table in `scripts/support/admin-routes.js` carries one row per route × method × variant for the rows above (lines 74-78, 105-106, 114, 123-125, 139-140, 146, 150, 177-207, 214-221); `scripts/test-permissions.js` calls each as every role.

---

### Navigation per role

From `lib/admin/nav.js:16-67` (`NAV`) and `navFor(role)` (`:69`), run for each role. A hidden item is never sent to the browser. Hidden, not disabled.

| Group | Item | Needs | owner | admin | staff | support |
|---|---|---|---|---|---|---|
| Overview | Dashboard | `storefront.read` | yes | yes | yes | yes |
| Overview | Analytics | `orders.read` | yes | yes | yes | yes |
| Overview | Onboarding (badge `n/4` while closed) | `storefront.read` | yes | yes | yes | yes |
| Orders | Orders (badge: open returns) | `orders.read` | yes | yes | yes | yes |
| Orders | Reviews | `reviews.read` | yes | yes | yes | yes |
| Orders | Subscriptions | `subscriptions.read` | yes | yes | yes | yes |
| Catalog | Catalog | `storefront.read` | yes | yes | yes | yes |
| Catalog | Quizzes | `storefront.read` | yes | yes | yes | yes |
| Storefront | Studio (badge: unpublished changes) | `storefront.read` | yes | yes | yes | yes |
| Storefront | Media | `storefront.read` | yes | yes | yes | yes |
| Growth | Offers, Bundles | `offers.read` | yes | yes | yes | yes |
| Growth | Experiments, Insights, Copilot | `storefront.read` | yes | yes | yes | yes |
| Growth | Automations | `settings.read` | yes | yes | - | - |
| Store | Apps | `apps.read` | yes | yes | yes | yes |
| Store | Themes | `storefront.read` | yes | yes | yes | yes |
| Store | Integrations | `settings.read` | yes | yes | - | - |
| Store | Billing | `settings.read` | yes | yes | - | - |
| Store | Settings | `settings.read` | yes | yes | - | - |

- Owner and admin see 6 groups and 21 items; staff and support see 6 groups and 17 items (the same list). Staff and support have identical navigation; the only difference is what controls inside pages are enabled.
- **Team is not in the sidebar.** It is a tab under Settings (`lib/admin/settings-sections.js:35`), so staff and support never see it, and an owner finds it only inside Settings.
- **Settings tabs per role** (`SETTINGS_SECTIONS`, `settings-sections.js:23-36`, filtered by `roleAllows(role, section.action)`): owner and admin see all 11 (Details, Checkout and payments, Shipping, Markets, Domains and SEO, Tracking, Products from Shopify, Privacy, Audit log, Help, Team); staff and support see none (the layout returns the page's own no-access words; `settings/layout.js:20`).
- **Account menu** (`accountItems`, `nav.js:101-113`): name, email, role, a read-only note for support, Sign out. Nothing else.
- **Top bar:** store switcher, a "Read-only access" pill for support or "Platform support access · read-only" for an operator under a grant (`readOnlyLabel`, `nav.js:91-95`), account menu.
- **Badges** are computed server-side for visible items only, best effort (`(authed)/layout.js:23-41,50-57`): returns (open return requests), onboarding (`n/4`, only while the store is known to be closed), publish (unpublished changes).
- The onboarding route uses its own shell: no sidebar, a 56 px top bar, one 640 px column (`components/admin/shell/AdminShell.js`, `isOnboardingRoute`).

---

### Records

Template: Feature · Who · What it does · Backend · Frontend effect · States · Proof · Status · Gaps.

#### Access: sign-in, recovery, invites, sessions

##### D1. Merchant sign-in — `/admin/login`
- **Feature:** Sign in to the store's console. Page `app/(console)/admin/(auth)/login/page.js`, form `components/admin/auth/LoginForm.js`, frame `components/admin/auth/AuthFrame.js`, API `POST /api/admin/login` (`app/api/admin/login/route.js:30`).
- **Who:** anyone may try; no authz action. Only an active user with a membership on this store gets a session (`login/route.js:53-60`).
- **What it does:** email and password; a correct pair creates a session and goes to `/admin`. Leaving the email empty uses the store's shared "setup password", accepted only while the store has no member users (`LoginForm.js:35`, `login/route.js:76-90`). The form shows the server's words. "Forgot password?" is D2.
- **Backend:**
  - Same-origin check (`:31`); `rateLimitAsync` 5 requests a minute per IP (`:34`, Upstash if configured, else per instance).
  - Throttle: `loginThrottle` on `login:<email>` and `login-ip:<ip>`, 10 attempts per 15 minutes each, counted before the password is checked and cleared on success (`:44-52,68`; `lib/platform/identity.js:502-516`). Blocked answers 429.
  - `findUserByEmail`, `verifyPassword` (scrypt N=16384; a dummy hash keeps the timing the same for unknown emails, `:28,54`), `membershipRole`, `createSession` (kind `merchant`, ip, user agent) (`lib/platform/sessions.js:37`).
  - Reads `users`, `memberships`; writes `sessions`, `login_limits`; audit `auth.login {method:"session"}` (`:70`) or `{method:"bootstrap"}` (`:87`). Failures are only logged (`slog admin_login_failed`), never audited.
  - Bootstrap sets a derived-token cookie for 7 days.
- **Frontend effect:** the shell and `/admin` redirect (to onboarding while the store is closed, else dashboard; D10). Nothing changes on the storefront.
- **States:** busy spinner; 401 "Wrong email or password" (the same words for no user, wrong password, or no membership); 401 "Sign in with your email and password" once the store has members and no email was sent; 429 "Too many attempts"; 503 when no admin password exists; "We couldn't reach your store". Incident notices show above the card (D15). Signed-in users are not redirected away from the login page.
- **Proof:** `test:permissions` (the exempt-route rules, `scripts/test-permissions.js:214-236`), `test:identity` (scrypt, sessions, bootstrap, throttle), `test:logout-preview`; `drill:shell` signs the owner in through the real form, `drill:team` and `drill:settings` sign in as each role.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no SSO (SAML, OIDC, Google, Microsoft); no 2FA or passkeys for merchants (TOTP exists for operators only, `identity.js:287-367`; the login route never checks it); no "remember this device"; no deep-link return (the form always goes to `/admin`, `LoginForm.js:38`; the layout redirect carries no `next`); failed logins are not audited or visible to the owner; no new-device email; no password-strength meter beyond 8 characters; lockout is per email regardless of IP, so anyone can lock a known owner out for 15 minutes (defect 5).

##### D2. Forgot password — "Forgot password?" on the sign-in card
- **Feature:** request a reset link. `components/admin/auth/LoginForm.js:47-62`, `POST /api/admin/recover` (`app/api/admin/recover/route.js:19`).
- **Who:** anyone. A link is mailed only when the account is active and either has a membership here or holds a live invite to this store (`:37`).
- **What it does:** takes the email typed in the form (it asks for the email first, `LoginForm.js:48-51`); answers the same generic words whether or not the account exists ("If that account exists, a reset link is on its way."). A valid account gets a 1-hour single-use link to `/admin/reset?token=…`.
- **Backend:** same-origin; `rateLimit` 3 per window per IP (in memory, per instance, `:23`); `loginThrottle("recover:<email>", limit 3)` (`:31`, a blocked request quietly returns the generic body); `createInvite({kind:"reset", ttlMs 1 h})` writes `invitations` (token stored hashed); `sendMail` (`lib/mail.js`). The link host comes from the request `Host` header (`:44`). Needs the control plane (503 otherwise).
- **Frontend effect:** a notice under the form. Nothing else.
- **States:** busy; notice; "Enter your email first" when empty; 400 "Email required"; 503 on a store with no control plane. Without mail configured nothing is delivered but the page still says a link is on its way.
- **Proof:** `test:permissions` (cross-origin 403, `{}` 400, unknown email gets the generic 200, `test-permissions.js:395-400`); `test:identity` (the reset token primitives). No test covers the mail text or the link, and no drill covers recovery.
- **Status:** Working. Verified: suite (generic answer and the token only); the mailed link: code-read.
- **Gaps:** no recovery by phone or backup codes; no admin-initiated reset for a locked-out member (an owner cannot send one from Team); earlier reset links stay live when a new one is requested; no notification that a reset was requested.

##### D3. Reset password — `/admin/reset?token=…`
- **Feature:** choose a new password. Page `app/(console)/admin/(auth)/reset/page.js`, form `components/admin/auth/ResetForm.js`, API `POST /api/admin/reset` (`app/api/admin/reset/route.js:14`).
- **Who:** anyone holding a live reset token.
- **What it does:** two password fields; checks length and match in the browser; on success shows "Password updated", says every other session is signed out, and goes to `/admin/login` after 1.2 s. A page with no token says the link is incomplete.
- **Backend:** same-origin; `rateLimit` 5 per window; `acceptReset` (`lib/platform/identity.js:484-499`) consumes the token in one `UPDATE … RETURNING`, then `setUserPassword` writes `users.password_hash` and `revokeUserSessions` ends every session. Audit `auth.password_reset`. The token is not bound to a store: a link minted here works on any store host.
- **Frontend effect:** all the user's sessions on every store end; the old password stops working.
- **States:** busy; 400 "invalid, expired, or already used"; "Passwords don't match"; "Password must be at least 8 characters"; offline words. Does not sign the person in.
- **Proof:** `test:identity` ("reset: sets the new password and revokes every session; single-use", `test-identity.js:250`), `test:permissions` (token route rules, `:379`). No drill.
- **Status:** Working. Verified: suite.
- **Gaps:** the route checks only `length >= 8` (`reset/route.js:22`); invites use the stricter `passwordProblem` (8-200 characters, not the email, `identity.js:53-60`), so a reset can set a password equal to the email or 10 000 characters long (defect 4). The throttle on the account is not cleared. No breach-password check, no history.

##### D4. Accept an invitation — `/admin/accept-invite?token=…`
- **Feature:** join a store from an invite link. Page `app/(console)/admin/(invite)/accept-invite/page.js`, form `components/admin/auth/AcceptInviteForm.js`, API `GET` and `POST /api/admin/accept-invite` (`route.js:28`, `:50`).
- **Who:** anyone with a live invite for THIS store (tenant checked inside the SQL, `identity.js:403-413,418-425`). An existing session is never used: the membership goes only to the invite's own email.
- **What it does:** the page first peeks at the invite (GET never spends it) and shows the store and the invited email. A new person chooses a name and a password (live rule list, show/hide toggle); an existing Storeasy account enters its current password. On success the person is signed in and sent to `/admin` (a new owner lands in onboarding).
- **Backend:**
  - GET: `rateLimit` 20; `peekInvite` returns email, `existingAccount`, store name (`identity.js:435`).
  - POST: same-origin; `rateLimit` 5; `acceptInvite` (`identity.js:455-482`). An existing account shares the sign-in lockout, must be active, must prove its password BEFORE the token is spent (a wrong password leaves the invite usable), and a member already at or above the invite's role gets 409 `ALREADY_MEMBER` with the token spent. A new account is created with the email marked verified. The membership write only adds or raises a role, never lowers (`addInviteMembership`, `:214-228`).
  - Writes `users`, `memberships`, `invitations.accepted_at`, `sessions`; audit `team.invite_accepted {role, existingAccount}`.
- **Frontend effect:** the member appears in Team (D40) and gets the role's navigation on the next load.
- **States:** reading (skeleton), unusable (invalid, expired, used), new, existing; 429 "Too many tries"; 403 account turned off; 400 `WRONG_PASSWORD`; 409 `ALREADY_MEMBER`; offline words ("Your invitation still works"); a link with no token is an "incomplete" card; database failures are 5xx, never 4xx.
- **Proof:** `test:team` (accept, raise-only, expiry on role change), `test:permissions`, `test:identity`; `drill:team` accepts a link in a second browser context. Phase 1 line 9 cases are in `test:team`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no domain allow-list or SSO-enforced joining; invites last a fixed 7 days (not configurable); a new account's email is trusted as verified on the strength of the link alone; no invite-to-multiple-stores; no accept-by-existing-session shortcut (an existing user must retype their password).

##### D5. Signup handoff sign-in — `/admin/handoff#t=…`
- **Feature:** the new founder's first sign-in. Page `app/(console)/admin/(handoff)/handoff/page.js`, component `components/admin/HandoffSignIn.js`, API `POST /api/admin/handoff` (`app/api/admin/handoff/route.js:28`).
- **Who:** anyone holding a single-use handoff token minted for THIS store's host (`consumeInvite(token, {kind:"handoff", tenantId})`, `:36`). The owner of the new store must be an active member (`:38-40`).
- **What it does:** reads the token from the URL fragment, removes it from the address bar and history at once (`HandoffSignIn.js:47-53`), posts it, and goes to `/admin/onboarding`. Never uses an existing session.
- **Backend:** same-origin; `rateLimitAsync` 10; format check `/^[0-9a-f]{16,128}$/`; `consumeInvite` (one conditional UPDATE; a token for another store is refused unspent); `findUserByEmail`, `membershipRole`, `createSession`; audit `auth.login {method:"handoff"}`. The token is minted by the signup flow (`lib/platform/signup.js`, platform atlas 3.3).
- **Frontend effect:** the founder is signed in as owner and sees the Welcome card.
- **States:** working ("Signing you in…"); refused (expired, used, wrong store; offers email and password sign-in); offline or 5xx or 429 (offers "Try again"); missing code.
- **Proof:** `test:signup-provision` (handoff tokens, one live at a time), `test:permissions` (token route rules); `drill:signup` and `drill:shell` use the handoff.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the page has no copy telling the founder to set a recovery method; the founder's password was chosen at signup, so there is no second factor.

##### D6. Self-serve signup (founder side) — `/signup` on the marketing host
- **Feature:** `app/(console)/signup/page.js`, `components/admin/signup/SignupFlow.js`, `/api/signup*`. Fully traced in `docs/atlas/platform.md` section 3.3; only the admin-facing pieces are noted here.
- **Who:** anonymous founders; gated by `ff_self-signup`, the marketing host, configured mail and `SIGNUP_STORE_DOMAIN`.
- **What it does:** form (name, email, password, store name, store address with a live availability check), a 6-digit email code, a progress screen (four provisioning steps polled every 1.5 s), then the handoff in D5. States: form, code, working, failed (`retry_exhausted | needs_operator | lapsed`), done, closed.
- **Backend / Proof / Status / Gaps:** see platform.md 3.3. `test:signup`, `test:signup-provision`, `drill:signup`.
- **Status:** Working. Verified: suite, drill (by reference to platform.md; not re-traced).

##### D7. Sign out — Account menu → Sign out
- **Feature:** `components/admin/shell/AccountMenu.js:34-38`, `POST /api/admin/logout` (`app/api/admin/logout/route.js:37`, `allowUnresolved`).
- **Who:** anyone; no action. Same-origin checked (`:39`).
- **What it does:** ends this browser's session on this store and goes to `/admin/login`. Also ends the person's preview sessions on this store on every device, and an operator's support session on this host.
- **Backend:** `endPreviewsAtLogout` (revokes this actor's `preview_sessions`; a failure is logged and the sign-out goes on), `revokeSessionByToken` for `_admin` and `__Host-support`; clears `_admin`, `__Host-support`, `_preview` and the maintenance-pass cookie. Not audited.
- **Frontend effect:** the dashboard redirects to sign-in; the studio preview cookie is gone.
- **States:** "Signing out…" (disabled); a network failure is swallowed and the page still navigates (the server session then stays live).
- **Proof:** `test:logout-preview` (revocation, cookies, legacy and documents stores), `test:support-access` (support session ends); `drill:shell` (Sign out lands on `/admin/login`).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no "sign out of all devices"; no session list (D8); logouts are not audited; a failed request leaves the session alive while the UI says signed out.

##### D8. Sessions (no screen)
- **Feature:** session lifecycle: `lib/platform/sessions.js`, `lib/admin-auth.js`. There is no UI.
- **Who:** every request.
- **What it does:** merchant sessions last 7 days from sign-in (`sessions.expires_at`), are checked on every request (`verifySession`, `:66-89`: token hash, kind, not revoked, not expired, user active), are bound to a membership on the requested store, and die on: logout, password change, user disabled (`setUserStatus` revokes, `identity.js:102-109`), membership removed. Expired rows are pruned 30 days late whenever a session is created (`:48-54`).
- **Backend:** `sessions` rows hold ip and user agent; nothing reads them for merchants.
- **Frontend effect:** none visible.
- **States:** n/a.
- **Proof:** `test:identity` (revocable sessions), `test:authz` (instant revocation), `test:support-access`.
- **Status:** Partial. Verified: suite. The records exist but no screen lists or revokes them.
- **Gaps:** no active sessions list with device, place and last-seen; no revoke one or all; no idle timeout or sliding renewal; no admin ability to force-sign-out a member (removing the member does end access, but disabling a user is operator-only); no policy settings (session length, require re-auth for sensitive actions such as transfer or key rotation).

##### D9. Maintenance sign-in pass — `GET /api/admin/maintenance-pass`
- **Feature:** the storefront's branded maintenance page links here (`app/(storefront)/layout.js`); route `app/api/admin/maintenance-pass/route.js:14`.
- **Who:** anyone; only a verified console session also gets the pass.
- **What it does:** redirects everyone to `/admin/login`; a signed-in staff session also gets a signed 15-minute cookie that lifts the maintenance curtain for that browser. Grants no console access; checkout stays closed.
- **Backend:** `issueMaintenancePass` (`lib/maintenance.js:122-126`) needs `passSecret()` and a staff session.
- **Frontend effect:** team members can see the live storefront during an operator's maintenance window.
- **States:** none to show; anonymous visitors get no cookie.
- **Proof:** `test:maintenance`, `test:permissions`, `drill-maintenance-edge`.
- **Status:** Working. Verified: suite.
- **Gaps:** none beyond the platform's maintenance feature.

##### D10. Console entry redirect — `/admin`
- **Feature:** `app/(console)/admin/(authed)/page.js:12`.
- **Who:** any signed-in role (the `(authed)` layout gate).
- **What it does:** a store that is not open yet goes to `/admin/onboarding`; an open store or the `_default` store goes to `/admin/dashboard`; a failed read of the live release goes to the dashboard (it never guesses the store is closed).
- **Backend:** `liveOpen()` reads `release_state.live_release_id` (`lib/onboarding/service.js:46-49`).
- **Frontend effect:** every sign-in, accept-invite and handoff lands here.
- **States:** none (a redirect).
- **Proof:** `test:onboarding` (redirect rules), `test:console-shell`; `drill:shell` ("/admin lands on /admin/onboarding" for a closed store).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** none.

#### Console shell

##### D11. Console shell and sign-in gate (every `/admin/**` screen)
- **Feature:** `app/(console)/admin/(authed)/layout.js`, `components/admin/shell/AdminShell.js`, `loading.js`, `error.js`.
- **Who:** any signed-in actor (merchant member, bootstrap, operator under a grant); signed out is redirected to `/admin/login` (`layout.js:45-46`).
- **What it does:** one frame for every screen: a collapsible sidebar (state in the `sidebar_state` cookie, ⌘/Ctrl+B), a 56 px sticky top bar (store switcher, read-only pill, account menu), a skip link, content capped at 1200 px, notices above the page. Onboarding gets a no-sidebar shell with a 640 px column. The Studio's editor route is full-bleed (`isEditorRoute`). On phones the sidebar is a sheet and focus returns to the toggle when it closes.
- **Backend:** the layout reads, per request: `adminActor`, `navFor(role)`, badges for visible items, the member's `{name, email}` via `getUser` (merchants only), `listMyStores`, `siteName()`, `consoleNotices`. Each read is caught on its own, so a failure never breaks the console (`layout.js:50-68`).
- **Frontend effect:** the frame every other area renders into.
- **States:** loading skeleton (`loading.js`), error boundary with the shell kept, "This page hit an error. Nothing was saved." with Try again and a digest reference (`error.js`). A failed shell read falls back to store name "Store", no stores, no badges.
- **Proof:** `test:console-shell` (nav model, every page row, shell props), `drill:shell` (every role at 1280, 900 and 375 px: sidebar, sheet, focus, skip link, aria-current).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no breadcrumbs shell-wide (pages draw their own); no global search or command palette; no notification centre or inbox in the top bar; no help or docs menu (Help is a Settings tab); the sidebar cannot be reordered or customised; no dark mode or density setting; no admin language (English only).

##### D12. Sidebar navigation and badges
- **Feature:** `components/admin/shell/AdminNav.js`, `lib/admin/nav.js`. See [Navigation per role](#navigation-per-role).
- **Who:** items filtered by `roleAllows(role, item.action)` on the server (`nav.js:69-71`); each item's action is always a read.
- **What it does:** groups and links; the active item is the longest href prefix match (`activeItem`, `nav.js:78-87`); badges: open returns on Orders, `n/4` on Onboarding while closed, a dot on Studio for unpublished changes.
- **Backend:** badge counters in `(authed)/layout.js:23-41`: `listReturns({status:"requested"})`, `onboardingProgress()` (reads `sync_runs`, `products`, `release_state`, the design and, via `catalogSyncStatus`, the sync record), `publishingBadge()`. They run on EVERY console page render for every role that sees the item.
- **Frontend effect:** none outside the console.
- **States:** a failed badge read shows no badge. Empty groups are dropped.
- **Proof:** `test:console-shell` (every nav action is a read; every href has a page row; each role's list equals `navFor`); `drill:shell`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** Team is not in the sidebar (found only inside Settings); the Onboarding item stays for every role after the store is open (without a badge); the per-render onboarding read costs several queries on every page for every visitor (defect 16).

##### D13. Store switcher — top bar, and `GET /api/admin/stores`
- **Feature:** `components/admin/shell/StoreSwitcher.js`, `lib/admin/nav.js:124-133`, `lib/admin/stores.js:30`, route `app/api/admin/stores/route.js:13`.
- **Who:** any signed-in actor; `storefront.read` on the route (all four roles).
- **What it does:** lists the signed-in user's own active stores with their role in each, the current one ticked, plus "Open storefront" (new tab). Choosing another store navigates to that store's `/admin` on its own host; sessions are host-bound, so the other store asks for its own sign-in.
- **Backend:** `listMyStores(actor)` joins `memberships` and `tenants` (status `active`, name, `domains[0]`, `config.site_url` for a local port); returns `[]` for bootstrap and operator-support sessions, which then show only the current store. The route is not called by the screen: the layout calls `listMyStores` directly.
- **Frontend effect:** none.
- **States:** one store (still shown as a menu), operator support (current store only), a store with no domain is left out.
- **Proof:** `test:console-shell`; `drill:shell` (owner sees both stores with roles, choosing Annex requests the annex host's `/admin`); `test:permissions` for the route.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no cross-store single sign-on (each store needs its own sign-in because the cookie is host-only); no "create a store" or agency/organisation view; the store name shown is `tenants.name` in the switcher but `config.site.name` in the title (defect 7); no search when a user has many stores.

##### D14. Account menu — top bar avatar
- **Feature:** `components/admin/shell/AccountMenu.js`, `lib/admin/nav.js:101-113`.
- **Who:** any signed-in actor.
- **What it does:** shows name, email, "Role: Owner|Admin|Staff|Support", a read-only note for support, and Sign out (D7). A bootstrap session shows "Store setup login"; an operator under a grant shows "Operator <id>".
- **Backend:** `getUser(actor.id)` in the layout for name and email only.
- **Frontend effect:** none.
- **States:** busy ("Signing out…").
- **Proof:** `test:console-shell`; `drill:shell` (support's menu: name, email, role, note, Sign out the only action).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no profile page: a member cannot change their name, email or password, add a phone or avatar, or set notification preferences; no way to see which stores or sessions they have; no language or timezone preference. The only password change for a signed-in member is "Forgot password?" from the sign-in page after signing out.

##### D15. Console notices — banners above every page and the sign-in pages
- **Feature:** `components/admin/shell/ConsoleNotices.js`, `lib/admin/notices.js:18-33`; shown by `(authed)/layout.js:69`, `(auth)/layout.js`, `(invite)/layout.js`.
- **Who:** incidents: everyone including signed-out visitors on the sign-in and invite pages. The support-access banner: signed-in members only (never on the sign-in pages, `notices.js:12-15`).
- **What it does:** an info banner per open platform incident that has a public message (title and message; internal notes never); a warning banner "Platform support access is active" naming the operator, the end time (UTC) and the reason, saying it is read-only, and that an owner or admin can end it from Settings → Team.
- **Backend:** `activeSupportGrant`, `operatorName`, `openIncidentsFor` (best effort; a failure shows nothing).
- **Frontend effect:** this is the store-side face of an operator's incident or support grant.
- **States:** none shown when empty (no empty box).
- **Proof:** `test:flags-incidents`, `test:support-access`, `test:console-shell`, `test:settings-ui`; `drill:settings` (signed out with a grant open: no banner on `/admin/login`).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no per-store announcement or maintenance notice from the merchant's own team; no dismiss; no email or in-app history of past incidents.

##### D16. No-access page and read-only controls
- **Feature:** `components/admin/settings/NoAccess.js`, `lib/admin/settings-sections.js:48-61` (words), `components/kit/role-gate` (disabled controls with a reason).
- **Who:** shown to any role that lacks the page's action (staff, support on Settings, Billing, Integrations, Automations, Team; support on write controls everywhere).
- **What it does:** "Your role (<role>) can't open settings, integrations or billing; ask an owner or admin…" with a link to the dashboard. The page never reads the data for that role. Where a role can look but not act, the control is shown disabled with the reason (onboarding and the studio) or hidden (Team buttons, `mode="hide"`).
- **Backend:** every page checks `roleAllows` server-side before reading (`scripts/support/admin-pages.js` is the page → action table).
- **Frontend effect:** none outside the console.
- **States:** the no-access card; a read-only role also sees the top-bar pill.
- **Proof:** `test:support-reads` (every page as support and as the roles without `settings.read`: no data in the markup), `test:settings-ui`, `drill:settings` (staff and support see "Your role can't open settings" on every settings, integrations and billing URL and no settings nav), `drill:shell`, `drill:p6` (support reads every onboarding step).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no way for a merchant to see what each role can do (the team page shows one-line `ROLE_HELP` only, `components/admin/team/team-words.js:11-16`); no request-access flow ("ask an owner" is text, not a button).

#### Onboarding (the four founder steps)

##### D17. Onboarding page — `/admin/onboarding`
- **Feature:** `app/(console)/admin/(authed)/onboarding/page.js:30`, `components/admin/onboarding/{Onboarding,Welcome,StepList,StepPanels}.js`, API `GET /api/admin/onboarding` (`route.js:18`), model `lib/onboarding/steps.js:162` (`deriveSteps`), reads `lib/onboarding/service.js:56-92`.
- **Who:** `storefront.read` (all four roles). A role without `storefront.read` is sent to the dashboard (`page.js:34`; none exists today). Controls follow each action's own permission (table in `steps.js:82-91`): `sync.run`, `storefront.write`, `settings.write`, `storefront.publish`. A control a role cannot use is shown disabled with its reason (support: "Your role can look at this but not change it."; staff on admin-only items: "Only the owner or an admin can do this.").
- **What it does:** a Welcome card (store name, address, Closed/Open, signed-in email and verified flag) and four steps — Connect Shopify, Import products, Brand, Open your store — with a step list (rail from 1024 px, row below). Nothing is stored: each step's state (`done | in_progress | ready | blocked`) is worked out from live store facts on every read; an open store shows every step done. `?step=` opens a step; an unknown value is ignored. The page re-reads every 10 s only while an import runs, on window focus, and after any save.
- **Backend:** facts: `sync_runs`, `products`, `catalogSyncStatus`, `getCmsMode`, `storeDesign`, `documents` (`doc_home`), `release_state`, `openingReport` (only while closed), `tenants.config.onboarding` and Shopify connection flags (`connectFacts`). Presence flags only; the shop domain only for roles with `settings.read` (`steps.js:122`).
- **Frontend effect:** the store is closed to shoppers until step 4 is done (a closed storefront shows its private page). The nav badge `n/4` follows this model.
- **States:** supported false for the `_default` store ("This store is set up from its environment config…"); a read that fails is never "done" on a guess ("We couldn't check this just now. Reload this page", `steps.js:46`); the old editor mode gets its own words; offline re-reads keep what is on screen.
- **Proof:** `test:onboarding` (state table, facts on file databases, actions per role, resume rules), `test:console-shell`; `drill:p6` stage H (`scripts/drills/p6/onboarding.mjs`: landing step, resume, support reads every step), `drill:shell`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no skip or "do this later" for Connect and Import; no checklist after launch (no post-launch guide, no progress for tax, domain, payments or team); no videos or assisted setup; no founder-visible help beyond the Help tab; Connect needs Storeasy's team to prepare a Shopify app first (D18).

##### D18. Step 1: Connect Shopify (and the Shopify callback)
- **Feature:** `components/admin/onboarding/ConnectPanel.js`, `POST /api/admin/shopify/connect` (`app/api/admin/shopify/connect/route.js:24`), `GET /api/admin/shopify/callback` (`.../callback/route.js:49`), logic `lib/onboarding/connect.js`.
- **Who:** `settings.write` (owner, admin) on both routes. Everyone else sees the step read-only with Connect disabled and no shop address (`ConnectPanel.js`, `steps.js:122`). The callback answers a signed-out browser with a 401 page and staff or support with a 403 page, and exchanges nothing (`callback/route.js:51-58`).
- **What it does:** the founder enters the shop address (`?shop=x.myshopify.com` pre-fills but never submits); "Save address" stores it; once the store's Shopify app is set up, "Connect" sends the browser to Shopify's approval page; the callback validates and stores the token and queues the first sync. After connect, the address is locked ("Wrong store? Contact Storeasy support"). A broken link (app uninstalled, Shopify asked to reconnect, missing scopes) shows plain words and "Connect again".
- **Backend:**
  - `startFounderConnect` (`connect.js:78-105`): normalises the shop domain (`normalizeShopDomain`; custom domains refused with words), refuses another store's shop (`otherTenantHoldingShop`), `patchTenant({config:{shopify_store_domain}})`, audit `settings.write` resource `shopify:domain {from,to}`; when the app (client id and secret) is not set up it answers `appReady:false` and nothing else. Otherwise it builds the authorize URL from a signed state `{tenantId, adminCookie, nonce}` and sets the `_shopify_connect` nonce cookie (httpOnly, 10 minutes, scoped to the callback path).
  - `finishFounderConnect` (`:112-140`): checks, in order, the state (session, store, nonce, expiry), Shopify's `error`, the store's status, the app, the HMAC, the shop, another store holding the shop; only then `completeConnection` (exclusive; token exchange, scopes check, first sync queued) and audit `settings.write` resource `shopify:connection {shop, scopes, missing}`. The nonce cookie is cleared on every answer.
  - Writes `tenants.config` and `tenants.secrets_enc`; external service: Shopify OAuth. Never writes content to Shopify.
- **Frontend effect:** step 1 becomes done; step 2 starts (import queued). Integrations shows Shopify connected (D49).
- **States:** not locked (address form), app not ready ("Storeasy's team is preparing your connection"), locked, in-flight, `?connect_error=<code>` with plain words per code (denied and timeout as warnings), `?connected=1` banner on step 2; refusal pages are standalone HTML.
- **Proof:** `test:shopify-connect` (pure checks, the connect route as every role, every callback refusal with zero token calls), `test:shopify-boundary`; `drill:connect` (seven steps against a Shopify stand-in).
- **Status:** Partial. Verified: suite, drill. It works end to end, but only after an operator prepares the store's Shopify app (no self-serve), and there is no working way back after "Disconnect" (D50, defect 1).
- **Gaps:** not self-serve (operator-prepared app, `connectFacts.appReady`, `connect.js:53-67`); one Shopify store per Storeasy store; the shop address cannot be corrected by the founder once locked; no scope or permission explainer; no multi-location or multi-store connect; no health or webhook status here (it is on Integrations).

##### D19. Step 2: Import products
- **Feature:** `components/admin/onboarding/ImportStep.js`, `components/admin/SyncProgress.js`, `GET` and `POST /api/admin/sync` (`app/api/admin/sync/route.js:29`, `:39`), `lib/platform/sync-jobs.js`, view words `lib/admin/sync-view.js`.
- **Who:** read `storefront.read` (all four roles may watch); start or retry `sync.run` (owner, admin). The step's controls follow `gateAction("sync.run", role)`.
- **What it does:** starts a resumable, queued catalog sync from Shopify and shows live progress (four stages, counts over total, a progress bar, time left); lists products that could not come in (first few, then "Show all"); on failure offers Try again or Reconnect Shopify (selects step 1); a retry resumes a failed or stuck run. A search-only reindex is also on this route (`POST {searchOnly}`).
- **Backend:** `startCatalogSync({startedBy:"manual", retry, defer: after})` creates or joins a `sync_runs` row and runs a slice in `after()`; `catalogSyncProgress({nudge})` is a GET that, for a role that may run syncs, also gives a running sync its next slice after the response; the page polls every 3 s while the import runs, backs off to 15 s after 3 failed reads, stops when hidden. `rateLimit` 6 (in memory). Audit `sync.run {run, action}` on POST. Database failures answer 5xx with `infraResponse`; credential problems 409 with plain words.
- **Frontend effect:** products and collections appear in the Catalog and on the (closed) storefront preview; webhooks keep them fresh afterwards.
- **States:** blocked until connected; ready; running; retrying ("Shopify is busy", next try time, "Try now"); failed (401 "Reconnect Shopify"); complete with skips; complete with zero products ("Add products in Shopify, then bring them in again"); hidden tab (no polling); lost touch.
- **Proof:** `test:first-sync`, `test:sync-generations`, `test:onboarding`; `drill:p6` stage I (`import.mjs`: running, retrying, failed, complete with skips, hidden-tab polling).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no scheduled or automatic full re-sync control; no field mapping, product filters or collection selection; no import of customers or historical orders; no size limit or time estimate before starting; one live run at a time.

##### D20. Step 3: Brand — the starter store
- **Feature:** `components/admin/onboarding/useStarterStore.js`, `GET` and `POST /api/admin/first-run` (`app/api/admin/first-run/route.js:28`, `:43`), `lib/first-run/generate.js`.
- **Who:** read `storefront.read`; make `storefront.write` (owner, admin, staff). Support never POSTs; it reads.
- **What it does:** when the Brand step opens for a role that can edit and `describeFirstStore` says the store can be made and has not been, the browser asks to make the starter store ONCE: a draft home page and a draft design from the founder's catalog. It never publishes; the founder's first Publish opens the store.
- **Backend:** `describeFirstStore`, `generateFirstStore({trigger:"console"})` writes `documents` drafts (`doc_home`, `doc_design`) through the documents layer; `catalogSyncProgress` for the progress. A half-finished run answers `ran:false, homeWritten:true` with its own words. Audit rows come from the documents layer.
- **Frontend effect:** the studio (editor) now has a home page draft; Brand preview shows it.
- **States:** loading, making, make-failed, half-made, ready, kept (founder already made one), syncing, sync-failed, blocked (empty catalog says what to do in Shopify, `drill:p6` stage E).
- **Proof:** `test:first-run`, `test:brand-step`, `test:onboarding-brand`; `drill:p6` stages 0/A (`generate.mjs`), E (`empty.mjs`).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the write is triggered by visiting the step (no "Create" button; defect 17), though it stays a draft; no choice between starter layouts at this point; no AI-written copy option here.

##### D21. Step 3: Brand — theme, colours, logo, description (Save or Skip)
- **Feature:** `components/admin/onboarding/{BrandStepPanel,BrandPreview,ThemePicker,brandModel}.js`, `GET` and `POST /api/admin/brand-step` (`app/api/admin/brand-step/route.js:34`, `:49`), `lib/first-run/brand-step.js`.
- **Who:** read `storefront.read`; Save, Remove logo, Skip `storefront.write`; a changed description also needs `settings.write` (so staff can set colours and logo but not the description).
- **What it does:** pick a flagship theme ("Keep the simple look" or one of five), a palette, a logo from the media library (or upload; alt text), and a one-line description (max 160 characters), beside a live preview of this store's home page in a frame (phone or computer width). Unsaved choices stay in this tab's sessionStorage across step switches and reloads and a leave guard asks first. "Skip" records the step without writing a document.
- **Backend:** `saveBrandStep` decides every refusal before writing: palette, logo, permission; writes `doc_design` as a DRAFT (`createDocument` or `saveDraft` at the revision sent; a stale revision is 409 `DOCUMENT_CHANGED`), then one `patchTenant` merging `config.onboarding.brand_step` and, when changed, `config.site.tagline`. Audit by the documents layer. The preview uses the editor's preview controller (`startDocumentsPreview`) and a message to the frame; no write.
- **Frontend effect:** the description is live at once (it is `config.site.tagline`, no publish); colours, logo and theme show after the founder's next Publish. The answer says which is which ("Your description shows now. Colours and logo show after you publish.").
- **States:** loading, load-failed, saving, saved, conflict (stale revision), read-only (support: preview as saved, no controls), preview offline ("Reconnecting…"), 390 px bottom-sheet preview.
- **Proof:** `test:brand-step`, `test:onboarding-brand` (panel mounted as owner, staff and support), `test:theme-switch`; `drill:p6` stage B (`brand.mjs`: Forest palette, PNG logo through the picker, preview within 1 s, Skip resets).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no custom colour picker or font choice here (themes and palettes only); no favicon or social image; no multiple logos (dark, mobile); the description going live without publish is an exception to the publish-only rule for content.

##### D22. Step 4: Open your store — the checklist
- **Feature:** `components/admin/onboarding/OpenStepPanel.js`, `lib/onboarding/open-step.js:170` (`openStep`), `lib/documents/opening.js` (the opening report).
- **Who:** the step reads for all four roles; each fix has its own action (`OPEN_ACTION_PERMS`, `open-step.js:47-56`): `storefront.write` (policy start and read), `storefront.read` (policy view), `settings.write` (test order, turn on checkout, contact details), `settings.read` (links to Settings and Billing), `storefront.publish` (Open store). Disabled with the reason for a role that cannot.
- **What it does:** lists every item the opening report checks — home page, payment, privacy page, returns page, contact details, test order, billing — each with what the founder can fix right there (D23, D24, D25) or a link (Settings and Billing links carry `?from=onboarding` so those pages show "Back to onboarding"). "Needed" items block opening; "Worth checking" items do not. "Open your store" is enabled only with `storefront.publish` and nothing blocking.
- **Backend:** `openingReport()` (read only while the store is closed), `openStep` builds items and per-role fixes; "Payment keys are never taken here: Add Razorpay keys is a link to Settings."
- **Frontend effect:** none until it is opened (D26).
- **States:** blocked (names the blocking titles), ready, done ("Your store is open" with the address and a live link), unreadable (words, Open hidden).
- **Proof:** `test:onboarding-open` (every item and fix gated per role, links, done facts), `test:onboarding`; `drill:p6` stage J (`open-step.mjs`), stages C and D (`open.mjs`: policy pages, the payment block, "Open my store anyway").
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no GST or tax setup item, no terms-of-service or shipping-policy starters (only privacy and returns), no domain item (a custom domain is optional and not checked), no team item.

##### D23. Step 4 fixes: "Turn on checkout" and "Add contact details"
- **Feature:** `OpenStepPanel.js` (`cod_on`, `contact_form`), over `PUT /api/admin/settings` (`app/api/admin/settings/route.js:39`).
- **Who:** `settings.write` (owner, admin).
- **What it does:** "Turn on checkout" sets `commerce.checkout_mode = "direct"` (cash on delivery works without Razorpay keys). "Add contact details" sends only the support email and phone the founder filled in (`contactIdentity`, `open-step.js:86-90`), so a value another admin saved is kept; it is shown only while both are empty.
- **Backend / Frontend effect / States:** as D28 and D30; the step re-reads after the save.
- **Proof:** `test:onboarding-open`; `drill:p6` stage J (4: the contact form saves a support email) and D (checkout turned on).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** none beyond D28 and D30.

##### D24. Step 4 fixes: policy starters — "Start a privacy page", "Start a returns page", "Read it", "I've read it"
- **Feature:** `components/admin/onboarding/PolicyReader.js`, `POST /api/admin/policy-start` (`app/api/admin/policy-start/route.js:34`), `lib/first-run/policy-start.js`.
- **Who:** `storefront.write` for start and mark-read (owner, admin, staff); reading the draft needs `storefront.read` (a support member sees the items but all controls are disabled).
- **What it does:** creates a DRAFT policy page from a template (the returns starter states the store's seeded return window); the founder reads it in a side sheet (plain text; "Open in editor" because plain text drops formatting) and presses "I've read it" at the end, which takes the starter's text as their own. The mark sends the revision that was read; a draft changed since is refused.
- **Backend:** exactly one action per request (anything else is 400 `BAD_REQUEST`); `startPolicyPage`, `markPolicyRead`; audit `storefront.write` resource `document:<id> {op:"policyStart"|"policyMarkRead"}`. Never publishes and never auto-publishes legal text; never writes to Shopify. A mode check failure answers 503 `CMS_MODE_UNAVAILABLE`.
- **Frontend effect:** a draft page in the studio; it goes live with the founder's Publish (folded into the Open-store set).
- **States:** start, reading, marked, refused (stale revision), 503.
- **Proof:** `test:policy-start`, `test:onboarding-open`; `drill:p6` stages J and C.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the legal text is generic ("legalNote") and not reviewed for the founder's country or business; only two templates (privacy, returns); no terms, shipping, cookie or refund-policy templates.

##### D25. Step 4 check-off: "I placed a test order"
- **Feature:** `OpenStepPanel.js` (`test_order`), `POST /api/admin/onboarding` (`route.js:30`), `markTestOrder` (`lib/onboarding/service.js:99-110`).
- **Who:** `settings.write` (owner, admin). Only `step:"test_order"` is accepted (422 otherwise).
- **What it does:** a manual tick (and undo) saying the founder placed a test order. Not verified against any real order.
- **Backend:** `patchTenant` sets or removes `config.onboarding.manual.test_order`; audit `settings.write` resource `onboarding:test_order {done}`.
- **Frontend effect:** clears a "Worth checking" item in the opening report.
- **States:** marked (ghost "Undo"), unmarked.
- **Proof:** `test:onboarding-open`, `test:onboarding`, `test:permissions`; `drill:p6` (3: "I placed a test order" is stored and said; undo clears it).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** it is an honour-system tick, not a check that a test order exists.

##### D26. Step 4: "Open your store" dialog
- **Feature:** `components/admin/onboarding/OpenStoreDialog.js`, over `/api/admin/documents` through the editor's own publish flow (`createPublishFlow`).
- **Who:** `storefront.publish` (owner, admin); staff cannot publish ("Only the owner or an admin can open the store").
- **What it does:** shows everything going live (home page, the design draft, founder-saved policy pages, each "first version" or its number of changes), "Worth checking" items, other drafts staying drafts; "Open my store" (or "anyway" with warnings) publishes. A starter draft the founder never saved is never in the set. A lost answer is checked, not shown as a failure; once sent, closing says the publish keeps running.
- **Backend:** the documents route's `publishSet` with the opening gate; `publish_log` rows in the same batch; audit by the documents layer. See the CMS atlas section for the mechanics.
- **Frontend effect:** the storefront opens to shoppers; the nav badge goes; `/admin` goes to the dashboard from now on; the owner's step 4 reads "Your store is open".
- **States:** checking, offer (unpublished linked pages), cannotOpen (shoppers can't pay), blocked, refused, conflict, noHome, error with the server's words and "Open the editor to fix this", done.
- **Proof:** `test:onboarding-open` (the whole flow as the page runs it), `drill:p6` stages C and J (open anyway; live with its colours, logo and both policy pages).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no scheduled opening; no password-protected pre-launch mode other than "closed"; no one-click unpublish or "close my store" here (maintenance is the operator's).

#### Settings

##### D27. Settings frame — `/admin/settings/*` layout, section nav, save bar
- **Feature:** `app/(console)/admin/(authed)/settings/layout.js:16`, `loading.js`, `components/admin/settings/{SettingsNav,SettingsFrame,HashRedirect,SaveBar,SecretField,NoAccess}.js`, `lib/admin/settings-sections.js`.
- **Who:** `settings.read` to see the nav (owner, admin); each tab page repeats its own check (a page renders whether or not its layout shows it). Every tab's Save is `settings.write`, shown through `RoleGate`.
- **What it does:** a vertical section nav (a native select under 1024 px) of the tabs the role may open; old single-page anchors (`/admin/settings#payments`) redirect to the tab that now holds them, keeping `?from=onboarding`; each tab edits one section and saves with a sticky bar ("You have unsaved changes", Discard, Save). The bar lists validation errors; a leave guard asks before navigating away with unsaved changes; secrets are write-only (`Saved`/`Not set`, Replace). A `?from=onboarding` visitor sees "Back to onboarding".
- **Backend:** `PUT /api/admin/settings` (D28); reads in the browser use `useRead(url)` (`SaveBar.js`).
- **Frontend effect:** see each tab.
- **States:** loading skeleton per tab (`settings/loading.js`), read error with Try again (`ReadState`), a refusal keeps everything typed, read-only note for an environment-config store ("These settings can't be changed here"), no-access card.
- **Proof:** `test:settings-ui` (section list and old anchors, who reaches each tab, no secret in any page, markup or audit row); `drill:settings` (edit and reload keeps values; old payments anchor lands on Checkout; staff and support see no tab).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no change history or undo for settings; no draft or scheduled settings; no settings search; no per-setting "who changed this".

##### D28. Settings → Details — `/admin/settings`
- **Feature:** `app/(console)/admin/(authed)/settings/page.js:17`, `components/admin/settings/DetailsForm.js`; `GET`/`PUT /api/admin/settings` (`app/api/admin/settings/route.js:33`, `:39`).
- **Who:** read `settings.read`, save `settings.write` (owner, admin; `settings/route.js:34,41`).
- **What it does:** edit store name (required), store address (`https://…`), support email and phone, site title, tagline, footer tagline, legal name, and a two-part logo text (the second part in the accent colour). Shows domains and the Shopify store read-only ("Storeasy's team adds domains for you"; "Connect it from onboarding step 1"). Only fields that changed since the tab loaded are sent (`changedIdentity`, `lib/admin/settings.js:402-404`), so a stale tab cannot undo a newer save.
- **Backend:** `buildSettingsPatch({identity})` validates (email shape, `http(s)://` URL, name required, length caps 120/300/300/160/40; `settings.js:257-284`); `patchTenant(tenant.id, patch)` json-merges `tenants.config` (`control.js:198-250`); audit `settings.write` resource `settings` with `config_keys` only (names, not values); log `admin_settings_saved`. The `_default` store answers 409.
- **Frontend effect:** the new name, title, tagline, footer, legal name, support contact and site URL show on the storefront (header, footer, contact page, meta, sitemap) within about a minute, with no publish. In the admin, the shell and page titles follow `config.site.name`; the store switcher, invite emails and the transfer confirmation use `tenants.name` and are NOT changed (defect 7).
- **States:** 422 with `errors[]`; offline words; read-only note; unsaved bar.
- **Proof:** `test:admin-console` (validation, patch roundtrip, secret hygiene), `test:settings-ui`; `drill:settings` (edit Details, reload, kept).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no business or legal entity profile (no registered address, GSTIN, PAN, CIN, invoice prefix and numbering, authorised signatory), only `legal_name`; no logo or favicon upload here (a picture logo is set in the Brand step); no social links, business hours, sender name or reply-to for store emails; no default language or multi-language content; no currency or country picker (base country and currency follow Shopify); no billing or legal-notice contact.

##### D29. Details card: "Setup sign-in password"
- **Feature:** the third card in `DetailsForm.js`; field `admin_password` in `PUT /api/admin/settings` (`settings.js:350-353`).
- **Who:** `settings.write` (owner, admin).
- **What it does:** sets a new value (8 or more characters) for the store's shared "setup password". Saved with the Details form.
- **Backend:** written to `tenants.secrets_enc`. In a store that has member accounts the password is dormant (sign-in refuses it, `login/route.js:77-80`), so only the bootstrap path ever reads it; in bootstrap mode the route re-issues the legacy cookie so the founder stays signed in (`settings/route.js:83-91`).
- **Frontend effect:** the success toast says "The sign-in password changed and every other session is signed out" (`SaveBar.js:49`). That is true only for the shared-password cookie; member sessions are NOT signed out.
- **States:** hint "Leave it empty to keep the current one".
- **Proof:** `test:admin-console` (the password-rotation token helper), `test:settings-ui`.
- **Status:** Working in bootstrap mode; misleading otherwise. Verified: suite, code-read.
- **Gaps / defect:** shown to every store, including stores where it does nothing; it is the only password control in the console and it is not the signed-in person's password (defect 3). There is no "change my password" for a member.

##### D30. Settings → Checkout and payments — `/admin/settings/checkout`
- **Feature:** `.../settings/checkout/page.js:18`, `components/admin/settings/CheckoutForm.js`; `PUT /api/admin/settings`; "Test keys" through `POST /api/admin/integrations {action:"test", provider:"razorpay"}` (`CheckoutForm.js:75`).
- **Who:** read `settings.read`, save `settings.write`, test `settings.read` (owner, admin).
- **What it does:** turn checkout on (`direct`: Razorpay and cash on delivery) or off (`disabled`: shoppers can browse and fill a cart but cannot order); set the store timezone (a typed IANA name, `Asia/Kolkata` by default); enter the Razorpay key id (`rzp_test_` or `rzp_live_`), key secret and webhook secret (write-only); "Test keys" calls Razorpay with the SAVED keys and says whether they were accepted; a line "Shoppers can pay with …" follows the saved mode and keys, from the opening report's payment item.
- **Backend:** `buildSettingsPatch({commerce, payments})` (`settings.js:288-312`): mode must be `direct` or `disabled`; timezone must be a real IANA zone; key id pattern; secrets only when typed. `patchTenant` writes `config.checkout_mode`, `config.timezone`, `config.razorpay_key_id` and `secrets.razorpay_*`. `testIntegration("razorpay")` calls `GET https://api.razorpay.com/v1/orders?count=1` with Basic auth (`lib/integrations.js:126-136`). Audit `settings.write` (key names).
- **Frontend effect:** `POST /api/checkout` and the checkout page follow the mode within about a minute (off: no orders; on without keys: cash on delivery only; with keys: cards and UPI). Offer schedules and reports use the timezone. Also changes the Open-step payment item and the Integrations card (D49).
- **States:** validation errors; test result (ok, "no saved keys", Razorpay's answer code); offline; read-only note; "foreign" blocks (billing paused, or a checkout switch Storeasy's team controls) shown as read-only words.
- **Proof:** `test:settings-ui`, `test:admin-console`, `test:payment-recovery`; `drill:settings` (edit Checkout and payments, reload, a typed secret never returns in the page).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** one payment provider (Razorpay); no UPI-only or wallet toggles, no payment-method ordering, no explicit test/live switch (the key prefix decides), no key-rotation reminder, no webhook URL shown to copy, no timezone picker (free text), no order-number prefix or invoice settings.

##### D31. Checkout tab: "Cash on delivery and paying online"
- **Feature:** second form in `CheckoutForm.js`; `payment_config` in `PUT /api/admin/settings` (`settings.js:333-339`), `validatePaymentConfig` (`:178-236`).
- **Who:** `settings.write` (owner, admin).
- **What it does:** a discount for paying online (none, a percent up to 20%, or fixed rupees, with an optional cap); the largest cash-on-delivery order; whether COD asks the shopper for a one-time code (off, always, or above an amount) by email or SMS (SMS is disabled with its reason where no SMS provider is set, `SMS_UNAVAILABLE`). A worked example below the form comes from `lib/checkout/payment-terms.js`, the function checkout prices with.
- **Backend:** `config.payment_config`; audit `settings.write`. The server recomputes totals at checkout.
- **Frontend effect:** the storefront checkout shows the prepaid discount, refuses COD above the limit, and sends and checks the code.
- **States:** per-field errors from the same validator the server runs; SMS option disabled.
- **Proof:** `test:payment-recovery`, `test:settings-ui`; `drill:settings` for the tab.
- **Status:** Working. Verified: suite.
- **Gaps:** no partial-COD or advance-payment option; no payment-method surcharges or per-product COD rules; no fraud or risk rules.

##### D32. Settings → Shipping — `/admin/settings/shipping`
- **Feature:** `.../settings/shipping/page.js:15`, `components/admin/settings/ShippingForm.js`; `PUT /api/admin/settings {shipping}`.
- **Who:** read `settings.read`, save `settings.write` (owner, admin).
- **What it does:** flat rate, free shipping over an amount, cash-on-delivery fee and the amount above which it is waived, net or gross basis, dispatch days (0-10), default delivery days (1-30), and pincode zones (prefix list, own flat rate, own free threshold, own delivery days, COD on or off). The engine's own worked example is shown in words, with the delivery estimate a shopper sees. A store on starter rates can "Keep these rates".
- **Backend:** `validateShippingConfig` (`settings.js:71-133`) runs as the founder types (same code as the server) and tests `computeShipping` on a sample; saved to `config.shipping_config`. `shipping_is_default` says whether the rates are the founder's (`brand-tenants.shippingRatesChosen`). Audit `settings.write`.
- **Frontend effect:** the cart and checkout shipping line, the delivery estimate on product pages, COD availability by pincode.
- **States:** per-field errors; starter-rates notice; read-only note.
- **Proof:** `test:shipping`, `test:admin-console`, `test:settings-ui`; `drill:settings` (Shipping edit and reload).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no carrier integrations or live rates; no weight- or product-based rules; no multiple origins or locations; no tracking-link templates, labels or pickup scheduling; no pincode CSV import.

##### D33. Settings → Markets — `/admin/settings/markets`
- **Feature:** `.../settings/markets/page.js:19`, `components/admin/settings/MarketsForm.js`; `PUT /api/admin/settings {markets}`.
- **Who:** `settings.write` for the tab and its data (owner, admin; staff and support get no-access and no market data).
- **What it does:** shows the base market read-only (country, Shopify's currency). Each other market: countries, a Razorpay currency, a fixed hand-typed exchange rate ("1 USD = ₹84.20") with the date it was set, a rounding rule, its own shipping in that currency, on or off, and a tick that international payments are on in the Razorpay account. A price example comes from `convertPrice`, the function the storefront prices with.
- **Backend:** `validateMarkets` (`lib/markets.js:199-243`: at most `MAX_MARKETS`; a country sits in one market only and not the base country; a currency Razorpay can charge; rate above 0; the international tick required; a rate keeps its date unless it changed). `config.markets`. Audit `settings.write` with `rate_changes` ("US: 84.2 → 85", `settings/route.js:66-70`). The saved markets go back only to the writer.
- **Frontend effect:** shoppers in those countries see converted prices and are charged in that currency; checkout recomputes server-side.
- **States:** per-market errors; no-Razorpay-keys warning (`razorpayKeys`); read-only note.
- **Proof:** `test:markets`, `test:settings-ui`. No drill.
- **Status:** Working. Verified: suite.
- **Gaps:** rates are typed by hand (no live or scheduled FX, no staleness alert); no duties and taxes, per-market price overrides or catalogs, per-market language, or geo-IP rules.

##### D34. Settings → Domains and SEO — `/admin/settings/domains`
- **Feature:** `.../settings/domains/page.js:14`, `components/admin/settings/DomainsList.js`; `GET` and `POST /api/admin/domains` (`app/api/admin/domains/route.js:32`, `:42`), `lib/platform/domains.js`.
- **Who:** read `settings.read`, Verify `settings.write` (owner, admin).
- **What it does:** lists this store's domains with status (verified or not) and a Primary badge; for an unverified one, the DNS TXT record to add (`_storeasy-challenge.<host>`, value) with Copy; Verify runs a DNS TXT lookup. A merchant can only verify hosts Storeasy's team already claimed for this store (403 otherwise). The page tells the founder to ask Storeasy's team to add a domain.
- **Backend:** `listDomains({tenantId})`; `verifyDomain({host, actor})` (`domains.js:95-117`) looks up DNS, sets `domains.verified_at`, `activate(host, tenant)`; audit `domain.verified` (in the lib) and `settings.write` resource `domain:<host>` (in the route), so two rows per verification.
- **Frontend effect:** once verified, the storefront answers on that host (routing cache within 30 s).
- **States:** empty ("No custom domain yet — ask Storeasy's team"), unverified with TXT, verified, failure words (`TXT record … does not contain the challenge value yet`), `supported:false` for the `_default` store, offline.
- **Proof:** `test:platform-core` and `test:tenant-ops` call `verifyDomain`; `test:permissions` (route table); `drill:settings` loads the tab. Nothing tests the merchant POST's ownership check or the two audit rows.
- **Status:** Partial. Verified: suite (lib and permissions), code-read (the merchant POST).
- **Gaps:** a merchant cannot add, remove or set a primary domain (operator only); the Primary badge and `config.primary_host` are recorded but no code reads them (defect 8); no www/apex redirect rules or SSL status; "SEO" in the tab name has no SEO controls (no default meta, robots.txt, sitemap, redirects manager); no sending domain for email (SPF, DKIM).

##### D35. Settings → Tracking — `/admin/settings/tracking`
- **Feature:** `.../settings/tracking/page.js:15`, `components/admin/settings/TrackingForm.js`; `PUT /api/admin/settings {tracking}`.
- **Who:** read `settings.read`, save `settings.write` (owner, admin).
- **What it does:** set the GA4 measurement id (`G-XXXXXXX`) and API secret, the Meta pixel id (numeric), the Conversions API token and a Meta test-event code. Secrets are write-only.
- **Backend:** `buildSettingsPatch({tracking})` (`settings.js:314-325`): ids to config, secrets to `secrets_enc`; blank ids clear. Audit `settings.write` (names only).
- **Frontend effect:** the storefront loads GA4 and the Meta pixel only after consent, and the server forwards events to GA4 and Meta only for shoppers who agreed. Integrations (D49) shows "last event sent".
- **States:** validation errors; read-only note.
- **Proof:** `test:settings-ui`, `test:privacy` (consent gates); `drill:settings` (Tracking edit and reload).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no Google Tag Manager, TikTok, Pinterest, Klaviyo or custom-script slots; no consent-banner editing (D37); no test button for GA4 or Meta (no side-effect-free test exists, `integrations.js:144-146`); no event debug view.

##### D36. Settings → Products from Shopify — `/admin/settings/sync`
- **Feature:** `.../settings/sync/page.js:18`, `components/admin/settings/SyncPanel.js` (wraps the dashboard's `SyncCard`); API `/api/admin/sync` (D19).
- **Who:** the tab needs `settings.read`; "Run sync" needs `sync.run` (same two roles); "Reconnect Shopify" shows with `settings.write`.
- **What it does:** the sync record (last run, stage, counts, problems), how many products and collections the store has now, and "Run sync". The page says Shopify changes also arrive by themselves (webhooks).
- **Backend:** `catalogSyncStatus()`, `db` counts of `products` and `collections` (each read caught on its own), `startCatalogSync`.
- **Frontend effect:** catalog and storefront products refresh as slices finish.
- **States:** loading; "We couldn't check the sync just now"; running, failed, complete (as D19); counts omitted on a failed read.
- **Proof:** `test:first-sync`, `test:sync-generations`, `test:settings-ui`.
- **Status:** Working. Verified: suite.
- **Gaps:** no sync schedule or pause; no per-collection or per-product re-sync; no webhook health list here; no import filters.

##### D37. Settings → Privacy — `/admin/settings/privacy`
- **Feature:** `.../settings/privacy/page.js:14`, `components/admin/settings/PrivacyPanel.js`; `GET /api/admin/privacy` (`app/api/admin/privacy/route.js:15`).
- **Who:** `settings.read` (owner, admin).
- **What it does:** read-only. The cookie-consent banner's version and purposes (Analytics GA4, Marketing Meta; events are recorded only with consent), how long data is kept, the privacy requests received (status Done, Needs Storeasy's team, Received; the latest 50), and how many orders were redacted. Requests are carried out by Shopify's privacy webhooks or Storeasy's team.
- **Backend:** `listPrivacyRequests({limit:50})`, count of `orders` with `redacted_at`, group count of `events.consent` (returned by the route, not shown). A read, not audited.
- **Frontend effect:** none.
- **States:** loading, error with Try again, empty ("No privacy requests yet").
- **Proof:** `test:privacy`, `test:settings-ui`.
- **Status:** Partial. Verified: suite. The merchant can see requests but cannot act on them.
- **Gaps:** no data-subject request form (export or delete one customer from the console); no consent-banner editing (text, categories, regions); no cookie list; no retention settings; no DPA or sub-processor list; no data export or full store backup anywhere in the admin; no GDPR or India DPDP workflow.

##### D38. Settings → Audit log — `/admin/settings/audit`
- **Feature:** `.../settings/audit/page.js:14`, `components/admin/settings/AuditTable.js`; `GET /api/admin/audit` (`app/api/admin/audit/route.js:41`).
- **Who:** `audit.read` (owner, admin).
- **What it does:** who did what and when on this store, newest first, 50 a page with "Load more" (cursor `at|id`, limit up to 200); filters for who, action and dates (a "to" date counts the whole day). Each row shows words for the actor (a member's email, "Storeasy's team", "Setup sign-in", "Storeasy"), the action, the resource and short "changes" lines. Operator support rows name the operator, never by id or email.
- **Backend:** `listAudit({tenantId: host-resolved, …})`, `auditFacets`, `whoLabels` (one `users` read per 200 ids), `auditChanges(diff)` redacts again on the way out and drops the operator-only part; the raw diff never leaves the server. Reads `audit_log`.
- **Frontend effect:** none.
- **States:** loading, error, empty, `note: "audit log needs the platform control plane"` on the `_default` store, load-more.
- **Proof:** `test:authz` (append-only, redacted), `test:settings-ui` (changes redacted, no secret value), `test:support-access`; no drill beyond the tab loading.
- **Status:** Working, with thin content. Verified: suite.
- **Gaps:** no export (CSV, JSON) or API; no streaming to a SIEM or webhook; no retention policy or tamper evidence; settings rows record only key names, not from and to values (defect 10); sign-out, failed sign-ins and password-reset requests are not recorded; writes are best effort, so a failed audit write is silent; only owner and admin can read it.

##### D39. Settings → Help — `/admin/settings/help`
- **Feature:** `.../settings/help/page.js:14`, `components/admin/settings/HelpPanel.js`; `GET /api/admin/help` (`app/api/admin/help/route.js:29`).
- **Who:** `settings.read` (owner, admin).
- **What it does:** builds the diagnostics bundle a founder copies into a message to Storeasy: store id, status, plan and billing status, theme (`kit@version` from the live design document), maintenance flag, presence flags (Shopify, Razorpay, GA4, Meta, support email, custom domain), counts (products, orders, offers, media), data freshness and the ids of open order discrepancies (ids only, no amounts or shopper data). "Copy diagnostics" and "Email Storeasy's team" (a `mailto:`). Nothing is sent by itself.
- **Backend:** counts on `products`, `orders`, `offers`, `media`; `freshness()`, `discrepancies()`, `storeDesign()`. A read, not audited.
- **Frontend effect:** none.
- **States:** loading, error with Try again; a failed count shows `null`.
- **Proof:** `test:permissions` (route table); `test:design-doc` touches the theme line. No suite owns the payload.
- **Status:** Working. Verified: code-read (permissions: suite).
- **Gaps:** the support address is hard-coded `support@storeasy.app` (`HelpPanel.js:45`); no help centre, docs search, live chat, ticket history or status-page link; no in-product contact form that attaches the diagnostics; staff and support cannot open it.

#### Team

##### D40. Settings → Team: members list and "Change role" — `/admin/settings/team`
- **Feature:** `app/(console)/admin/(authed)/settings/team/page.js:23`, `components/admin/team/{TeamPage,MembersTable,RoleSelect,RowAction,team-words}.js`; `GET /api/admin/team` (`app/api/admin/team/route.js:63`), `POST {action:"role"}` (`:142`), `lib/admin/team.js`.
- **Who:** the page and GET need `team.manage` (owner, admin; staff and support get `TeamNoAccess` and the team is never read for them). Changing a role needs `team.manage`; changing an OWNER's role, or giving owner, needs `team.owner` (owner only; `route.js:77-78,95-101`).
- **What it does:** lists members (name, email, role, joined date; owners first; "You" marker), with one-line role help ("Owner: everything, including ownership and the team", "Admin: orders, settings and the team, but not owners", "Staff: products, content and offers; can't publish", "Support: read-only"). "Change role" opens a dialog with the role select (Owner offered only to an owner); the dialog warns that any pending invite for that person stops working. Roles an admin may give: admin, staff, support.
- **Backend:** `teamView(tenantId, actor)` reads `memberships` joined to `users`; `setMemberRole` is one guarded `UPDATE … RETURNING` (final-owner protection and "owner target needs team.owner" are inside the statement, so two requests at once cannot race, `identity.js:149-172`); `expirePendingInvites`; audit `team.manage` (or `team.owner` when an owner is involved) resource `member:<id>` diff `{role, targetWasOwner}`. Answers carry the fresh view. A non-member target is 404 with "isn't on this store's team any more".
- **Frontend effect:** the member's next request uses the new role: navigation and every control change at once, open tabs included (the role is read per request). Nothing on the storefront.
- **States:** loading skeleton, `unsupported` ("Team accounts need the platform control plane"), load-failed with Try again, a `Refusal` line for refusals (last owner, only an owner can change an owner, not a member, database failure as 5xx).
- **Proof:** `test:team` (62 checks: the route as every caller with support first, owner-only paths, last-owner guard, raise-only invites, expiry on change), `test:authz` (final-owner protection, instant revocation), `test:permissions` (every variant in the route table); `drill:team` (admin sees no Owner in the select and no Change role on an owner's row; staff sees no-access).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** four fixed roles (no custom roles, per-area or per-store-section permissions, no permission preview, no "view as"); no groups; no approval workflow for sensitive changes; the member list shows no last sign-in, sign-in method, 2FA state or session count; no bulk actions; no member profile (title, phone); seats shown in Billing are not counted (defect 2).

##### D41. Team: "Invite someone"
- **Feature:** `components/admin/team/InviteDialog.js` (button in `TeamPage.js`), `POST /api/admin/team {action:"invite"}` (`route.js:113-134`).
- **Who:** `team.manage` (owner, admin); a role of `owner` needs `team.owner` (owner only), and the Owner option is not offered to an admin.
- **What it does:** type an email and pick a role (admin, staff, support, or owner for an owner). The dialog warns, before sending, when the address is already on the team at that role or higher ("An invite can only raise a role… Use Change role instead"). On success it shows the invite link ONCE with Copy, and says whether the email went ("We also emailed the link" / "Email is in test mode" / "We couldn't email the link" / "Email isn't set up for this store"). A failed email never undoes the invite.
- **Backend:** email format check (422), role check (422); a member already at or above the role gets 409 `ALREADY_MEMBER` before any row or mail; `createInvite({email, tenantId, role, invitedBy})` stores a hashed token valid 7 days in `invitations`; `mailInvite` uses `sendPlatformMail({kind:"team_invite"})` when mail is configured, building the link from the store's first domain (`storeOrigin`); audit `team.manage` resource `invite:<email>` diff `{role}`. No rate limit or cap on the route.
- **Frontend effect:** a pending invite in D42; the invitee's email and `/admin/accept-invite` (D4).
- **States:** busy, 422 words, 409 words, link shown with copy result ("Link copied" / "Couldn't copy. The link is selected: press Ctrl+C"), mail status line.
- **Proof:** `test:team`, `test:permissions`; `drill:team` (owner invites a new staff member, link shown once with the "email isn't set up" words, accepted in a second context).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no bulk invite or CSV; no invite expiry choice; no invite message; no domain restriction or SSO-based provisioning (SCIM); no seat check against the plan (defect 2); no limit on invites per hour.

##### D42. Team: pending invites — "Revoke" and "Send a new link"
- **Feature:** `components/admin/team/InvitesTable.js`, `POST /api/admin/team {action:"revoke-invite"}` (`route.js:105-111,135-141`), `revokeInvite` (`identity.js:253-262`).
- **Who:** `team.manage`; revoking or resending an OWNER invite needs `team.owner` (the buttons are hidden otherwise; the route answers 403 "Only an owner can revoke an owner invite" the same whether or not the invite is still pending).
- **What it does:** lists live invites (email, role, sent, expires with a warning colour when close); Revoke (asks first) expires it at once; "Send a new link" revokes the old one, then invites again and shows the new link once.
- **Backend:** reads `invitations` (kind `invite`, not accepted, not expired); revoke is one `UPDATE … RETURNING`; audit `team.manage|team.owner` resource `invite-revoked:<id>` diff `{email, role}`. Resend is two separate calls from the browser (revoke, then invite): if the second fails, the old link is already dead and the page says so ("The old link was revoked, but a new one wasn't made: …").
- **Frontend effect:** the invitee's old link answers "invalid, expired, or already used".
- **States:** empty list, 404 "That invite isn't pending any more. Reload the page", refusal lines.
- **Proof:** `test:team`, `test:permissions` (`revoke-invite`, `revoke-owner-invite` variants); `drill:team`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** resend is not atomic; no "resend the same link" (a new one is always minted); no reminder emails; no invite history (accepted or expired invites vanish from the list).

##### D43. Team: "Remove" a member
- **Feature:** `components/admin/team/RemoveDialog.js`, `POST /api/admin/team {action:"remove"}` (`route.js:152-159`), `removeMembership` (`identity.js:238-249`).
- **Who:** `team.manage`; removing an owner needs `team.owner`. Not offered on your own row (the route also refuses: "You can't remove yourself").
- **What it does:** asks first, then removes the person's membership on this store (their Storeasy account and other stores are untouched). The last owner cannot be removed ("A store needs at least one owner…").
- **Backend:** one guarded `DELETE … RETURNING` (final-owner and owner-target guards inside); `expirePendingInvites`; audit `team.manage|team.owner` resource `member:<id>` diff `{removed:true, targetWasOwner}`. No session revoke is needed: authorisation is a fresh membership lookup per request.
- **Frontend effect:** the person's next request on this store is refused (401 on the API, redirect to sign-in on pages), including open tabs. Their preview sessions and shared links are not touched.
- **States:** the dialog shows the server's refusal words and changes nothing.
- **Proof:** `test:team`, `test:authz` (instant revocation), `test:permissions`; `drill:team` (an owner's row has no Remove for an admin).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no "transfer their work" or reassign step; no suspend (disable without removing); no way to end the removed person's other devices' sessions elsewhere because there are none to end; no notification to the removed person.

##### D44. Team: "Transfer ownership"
- **Feature:** `components/admin/team/TransferDialog.js`, `POST /api/admin/team {action:"transfer", userId, confirm}` (`route.js:160-173`), `transferOwnership` (`identity.js:174-212`).
- **Who:** `team.owner` (owner only; the button is hidden for everyone else).
- **What it does:** pick another member and type the store's name to confirm. In one batch the target becomes owner and the caller becomes admin; both people's pending invites expire; the page reloads from the server and renders for the caller's new role.
- **Backend:** `transferOwnership` runs four statements in one batch, each conditioned on the others (target gets owner only while the caller is an owner; the caller steps down only once another owner exists). The confirmation text is compared case- and spacing-insensitively to `tenant.name || tenant.id` (the registry name, which Details does not change; defect 7). A bootstrap caller cannot transfer (409). Audit `team.owner` resource `ownership:<from>→<to>` (its `fromRole` is always written as `admin`, the role after the move).
- **Frontend effect:** the former owner loses owner-only abilities immediately (cannot grant owner, change owners, transfer).
- **States:** 422 words ("Type the store name, X, to confirm"; "You already own this store"), 409 "Ownership didn't move: you're no longer an owner here, or that member left", refusal line.
- **Proof:** `test:team`, `test:permissions` (`transfer` variant); `drill:team` (owner transfers to the admin typing the store name; the page reloads, the former owner is admin, API says admin).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** one step only (no two-person approval, no cooling-off period, no email to the other owners or to the old owner's address); no multiple co-owners flow beyond promoting a second owner; no re-authentication (password or 2FA) before the transfer; the confirmation name can differ from the name shown in the shell.

##### D45. Support-access card — Settings → Team, under the member lists
- **Feature:** `components/admin/team/SupportAccessCard.js`, `GET` and `POST /api/admin/support-access` (`app/api/admin/support-access/route.js:18`, `:25`), `lib/platform/support.js` (`supportAccessView` at `:186`, `revokeSupportGrant` at `:66`).
- **Who:** the card and its history need `audit.read`; "End support access now" needs `team.manage` (both: owner, admin). Staff and support never reach the page.
- **What it does:** states whether Storeasy's team currently has read-only access. When open: who (operator's name), until when (UTC), the reason, and "End support access now" (asks first). Closed: one line. A history of the last 20 grants (state Open, Closed, Expired; who ended it), five shown, the rest behind "Show all". Ending closes every open grant for this store at once (an operator might have opened a second), revokes the operator's support sessions, and the operator is signed out on their next click.
- **Backend:** `supportAccessView(tenantId)` reads `support_grants` and operator names; `POST {action:"end"}` loops `activeSupportGrant` → `revokeSupportGrant(id, {actor, tenantId})` (max 20) and audits the member who ended it; 409 "Support access isn't open any more" with the fresh view when nothing was open. The grant itself is opened by an operator in the platform console (platform atlas section 7); the store's owners and admins are emailed when it opens (`mailSupportOpened`).
- **Frontend effect:** the warning banner (D15) disappears; the operator's console session for this store ends; the Audit log shows the support rows by operator name.
- **States:** open, closed, done ("Support access ended"), error line, read-only (no End button for a role with `audit.read` but not `team.manage`, which cannot occur today), history empty.
- **Proof:** `test:support-access` (34 checks across both sides, token single use, support session ends on logout and on revoke), `test:support-reads`; `drill:support-access`, `drill:settings` (banner appears for the signed-in admin, not on the sign-in page).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** a merchant cannot turn support access off in advance or require approval before an operator may open a grant; no choice of scope or duration; no per-action log of what the operator looked at (the Audit log shows grant rows, not page views); the card exists only for owner and admin.

#### Billing

##### D46. Billing: your plan, status and usage — `/admin/billing`
- **Feature:** `app/(console)/admin/(authed)/billing/page.js:17`, `components/admin/billing/BillingPanel.js`; `GET /api/admin/billing` (`app/api/admin/billing/route.js:20`); `lib/admin/billing-view.js:23` (`buildBillingView`), `lib/billing-state.js`.
- **Who:** `settings.read` (owner, admin). Staff and support get the no-access page and no billing data.
- **What it does:** shows the plan and its status badge (Active, Payment overdue, Checkout paused, Free plan), the renewal date, a "Approve the payment with Razorpay" button when a first payment awaits approval, a note when Storeasy's team adjusted limits ("Storeasy's team adjusted X for you, until D"), and "Usage this month": orders (counted from this store's `orders` since the first of the month, UTC) and any other metered limit, each with a bar, "nearly there" at 80% and "over" at 100%. "Going over a limit warns you; it never stops a sale."
- **Backend:** `ensureDefaultPlans`, `listPlans`, `subscriptionFor`, `entitlementsFor`, `usageTotals` (reads `usage_events`), the tenant's billing snapshot (`config.billing`), `billing_events` (latest 20). Control plane only; `supported:false` on the `_default` store.
- **Frontend effect:** a payment overdue past grace pauses checkout on the storefront ("Checkout is paused because a payment is overdue"; `billingDegraded`, `billing-state.js:15-20`); browsing and content stay up. In grace there is a warning on this page only.
- **States:** `supported:false` ("Billing isn't available for this store"), degraded (destructive alert), in grace (warning), no plan ("No plan bought yet: your store runs on the Free plan's limits"), empty usage ("This plan has no limits to count"), `Back to onboarding` when opened from step 4.
- **Proof:** `test:billing` (plan catalog, lifecycle, grace to degraded, snapshot, usage warnings), `test:platform-billing` (the merchant view and override line), `test:settings-ui`; `drill:settings` (staff and support see no-access on billing).
- **Status:** Partial. Verified: suite.
- **Gaps:** the seat limit (`staff_seats`) is listed as a plan feature and matches the usage meter pattern but is never counted, so it reads "0 of N" or is missing (defect 2); no limit is enforced anywhere (warn only); no invoices or receipts to download, no GST invoice, no billing address or GSTIN, no billing contact or "bill to" entity, no payment-method update, no cancel button, no proration or upgrade preview, no usage history by month, no usage alerts by email.

##### D47. Billing: "Subscribe" or "Switch to Free"
- **Feature:** plan cards and confirm dialog in `BillingPanel.js:46-62`, `POST /api/admin/billing {action:"subscribe", plan}` (`route.js:26-60`), `startSubscription` (`lib/platform/billing.js:254`).
- **Who:** `settings.write` (owner, admin); the button is a `RoleGate`.
- **What it does:** asks first ("₹X a month, from the next cycle. Razorpay asks you to approve the first payment."). A free plan switches at once; a paid plan creates a Razorpay subscription and the page offers "Approve the payment with Razorpay" (opens the hosted authorisation page in a new tab); the plan starts once Razorpay confirms (webhook). The previous subscription is ended or queued for cancellation at the provider in the same batch.
- **Backend:** refuses a plan the store is already on (422); a paid plan or any change involving a provider subscription needs the provider configured, else 503 and the founder sees "Paid plans can't be bought yet: Storeasy's team is still setting up payments for plans. Nothing was charged." (`BILLING_UNCONFIGURED`); a failed start is audited (`auditStartFailed`) and answers 502 or 409 `BILLING_CONFLICT`; success writes `subscriptions` in one batch, audits `settings.write` resource `billing:subscribe:<plan>` and `auditStart`. External service: Razorpay subscriptions API (`lib/platform/razorpay-billing.js`). Only what the founder needs is returned (never Razorpay's error text).
- **Frontend effect:** the plan, entitlements and (via the billing snapshot) the storefront's checkout gate follow the subscription's state.
- **States:** confirm, busy, success toast, 503 words, 409 conflict words, 502 words. The three platform Razorpay variables are not set in production today (platform atlas), so every paid subscribe currently ends at the 503 words.
- **Proof:** `test:billing` (lifecycle by synthetic provider events), `test:platform-billing`, `test:permissions` (route probe); no drill covers a subscribe, and no suite calls the merchant POST with a configured provider.
- **Status:** Partial. Verified: suite for the lifecycle; the merchant route to a live provider: code-read. Env-gated: paid plans need `PLATFORM_RAZORPAY_KEY_ID`, `PLATFORM_RAZORPAY_KEY_SECRET` (and the webhook secret).
- **Gaps:** no cancel or pause; no downgrade date control; no annual billing; no coupons; no invoice email; the Free confirm text says "from the next cycle" but a store with no provider subscription is switched immediately (`billing.js:290-302`, defect 12); no tax (GST) shown on prices.

##### D48. Billing: charges and refunds
- **Feature:** the "Charges and refunds" card in `BillingPanel.js`, from `billing_events` (latest 20, zero amounts hidden).
- **Who:** `settings.read` (owner, admin).
- **What it does:** a list of charges and refunds with date, kind, and signed rupee amount ("−₹X" for a refund). Amounts are the provider's confirmed events.
- **Backend:** `billing_events` (`type`, `amount`, `occurred_at`, `payment_id`); `payment_id` is returned but not shown.
- **Frontend effect:** none.
- **States:** empty ("No charges yet").
- **Proof:** `test:billing` (signed-amount ledger), `test:platform-billing`.
- **Status:** Working. Verified: suite.
- **Gaps:** no invoice or receipt link or PDF, no GST breakup, no filter, export or older than 20 rows, no payment reference shown, no failed-payment detail.

#### Integrations

##### D49. Integrations — `/admin/integrations`: provider list and "Test"
- **Feature:** `app/(console)/admin/(authed)/integrations/page.js:18`, `components/admin/integrations/IntegrationsList.js`; `GET` and `POST /api/admin/integrations` (`app/api/admin/integrations/route.js:17`, `:23`); `lib/integrations.js:43` (`integrationStatus`), `:119` (`testIntegration`).
- **Who:** `settings.read` for the page, the list and "Test" (owner, admin; Test is a POST under a read action, so it also gets the same-origin check).
- **What it does:** one card per provider with a status badge (Connected, Not connected, Not working after a failed test, "App removed from Shopify", "Not sending: no mail provider", "Run by Storeasy"), plain facts (store domain, live/test mode, webhook secret saved, last update from Shopify, last event sent, "Needs reconnecting since") and where to set it up. Providers: Shopify, Razorpay, Google Analytics 4, Meta, Search (Typesense, platform-level), Email (platform-level). "Test" per provider: Shopify (`shop { name myshopifyDomain }`), Razorpay (list one order), Search (health URL), Email (sends a test message to `delivered@resend.dev`); GA4 and Meta have no test (no side-effect-free call exists).
- **Backend:** `integrationStatus()` reads tenant config and secret presence, `webhook_inbox.received_at` (latest Shopify webhook), `events.ga4_sent_at` and `meta_sent_at`; `testIntegration` returns plain words and logs the raw error. Presence flags only; no secret value leaves the server. A test stores nothing and is not audited.
- **Frontend effect:** none outside the console.
- **States:** per-card test result alert (working or not working with words); testing spinner; errors from the route in words; database failures as 5xx.
- **Proof:** `test:settings-ui` (the page hands over no secret), `test:permissions` (`integrations` GET, `test` and `revoke` variants), `test:console-kit`; `drill:settings` (staff and support see no-access). No suite tests `testIntegration` against fakes for every provider.
- **Status:** Working. Verified: suite (gating, no secrets); the test calls: code-read.
- **Gaps:** read-only registry: only Shopify, Razorpay, GA4, Meta, search and email are listed; no marketplace of integrations, no webhook endpoints for the merchant, no API keys or OAuth apps for the merchant's own tools, no connection health history or alerts, no WhatsApp, SMS or shipping-carrier connections here (apps have their own screen), and no per-integration logs.

##### D50. Integrations: "Disconnect"
- **Feature:** the Disconnect button and confirm in `IntegrationsList.js:65-70`, `POST /api/admin/integrations {action:"revoke", provider}` (`route.js:26-31`), `revokeIntegration` (`lib/integrations.js:172-183`).
- **Who:** `settings.write` (owner, admin); a `RoleGate`.
- **What it does:** deletes the stored keys for Shopify, Razorpay, GA4 or Meta (asks first: "The saved keys … are deleted. Anything that uses them stops until you connect it again."). Search and Email cannot be disconnected (platform level).
- **Backend:** `patchTenant` sets the provider's secrets and config keys to null (`REVOKE_MAP`, `integrations.js:162-167`; Shopify: admin, refresh and storefront tokens, scopes, connected-at/by, token expiries); audit `integration.revoke` resource `integration:<provider>` diff of the cleared key NAMES. Queued jobs that need the keys then fail into backoff and dead-letter. It does NOT call Shopify to remove the app or webhooks, and does not clear Shopify's `client_id`, `client_secret` or the store domain.
- **Frontend effect:** checkout loses card payments (Razorpay); GA4 or Meta forwarding stops; Shopify sync and order pushes fail.
- **States:** confirm dialog; success toast; the card flips to "Not connected".
- **Proof:** `test:permissions` (variant `revoke`), `test:settings-ui`; no test of revoke followed by the onboarding step, and no drill.
- **Status:** Partial. Verified: code-read. After disconnecting Shopify the only documented way back is onboarding step 1, which reads "done" and shows no Connect control when the store already has products (D18; defect 1).
- **Gaps:** no soft-disconnect or pause; no Shopify-side revoke; no "reconnect" button on the card; no confirmation of what stops; no audit of the values removed (names only).

##### D51. Integrations page: contact inbox, failed contact mail and the email log
- **Feature:** three cards at the bottom of `IntegrationsList.js`, data from `lib/notifications.js` (`listContactMessages({limit:20})`, `listNotifications({limit:20})`).
- **Who:** `settings.read` (owner, admin); no separate action.
- **What it does:** "Contact messages that didn't reach you" (shopper contact-form messages whose email to the support address failed, with the shopper's name, email, text and the reason); "Contact inbox" (the latest 20 messages with an Emailed/Saved/Didn't send badge); "Emails sent by your store" (the latest 20 queued emails with subject, recipient and status, flagged "Not really sent" for the mock provider).
- **Backend:** reads the store database (`contact_messages`, `notifications`). Not audited.
- **Frontend effect:** none; it shows what the storefront's contact form and mail queue did.
- **States:** empty copy for each card; failed items in danger text.
- **Proof:** `test:settings-ui` (the page hands over only the roles' data); no suite for the lists themselves was found.
- **Status:** Partial. Verified: code-read (gating: suite).
- **Gaps:** this is a read-only list with a 20-row cap: no reply, assign, mark handled, search, paging, filter or export; shopper emails and messages sit under "Integrations", where a merchant will not look for an inbox; no unread count in the nav; no email template editor or sender settings.

---

### Every page and route in this area

**Pages** (`app/(console)/admin/…`, plus the marketing signup page the handoff starts from):

| Path | File | Record |
|---|---|---|
| `/admin` | `(authed)/page.js` | D10 |
| (shell for every `/admin/**` page) | `(authed)/layout.js`, `(authed)/loading.js`, `(authed)/error.js` | D11 |
| `/admin/login` | `(auth)/login/page.js` | D1, D2 |
| `/admin/reset` | `(auth)/reset/page.js` | D3 |
| (frame for login and reset) | `(auth)/layout.js` | D15 |
| `/admin/accept-invite` | `(invite)/accept-invite/page.js`, `(invite)/layout.js` | D4 |
| `/admin/handoff` | `(handoff)/handoff/page.js`, `(handoff)/layout.js` | D5 |
| `/admin/onboarding` | `(authed)/onboarding/page.js` | D17 to D26 |
| `/admin/settings` (Details) | `(authed)/settings/page.js`, `settings/layout.js`, `settings/loading.js` | D27, D28, D29 |
| `/admin/settings/checkout` | `settings/checkout/page.js` | D30, D31 |
| `/admin/settings/shipping` | `settings/shipping/page.js` | D32 |
| `/admin/settings/markets` | `settings/markets/page.js` | D33 |
| `/admin/settings/domains` | `settings/domains/page.js` | D34 |
| `/admin/settings/tracking` | `settings/tracking/page.js` | D35 |
| `/admin/settings/sync` | `settings/sync/page.js` | D36 |
| `/admin/settings/privacy` | `settings/privacy/page.js` | D37 |
| `/admin/settings/audit` | `settings/audit/page.js` | D38 |
| `/admin/settings/help` | `settings/help/page.js` | D39 |
| `/admin/settings/team` | `settings/team/page.js` | D40 to D45 |
| `/admin/billing` | `(authed)/billing/page.js` | D46 to D48 |
| `/admin/integrations` | `(authed)/integrations/page.js` | D49 to D51 |
| `/admin/releases` | `(authed)/releases/page.js` | a redirect to `/admin/dashboard#publishing` (belongs to the dashboard section) |
| `/signup` (marketing host) | `app/(console)/signup/page.js` | D6 |

**Routes in my list** (`app/api/admin/…/route.js`):

| Route | Methods | Action | Record |
|---|---|---|---|
| `login` | POST | none | D1 |
| `logout` | POST | none | D7 |
| `recover` | POST | none | D2 |
| `reset` | POST | none (token) | D3 |
| `accept-invite` | GET, POST | none (token) | D4 |
| `handoff` | POST | none (token) | D5 |
| `maintenance-pass` | GET | none | D9 |
| `team` | GET, POST | `team.manage`, `team.owner` | D40 to D44 |
| `settings` | GET, PUT | `settings.read`, `settings.write` | D28 to D35 |
| `domains` | GET, POST | `settings.read`, `settings.write` | D34 |
| `audit` | GET | `audit.read` | D38 |
| `billing` | GET, POST | `settings.read`, `settings.write` | D46, D47 |
| `integrations` | GET, POST | `settings.read`, `settings.write` | D49, D50 |
| `onboarding` | GET, POST | `storefront.read`, `settings.write` | D17, D25 |
| `stores` | GET | `storefront.read` | D13 |
| `help` | GET | `settings.read` | D39 |
| `support-access` | GET, POST | `audit.read`, `team.manage` | D45 |
| `shopify/connect` | POST | `settings.write` | D18 |
| `shopify/callback` | GET | `settings.write` | D18 |

**Routes outside my list that my screens call** (traced here only as far as the screen needs; the owners are other atlas sections): `privacy` GET (D37), `sync` GET and POST (D19, D36), `first-run` GET and POST (D20), `brand-step` GET and POST (D21), `policy-start` POST (D24), `documents` PUT (D26), `media` GET and POST (Brand logo picker), `refs` GET (shared RefPicker). Also in this folder but not mine: `support-entry` (the operator's side of D45; platform atlas section 7).

**Library, component and test files for this area:** `lib/admin-auth.js`, `lib/platform/{authz,identity,sessions,support,audit,billing,domains}.js`, `lib/admin/{nav,settings,settings-sections,team,stores,billing-view,notices}.js`, `lib/onboarding/{steps,service,connect,connect-words,open-step,snapshot}.js`, `lib/integrations.js`, `lib/billing-state.js`; `components/admin/{auth,shell,onboarding,settings,team,billing,integrations,signup,shared}/**` and `components/admin/HandoffSignIn.js`.

---

### Routes with no UI caller

- `GET /api/admin/stores` has no caller: the switcher is fed by `listMyStores()` in the layout (`(authed)/layout.js:66`). Only suites call the route (`test:console-shell`, `test:permissions`).
- `GET /api/admin/settings`, `GET /api/admin/billing`, `GET /api/admin/integrations` and `GET /api/admin/support-access` have no console caller: each page reads the same lib function on the server and the screen only POSTs or PUTs back. They are API surface covered by `test:permissions`, and a second way to read the same data.
- `GET /api/admin/team` is called only by "Try again" after a failed first read (`TeamPage.js:77`).
- `GET /api/admin/maintenance-pass` is called by the storefront's maintenance page (`app/(storefront)/layout.js`), not by the console.
- `pnpm invite:create` (`scripts/invite-create.js`) mints invites from a terminal with no console screen; it is the operator-free way to add the first member to a store that has none.

### UI with no working backend

- **Reconnect Shopify after "Disconnect"** (D50): the Integrations card and onboarding step 1 both promise a way back, but step 1 hides every control when the store already has products and no uninstall or reauth flag (D18, defect 1).
- **Staff-seat meter** (D46): the plan card lists `staff_seats`, and `quotaStatus` would draw a meter, but nothing counts members into it (defect 2).
- **"Primary" domain badge** (D34): the flag and `config.primary_host` are written by the operator, and nothing reads them.
- **"Setup sign-in password"** (D29): saves, but the value is read only by the bootstrap path.
- **"Email Storeasy's team"** (D39): a hard-coded `mailto:` with no ticket, form or reply tracking.
- **"Needs Storeasy's team"** privacy requests (D37) and **"ask Storeasy's team to add a domain"** (D34): the console shows the request or the instruction but has no way to raise one.
- **"Not set up"** mail (D41, D49): the invite link is shown for copying, because the console has no mail setup of its own; setup is operator-side.

---

### Enterprise gaps, ranked

Ranked by how often an enterprise security review or buyer asks for it, then by how much of the console it touches. Each is a gap; none is a defect in what exists.

1. **No SSO and no 2FA for merchants.** No SAML, OIDC or social sign-in; no TOTP, passkeys or recovery codes for merchant users (operators have TOTP, `identity.js:287-367`; the merchant login never checks it). No IP allow-list, no domain-restricted joining, no SCIM provisioning. D1, D4.
2. **No session management or account security screen.** No session list, no "sign out everywhere", no idle timeout (7-day absolute), no password change while signed in, no profile (name, email), no new-device alert, no failed-login visibility. D7, D8, D14.
3. **Roles are four fixed levels.** No custom roles, per-area permissions, approval workflows for publishing or key changes, or role-by-store matrices for agencies with many stores. Admin equals owner except for `team.owner`; staff can edit but never publish or see settings. D40.
4. **Audit log is thin and closed.** Settings rows hold key names, not before and after values; no export, API, SIEM stream or retention control; sign-out, failed sign-ins and resets are not recorded; best-effort writes can be lost; only owner and admin can read it. D38.
5. **No tax, invoices or legal entity profile.** No GSTIN, PAN, registered address, invoice numbering, GST invoices for Storeasy's own charges, billing contact, payment-method update, cancel button or usage history. D28, D46, D48.
6. **No API keys or developer access for the merchant** in this area (no personal or store API tokens, no webhook endpoints, no scopes screen; Apps owns plugin tokens). D49.
7. **No data export, backup or portability** (store settings, team, audit, privacy requests, orders from here) and no data-subject request tooling (privacy is read-only). D37.
8. **No notification preferences.** Nobody chooses which emails (orders, low stock, failed payments, support access, plan limits, team changes) go to whom; Integrations shows the email log but not rules. D14, D51.
9. **No localisation of the admin or the store settings.** English-only console, free-text timezone, no default store language or per-market language, no number or date format preferences. D28, D30, D33.
10. **Setup depends on Storeasy's operators.** Shopify connect needs an operator-prepared app; domains are added by operators; paid plans cannot be bought until operators configure Razorpay; privacy requests may need operators; support is a `mailto:`. D18, D34, D47.
11. **Plan limits are meters, not rules.** Orders and seats warn only; seats are not counted. D46.
12. **Multi-store and agency features are missing.** No cross-store sign-in (one sign-in per host), no organisation level, no shared team across stores, no consolidated billing. D13.

---

### Possible defects to verify

Found by reading the code; none was run. Numbers are used in the records above.

1. **Disconnecting Shopify strands the store (D18, D50).** `revokeIntegration("shopify")` clears the tokens and `shopify_connected_at` but leaves the Shopify app credentials and the shop address, so the address stays locked. Onboarding step 1 stays "done" when the store already has products (`steps.js:125`, `done = tokenOk || sync.hasComplete || products > 0`), no reconnect flag is set (only an uninstall webhook or a failed token refresh sets one, `lib/shopify-admin.js:124`), and `ConnectPanel.js` hides the Connect button when `step.state === "done" && !facts.reconnect` (about line 110). Result: the Integrations page and the Import step both say "reconnect from step 1", and step 1 offers nothing to press. Needs an operator or a database edit.
2. **Seat limit is shown but never counted or enforced (D46, D41).** `staff_seats` is a plan feature (`lib/platform/billing.js:49-52`: 2, 5, 15, 40). `quotaStatus` treats `*_seats` as a meter (`billing-state.js:44`), but `buildBillingView` passes only `orders_per_month` and `usage_events` totals (`billing-view.js:56`), nothing records seats, and the team route never checks a limit. A Free store with six members shows "0 of 2" (or no row), and the sixth invite goes through.
3. **The "Setup sign-in password" card misleads (D29).** It sits on the Details form of every store; in a store with members the value is never used (`login/route.js:77-80`), and the toast claims "every other session is signed out" (`SaveBar.js:49`) when member sessions are untouched (the route says so itself, `settings/route.js:79-82`). Meanwhile no signed-in member can change their own password at all.
4. **Reset allows weaker passwords than invites (D3).** `reset/route.js:22` checks only length at least 8; `passwordProblem` (`identity.js:53-60`: at most 200 characters, not the email) runs only in `acceptInvite`. A reset can set a password equal to the account email, or one thousands of characters long (scrypt hashes whatever it is given).
5. **Account lockout can be triggered by anyone (D1, D4).** The throttle key `login:<email>` counts every attempt from any address (`login/route.js:45`, 10 per 15 minutes); a script that knows an owner's email can keep them locked out. The same key is spent by invite acceptance (`identity.js:459`). Every distinct email tried also adds a `login_limits` row that nothing prunes except its own reuse.
6. **Handoff spends the token before it is sure to succeed (D5).** `consumeInvite` runs first (`handoff/route.js:36`); a database error afterwards (no `try/catch` here, unlike accept-invite) answers 500, the page then offers "Try again" with the same token, and the retry says "expired or already used". The window is small, but the founder is on their first screen.
7. **Two store names (D28, D13, D44).** Details edits `config.site.name` only (`settings/route.js:55`, `patchTenant` is not given `name`); the registry name `tenants.name` is not changed. The shell and storefront show the new name; the store switcher (`stores.js:51`), invite emails (`team/route.js:52`), the transfer confirmation (`:166`) and the platform console show the old one. A founder who renames the store is asked to type the old name to transfer ownership.
8. **Primary domain is cosmetic (D34).** `setPrimaryDomain` writes `config.primary_host` and `domains.is_primary` (`domains.js:131-141`; its own header says the redirect is deferred); a search of `app/`, `lib/` and `components/` finds no reader outside the domains lib and the operator route.
9. **Hard-coded support address (D39).** `HelpPanel.js:45` links to `support@storeasy.app`; the production site is `storeasy.in`. Confirm the mailbox exists, or read it from `PLATFORM_SUPPORT_EMAIL`.
10. **Settings audit rows hold no values (D38).** `settings/route.js:61-71` stores `config_keys` and `secret_keys` only, plus rate changes for markets. A changed shipping rate, support email or checkout mode cannot be reconstructed from the audit log.
11. **Audit gaps (D1, D7, D38).** Failed sign-ins and sign-outs are never audited; password-reset requests are not audited (only the completed reset); audit writes are best effort (`audit.js:64-67`) and no route here passes `strict`.
12. **Free-plan copy (D47).** The confirm says the store "moves to the Free plan's limits from the next cycle", but `startSubscription` ends a store's non-provider subscription at once (`billing.js:290-291,298-302`). If a Razorpay subscription exists the old one is cancelled at the provider, which can be at cycle end. The words are right in one case and wrong in the other.
13. **Recovery link from the Host header; recover uses an in-memory rate limit (D2).** The link host is `request.headers.get("host")` (`recover/route.js:44`). `tenantHandler` has already resolved that host to the store, so the exposure is low, but a proxy that forwards an unexpected Host would mail it. `rateLimit` (not `rateLimitAsync`) means each server instance counts separately; the per-email throttle in the control plane is what holds the line. Earlier reset links stay valid after a new request, and a link minted on one store host works on any (`acceptReset` ignores the invite's `tenant_id`).
14. **No rate limit on invites (D41).** `team/route.js:113-134` sends an email to any address for any `team.manage` caller with no per-hour cap; a compromised admin can use the platform's sender to mail arbitrary addresses.
15. **Non-atomic resend and best-effort logout (D42, D7).** Resend is revoke then invite from the browser; if the second call fails the invite is gone. Logout swallows a failed request and still navigates, so the session can remain valid on the server.
16. **Onboarding counts run on every page for every role (D12).** `BADGES.onboarding` calls `onboardingProgress()` (`(authed)/layout.js:31-35`), which reads `sync_runs`, `products`, `catalogSyncStatus`, the design, the CMS mode and `release_state` on each console render while the store is closed (and `liveOpen` thereafter). It is best effort, but it adds several queries to every navigation during the days a founder is setting up.
17. **Visiting the Brand step writes drafts (D20).** `useStarterStore` posts `POST /api/admin/first-run` by itself once. It stays inside "drafts only", but a page view causes a write and, for a role that can edit, audit rows from the documents layer.
18. **Sign-in loses the page you wanted (D1).** `redirect("/admin/login")` (layout and every page) carries no return path, and the form always goes to `/admin` (`LoginForm.js:38`); a deep link to an order or a team page lands on the dashboard or onboarding after sign-in.
19. **Test holes.** No suite or drill covers: the recover email text and link; the merchant domains POST (ownership check, two audit rows); the merchant billing subscribe route against a configured provider; `testIntegration` for any provider; revoke followed by onboarding; the Help payload; the Integrations inbox and email-log lists. `drill:settings` does not exercise Markets, Team or Billing as an admin (it checks staff and support only for Billing).

---

### Audit rows this area writes

(`audit_log`, control plane, scoped to the store. `action` is the column; "resource" and "diff" as stored.)

| Action | Written by | Resource | Diff |
|---|---|---|---|
| `auth.login` | sign-in, handoff | none | `{method: "session"\|"bootstrap"\|"handoff"}` |
| `auth.password_reset` | reset | none | none |
| `team.invite_accepted` | accept-invite | none | `{role, existingAccount}` |
| `team.manage` | invite, role, remove, revoke-invite | `invite:<email>`, `member:<id>`, `invite-revoked:<id>` | `{role}`, `{role, targetWasOwner}`, `{removed, targetWasOwner}`, `{email, role}` |
| `team.owner` | the same, when an owner is involved; transfer | `member:<id>`, `invite:<email>`, `ownership:<from>→<to>` | as above; `{from, to, fromRole:"admin"}` |
| `settings.write` | settings PUT, domain verify, onboarding test-order mark, billing subscribe, Shopify domain and connection | `settings`, `domain:<host>`, `onboarding:test_order`, `billing:subscribe:<plan>`, `shopify:domain`, `shopify:connection` | key names, `{verified}`, `{done}`, `{status}`, `{from,to}`, `{shop,scopes,missing}`; markets add `rate_changes` |
| `domain.verified` | `verifyDomain` | `domain:<host>` | `{method:"dns-txt"}` |
| `integration.revoke` | integrations revoke | `integration:<provider>` | `{cleared:[key names]}` |
| `sync.run` | sync POST | none | `{run, action}` |
| `storefront.write` | policy-start | `document:<id>` | `{op, kind}` |
| billing start rows | `auditStart`, `auditStartFailed` | by `lib/platform/billing.js` | result and error words |
| `support.*` | operator side; support-access end | by `lib/platform/support.js` | grant id and reason (operator-only parts hidden from the store) |

Not audited: sign-out, failed sign-in, reset requests, integration tests, every read.

---

### Proof map (suites and drills covering this area)

| Suite or drill | Covers |
|---|---|
| `test:permissions` (`scripts/test-permissions.js`, route table `scripts/support/admin-routes.js`) | every route in this area as every role; exempt-route rules for login, logout, recover, reset, accept-invite, handoff, maintenance-pass |
| `test:authz` | role matrix, `requireAdmin`, final-owner protection, instant revocation, redacted audit |
| `test:identity` | scrypt, sessions, bootstrap and legacy, TOTP (operators), invites, resets, throttle |
| `test:team`, `drill:team` | D4, D40 to D44 |
| `test:support-access`, `test:support-reads`, `drill:support-access` | D45, D15, read-only reads |
| `test:console-shell`, `drill:shell` | D11 to D16 |
| `test:settings-ui`, `test:admin-console`, `drill:settings` | D27 to D39, D46, D49 (gating, secrets, audit) |
| `test:shipping`, `test:markets`, `test:payment-recovery`, `test:privacy` | D32, D33, D31, D37 and D35 |
| `test:onboarding`, `test:shopify-connect`, `test:onboarding-brand`, `test:onboarding-open`, `test:first-run`, `test:brand-step`, `test:policy-start`, `test:first-sync`, `test:sync-generations` | D17 to D26, D19, D36 |
| `drill:connect`, `drill:p6` (onboarding, open-step, brand, import, generate, empty, open) | D18, D17, D22 to D26, D19, D20, D21 |
| `test:billing`, `test:platform-billing` | D46 to D48 (lifecycle and merchant view) |
| `test:logout-preview` | D7 |
| `test:signup`, `test:signup-provision`, `drill:signup` | D5, D6 |
| `test:maintenance`, `drill-maintenance-edge` | D9 |
| `test:platform-core`, `test:tenant-ops` | `verifyDomain` (D34) |


---

## E. Apps, plugins and AI

Store admin (`/admin`), the Apps area, the six first-party plugins, the Copilot, AI insights and the plugin system underneath them. Traced from code at `main` (commit `9bcea6a1`, version 1.2.2) in one read-only pass. Paths are relative to the repo root. **Nothing here was run on the local harness in this pass.** Every status says how it was checked (`code-read`, `suite`, `drill`). No suite or drill in this area calls Meta, Shiprocket, Anthropic or any customer endpoint for real; they use stubs, fixtures or loopback (see "Proof" in each record).

### Facts that apply to every record in E

- **Roles** (`lib/platform/authz.js:19-22`): `apps.read`, `reviews.read`, `subscriptions.read`, `storefront.read` are in `SUPPORT`, so every role holds them. `reviews.moderate`, `subscriptions.manage`, `storefront.write`, `offers.write` start at **staff**. `apps.manage` and `audit.read` start at **admin** (owner inherits). So **staff cannot install, turn off, change settings or see Activity; staff can run the Copilot, moderate reviews and pause or cancel subscriptions.** Support is read-only everywhere.
- **Gate:** every admin route calls `requireAdmin(request, action)` (`lib/admin-auth.js:153`). A write action, or any non-GET, also needs the same origin (403 otherwise). A legacy "bootstrap" cookie acts as owner; an operator under a support grant acts as `support` (`admin-auth.js:162-175`).
- **Pages** do their own role check and render `NoAccess` (`app/(console)/admin/(authed)/apps/page.js:22`). Buttons use `RoleGate` (hidden or `aria-disabled` with a reason); the route refuses regardless.
- **Redaction:** `redactsPii(role)` is true only for `support` (`lib/admin/order-view.js:14`). Support gets masked webhook URLs, no delivery payloads, a fixed delivery error sentence, masked WhatsApp phones, no review emails or order ids, no subscription customer details.
- **Audit:** app writes go through `lib/platform/audit.js` with resource `app:<install id>` (control plane `audit_log`). Actions: `apps.install | enable | disable | uninstall | settings | placement | create_custom | endpoint_saved | endpoint_allowlist_changed | secret_rotated | endpoint_paused | endpoint_resumed | endpoint_auto_paused | test_event_sent | delivery_resent | scopes | token_create | token_revoke | api_call | shiprocket_token_rotate | whatsapp_template_save | whatsapp_template_approve`. Audit is best effort except `apps.api_call`, which is `strict` (a failed row means a 503 and no data, `lib/plugins/api-auth.js:48-70`).
- **Cache:** every install or placement write invalidates the store's `plugins` cache tag (`installs.js:204-210`); the storefront placement read is per request (`placement.js:113-117`).
- **Env vars in this area:** `ANTHROPIC_API_KEY` (or `OPENAI_API_KEY` or `GEMINI_API_KEY`), `AI_PROVIDER`, `AI_MODEL`, `AI_INSIGHTS_MODEL`; `WHATSAPP_PROVIDER` (`meta` | `stub`); `SHIPROCKET_PROVIDER` (`live` | `stub`); `UPSTASH_REDIS_REST_*` (shared rate limits); `PLATFORM_SECRET`/crypto key (secrets at rest); `CRON_SECRET` and a minute tick (`vercel.json`, `.github/workflows/jobs-tick.yml`). Per-store tenant config: `ai_daily_tokens`, `ai_budget_tokens`, `merchant_timezone`.
- **What is real in production today** (from the config, not from a run): Apps, Trust badges, Reviews and Subscriptions need no outside service. WhatsApp sends nothing in production unless `WHATSAPP_PROVIDER=meta` is set (the stub is refused in production). Shiprocket calls the live API in production by default (`SHIPROCKET_PROVIDER` empty means `live`, `lib/couriers/shiprocket.js:52`) but only once a founder has saved credentials. The Copilot and Insights need a provider key.

Contents of E: [E1-E9 Apps area](#e1) · [E10-E16 Custom apps, webhooks, API](#e10) · [E17-E22 Plugin system](#e17) · [E23 Trust badges](#e23) · [E24-E27 Reviews](#e24) · [E28-E30 Subscriptions](#e28) · [E31-E37 WhatsApp](#e31) · [E38-E42 Shiprocket](#e38) · [E43-E49 Copilot and AI](#e43) · [Plugin table](#plugin-table) · [Files](#every-pagejs-and-routejs-in-this-area) · [No UI caller / no backend](#routes-with-no-ui-caller) · [Enterprise gaps](#enterprise-gaps-ranked-for-this-area) · [Possible defects](#possible-defects)

---

### E1. Apps: Installed tab (`/admin/apps`)
- **Feature:** Installed apps list. `app/(console)/admin/(authed)/apps/page.js:18-29`, `components/admin/apps/AppsList.js`, loading skeleton `apps/loading.js`.
- **Who:** `apps.read` (support and up, `authz.js:19`). Page check `apps/page.js:22`; `GET /api/admin/apps` (`app/api/admin/apps/route.js:25-27`). Support sees the list and every link.
- **What it does:** a table of every live install (first-party and custom): name, a "Custom" badge, status badge (On, Off, "Turned off by Storeasy"), installed by, installed date. A row opens the app page. Opens on the Installed tab when anything is installed, else on Browse. "Create custom app" button sits in the header (E10).
- **Backend:** `listInstalls()` (`lib/plugins/installs.js:129`) reads `plugin_installs` where `status <> 'uninstalled'`, resolves each plugin's kill flag (`isKilled`, `installs.js:65`), and installer names (`namesFor`). `view()` (`installs.js:104`) returns settings without secrets and each secret as set or not set only. No audit row (read).
- **Frontend effect:** none on the storefront.
- **States:** empty ("No apps installed yet", button to Browse); loading skeleton; a database failure surfaces the page error boundary (`tfetch`); kill-switched apps show the warning badge.
- **Proof:** `test:apps` (routes as every role, 401 signed out); `drill:apps` stage `install`. Stubbed: no outside service.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no search, filter or sort; no per-app health (failed deliveries, last error) on the list; no usage or billing column; no "update available" (a manifest version is stored at install, `installs.js:232`, and never compared later).

### E2. Apps: Browse tab (the catalog)
- **Feature:** `components/admin/apps/AppCatalog.js`; data from `catalogView()` (`installs.js:137`).
- **Who:** `apps.read`. The Install button needs `apps.manage` (`RoleGate`, `AppCatalog.js:52`); staff and support see it disabled with "Only an owner or admin can install apps or change them." (`app-words.js:2`).
- **What it does:** one card per catalog plugin: icon, name, author, summary. Installed apps show "Installed" and an Open link. An app Storeasy has turned off shows "Not available right now (Turned off by Storeasy)". Otherwise Install opens E3.
- **Backend:** `catalog()` is the code-defined list `BUILT_IN` (`lib/plugins/catalog.js:19-31`): trust-badges, reviews, subscriptions, whatsapp, shiprocket, ai-copilot. Kill flag `ff_plugin-<id>` read through `flagEnabled(...)` per plugin (`installs.js:87-91`).
- **Frontend effect:** none by itself.
- **States:** empty ("There are no apps to install yet"); killed app has no Install.
- **Proof:** `test:apps` (catalog contract, kill-switch flag keys); `drill:apps` install stage.
- **Status:** Partial. Verified: suite, drill. The catalog is six first-party apps compiled into the product.
- **Gaps:** no marketplace or third-party listings, no categories, search, screenshots, reviews, pricing, install counts, vendor pages, or "request an app". Adding a plugin means a code deploy. Custom apps (E10) are the only third-party path and have no listing or review step.

### E3. Install an app
- **Feature:** `components/admin/apps/InstallDialog.js`; `POST /api/admin/apps { install: { pluginId, scopes } }` (`app/api/admin/apps/route.js:36-54`).
- **Who:** `apps.manage` (admin, owner; `authz.js:21`). Staff and support get 403.
- **What it does:** shows the app description and each permission in plain words (or "It can't see your orders or customers."), then "Approve and install". The scopes sent are the ones shown; the server refuses (409 `SCOPES_CHANGED`) if the manifest now asks for different ones. On success it opens the app page.
- **Backend:** `installPlugin` (`installs.js:214-254`): 404 unknown plugin; `refuseIfKilled` fails **closed** (503 `KILL_SWITCH_UNKNOWN` when flags can't be read, 409 `TURNED_OFF_BY_STOREASY`, `installs.js:77-85`); inserts `plugin_installs` (`status enabled`, `kind first_party`, default settings, `granted_scopes`); unique partial index gives 409 `ALREADY_INSTALLED` to a second concurrent install; `ensurePlacements` writes one **Off** `plugin_placements` row per block (`placement.js:262`); audit `apps.install`; cache invalidation.
- **Frontend effect:** the app is **On** at once for event-driven plugins (a Reviews install begins receiving `order.fulfilled`; a WhatsApp install begins receiving order events). Blocks stay Off until placed live (E8). The Subscriptions "Subscribe and save" choice appears on eligible product pages as soon as the install is On and an interval is ticked (`lib/subscriptions/pricing.js:47-71`), without a separate placement step.
- **States:** busy label; refusal text in the dialog; 409 and 503 words from the server.
- **Proof:** `test:apps`; `drill:apps` install stage.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** install is immediately live (no staged "installed but paused"); no per-plugin plan or entitlement gating; no install of a pinned version; permission review is one list of three read scopes and does not list the events, outbound hosts (egress) or data the plugin will send. WhatsApp and Shiprocket list `orders.read` ("without customer details") but both read phone, name or tracking data inside the store (server-side), which the dialog does not say.

### E4. App page: overview (`/admin/apps/[id]`)
- **Feature:** `app/(console)/admin/(authed)/apps/[id]/page.js:16-29`, `components/admin/apps/AppDetail.js`, `AppDetail` loading skeleton.
- **Who:** `apps.read`. An unknown or uninstalled id is a not-found (`[id]/page.js:23`). `GET /api/admin/apps/[id]` (`app/api/admin/apps/[id]/route.js:23-34`) returns Activity only to `audit.read` holders (admin, owner).
- **What it does:** shows a "Turned off by Storeasy" banner when killed; name, status badge, description, "What it can see", version, installed by and date. Below it, in order: Settings (E5), Where it shows (E8), Webhooks (E11-E12), API access (E13, custom apps only), the plugin's own card (Shiprocket E41, WhatsApp E33), Activity (E9), Danger zone (E6-E7).
- **Backend:** `getInstall(id, { withActivity })` (`installs.js:163`); custom apps use a synthetic description (`customPlugin`, `installs.js:177`).
- **States:** a plugin removed from the catalog shows "This app is no longer offered" and only Turn off and Uninstall work (`saveSettings` answers 409 `UNAVAILABLE`, `installs.js:295`).
- **Proof:** `test:apps`; `drill:apps`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no changelog or version history, no support contact or docs link per app, no health summary.

### E5. App settings form
- **Feature:** `components/admin/apps/AppSettingsForm.js`; `POST /api/admin/apps/[id] { settings: {...} }` (`[id]/route.js:47`).
- **Who:** `apps.manage` (admin, owner). Staff and support see every field disabled and no Save.
- **What it does:** a form built from the manifest: text, number, boolean (switch), choice (select), list (rows with Add and Remove, up to a max) and **secret** (write-only: "Saved / Not set" badge, Replace, Remove). The whole form saves at once; a sticky Save and Discard bar appears only when something changed; per-field errors show under each field.
- **Backend:** `saveSettings` (`installs.js:291-328`) -> `checkSettings` (`lib/plugins/settings.js:71`): unknown keys refused; errors are per field and never quote a value; secrets encrypted into `secrets_enc` (503 `SECRETS_UNAVAILABLE` if the key is missing); optimistic lock on `updated_at` (409 `CHANGED`); audit `apps.settings` with changed key names and a secret count only. Shiprocket calls `afterShiprocketChange` (drops the cached API token, and PIN answers when the pickup PIN changed, `lib/couriers/caches.js:17`).
- **Frontend effect:** depends on the plugin: Trust badges text on the storefront; Subscriptions discount and intervals on product pages and the cart; Reviews invite emails; WhatsApp caps; Shiprocket delivery estimates.
- **States:** field errors, a route sentence above the bar, 409 conflict with reload advice; typed values are kept on error.
- **Proof:** `test:apps` (secrets write-only, no value quoted); `test:plugin-slots`; `drill:apps`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no "test connection" button (WhatsApp, Shiprocket) so a wrong credential is found only when a send or poll fails; no diff or revert (history is the audit row only); no import or export of settings; a save does not warn when an app is Off or killed.

### E6. Turn an app off or on
- **Feature:** Danger zone buttons in `components/admin/apps/AppDangerZone.js`; `POST /api/admin/apps/[id] { disable: true } | { enable: true }`.
- **Who:** `apps.manage`.
- **What it does:** Turn off stops everything the app does and keeps settings; Turn on resumes with them. Each behind a confirm dialog in plain words. Turn on is disabled when Storeasy has turned the app off.
- **Backend:** `setStatus` (`installs.js:256-283`): optimistic on current status (409 `STATUS_CHANGED`); Turn on re-checks the kill switch (fails closed); sets `disabled_at/by`; audit `apps.disable` or `apps.enable`.
- **Frontend effect:** the storefront read joins on `i.status = 'enabled'` (`placement.js:93`), so every block of an Off app disappears on the next request. Pending deliveries become Skipped ("The app was off", `deliveries.js:~175`); sweeps skip it (`sweeps.js:79`); Reviews' write page and POST answer refused (`reviewsActive`, `lib/reviews/store.js:~44`); the Subscriptions choice and cart pricing stop (`subscriptionSettings` returns null). The WhatsApp Meta webhook still honours STOP for a disabled install (`app/api/whatsapp/webhook/route.js:24`).
- **States:** confirm, busy, 409 stale status, "Turn on" disabled when killed.
- **Proof:** `test:apps`, `test:plugin-slots` (off hides at once), `drill:apps`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no scheduled off, no "pause for N days"; Off does not queue or hold events for later (events during Off are skipped, not replayed).

### E7. Uninstall an app
- **Feature:** Danger zone Uninstall; `POST /api/admin/apps/[id] { uninstall: true }`.
- **Who:** `apps.manage`.
- **What it does:** removes the app; installing again starts fresh. History stays.
- **Backend:** `setStatus` to `uninstalled` (`installs.js:270-281`): sets `uninstalled_at/by`, nulls `secrets_enc`; for a custom app clears both signing secrets (`plugin_endpoints.secret_enc`, `prev_secret_enc`); **revokes every API token** (`plugin_tokens.revoked_at`); Shiprocket clears its token and PIN caches; audit `apps.uninstall`. Placements, events and deliveries are kept but ignored (`placement.js:179`).
- **Frontend effect:** same as Off; the install disappears from the list; the app's page 404s.
- **States:** confirm; stale status 409.
- **Proof:** `test:apps`, `test:app-tokens` (revoke on uninstall), `test:plugin-webhooks`.
- **Status:** Working. Verified: suite.
- **Gaps:** the words say "its settings are cleared", but only secrets are cleared: the plain settings JSON (WhatsApp phone number ID, Shiprocket API email, badge text) stays on the archived row (`installs.js:271` keeps `splitStored(...).settings`). No data export before uninstall. Shiprocket tracking rows, review rows and consent rows stay; no choice to delete them.

### E8. Where it shows (placements)
- **Feature:** `components/admin/apps/PlacementsCard.js`; `GET|POST /api/admin/apps/[id]/blocks` (`app/api/admin/apps/[id]/blocks/route.js:26-52`).
- **Who:** read `apps.read`; every change `apps.manage`. Support and staff see rows with write controls gated.
- **What it does:** per block of the app: choose the slot (only the slots the manifest allows), switch Live or Off, edit the block's own settings (text, link, and so on), move up or down within the slot, and "Preview on store" (opens a product page, the home page for the footer, none for the order page).
- **Backend:** `listPlacements` and `updatePlacement` (`lib/plugins/placement.js:215`, `287-369`). One change per call (`slot | state | settings | move`). Rules: a slot holds at most 3 live blocks (409 `SLOT_FULL`); going Live or saving settings runs the block's data resolver (300 ms budget) and `validateBlockProps`, so a block that would show nothing cannot be saved Live (422 `BLOCK_INVALID`); optimistic lock (409 `CHANGED`); audit `apps.placement`; cache invalidation.
- **Frontend effect:** the live block draws in its slot with a Storeasy primitive (E18). A founder previewing the store sees Off blocks with "Turned off: shoppers don't see this."
- **States:** "Turned off" note for an Off app (`installOff`); refusals in a red alert with plain words; a database one migration behind answers 503 `NOT_READY`.
- **Proof:** `test:plugin-slots` (53 checks), `drill:apps` stage `slots`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no per-page, per-collection, per-market, per-device or scheduled targeting; slots are five fixed places; no drag-and-drop ordering; placements stay editable while the app is Off or killed (`updatePlacement` checks neither, `placement.js:287-369`); the footer slot cannot be previewed on a mobile layout.

### E9. App activity
- **Feature:** `components/admin/apps/AppActivity.js`.
- **Who:** `audit.read` (admin, owner). Others get `activity: null`; the section is not drawn (`installs.js:173`).
- **What it does:** the last 50 audit rows for `app:<id>` as words ("Turned off", "Changed settings") with who and when, using `ACTION_WORDS` (`app-words.js:26-48`).
- **Backend:** `activityOf` -> `listAudit({ resource: app:<id>, limit: 50 })` (`installs.js:191`); a failure logs and returns `[]`.
- **Proof:** `test:apps`.
- **Status:** Working. Verified: suite.
- **Gaps:** no filter, search, pagination, export or link to the full audit page; unknown future actions would show raw. Staff cannot see who changed an app.

---

### E10. Create a custom app
- **Feature:** `components/admin/apps/CustomAppDialog.js` (button in the Apps header); `POST /api/admin/apps { create_custom: { name, url, topics, scopes } }` (`apps/route.js:40-47`).
- **Who:** `apps.manage`.
- **What it does:** name (up to 60), HTTPS address, events to send (`order.created`, `order.fulfilled`; `orders.read` is fixed and shown checked). On success the signing secret is shown **once** with copy, then "Open the app".
- **Backend:** `createCustomApp` (`lib/plugins/custom-apps.js:85-124`): at most 10 live custom apps per store (counted inside the insert so two creates at 9 give one, `custom-apps.js:105-121`); `checkEndpointUrl` (HTTPS port 443 only, no IP literal, no private ranges, never Shopify, plus a DNS resolve through the guard, `lib/plugins/egress.js:190`); secret `whsec_...` encrypted into `plugin_endpoints`; writes `plugin_installs` (`kind custom`, `plugin_id custom:<hex>`) and `plugin_endpoints`; audit `apps.create_custom`. Response has `cache-control: no-store`.
- **Frontend effect:** the app is On and receives the chosen events as signed webhooks (E19). Nothing on the storefront.
- **States:** field errors (name, url, topics); 409 `TOO_MANY`; 503 when secrets can't be encrypted.
- **Proof:** `test:plugin-webhooks` (112 checks, loopback receiver only); `drill:apps` stage `webhooks`. No real third-party endpoint was ever called.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no OAuth install flow, no app registration, redirect URIs or client credentials; no app permission review beyond three read scopes; no per-app rate or volume limit; no sandbox or test mode other than "Send test event"; the secret is shown once with no way to re-view (only rotate); no ownership verification of the endpoint (no challenge); only two subscribable topics (`order.created`, `order.fulfilled`, `topics.js:24`); no product, customer, refund, cart or inventory events.

### E11. Webhooks card: address, secret, test, pause
- **Feature:** `components/admin/apps/WebhooksCard.js`; `GET|POST /api/admin/apps/[id]/webhooks` (`app/api/admin/apps/[id]/webhooks/route.js:26-66`).
- **Who:** read `apps.read`; changes `apps.manage`.
- **What it does:** for a custom app: address (mono), Active or Paused with the reason, events; **Edit address**, **Rotate secret** (confirm dialog; new secret shown once; the old one keeps signing 24 h), **Send test event** (a `ping` to this app only), **Pause** (confirm) and **Resume**. A first-party app shows only its deliveries and nothing until it has some.
- **Backend:** `lib/plugins/custom-apps.js`: `saveEndpoint` (`:137`, host change audited as `apps.endpoint_allowlist_changed`), `rotateSecret` (`:157`), `pauseEndpoint` (`:172`), `resumeEndpoint` (`:180`), `sendTestEvent` (`:189`, inserts a `ping` event and a delivery in one batch, queues `plugin_delivery`). Optimistic lock on `plugin_endpoints.updated_at` (409 `CHANGED`). Audit rows `apps.endpoint_saved | endpoint_allowlist_changed | secret_rotated | endpoint_paused | endpoint_resumed | test_event_sent`.
- **Frontend effect:** none on the storefront. Support sees the host only (`maskedUrl`, `custom-apps.js:212`).
- **States:** paused with reason; failing since; "Turn on to send a test event" when the app is off or paused; 409 conflicts.
- **Proof:** `test:plugin-webhooks`; `drill:apps` stage `webhooks`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** Edit address changes only the URL in the UI (the route also accepts `topics`, but the card sends only `{ url }`, `WebhooksCard.js:136`), so a custom app's events cannot be changed after creation from the UI; no per-endpoint custom headers; one endpoint per app; no signature verification helper or sample code in the UI (docs only: `docs/APPS_WEBHOOKS.md`).

### E12. Deliveries table, filters, payload, Resend
- **Feature:** `components/admin/apps/DeliveriesTable.js`; the same webhooks route.
- **Who:** read `apps.read`; Resend `apps.manage`. Payloads and error text for roles that are not `support` only.
- **What it does:** the last 50 deliveries (topic, event id, status Delivered, Retrying, Waiting, Failed, Skipped, attempts, last HTTP status, next retry "about N minutes", duration). Filters by status and topic. **View payload** (JSON of the event). **Resend** on a Failed or Skipped row (new set of attempts, same `webhook-id`).
- **Backend:** `webhooksView` (`custom-apps.js:242`); `resend` (`lib/plugins/deliveries.js:237`): refuses a paused endpoint (409 `PAUSED`), a pruned event (409 `EVENT_GONE`, events kept 30 days, `events.js:25`), a changed row (409 `CHANGED`); audit `apps.delivery_resent`. Delivery rules in E19.
- **States:** empty table; support sees "This wasn't delivered. An owner, admin or staff member can see why."
- **Proof:** `test:plugin-webhooks`; `drill:apps` stage `webhooks`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** only the latest 50, no paging, date range, search or export; no bulk resend or "replay all failed since"; no response body or response headers kept (4 KB read and dropped, `egress.js` header); no alert to the team on repeated failure besides the 72-hour auto-pause email (`deliveries.js:86-117`).

### E13. API access card (tokens and approval editor)
- **Feature:** `components/admin/apps/ApiAccessCard.js`, `CreateTokenDialog.js`, `SecretOnce.js`; `GET|POST /api/admin/apps/[id]/tokens` (`.../tokens/route.js:25-53`). Custom apps only.
- **Who:** read `apps.read`; create, revoke and change approval `apps.manage`.
- **What it does:** lists the app's approved permissions ("what it may see") and tokens (name, scopes, creator, expiry, last used, Active, Expiring soon, Expired, Revoked). **Create token** (name, scopes within the app's approval, 30, 90 or 365 days; the secret `sea_tok_<id>.<64 hex>` shown once), **Revoke**, and **edit approval** (narrowing is immediate; widening needs a confirm dialog listing what is added).
- **Backend:** `lib/plugins/tokens.js`: `mintToken` (`:~104`, at most 5 active tokens, cap counted in the insert; only the SHA-256 hash is stored), `revokeToken`, `setScopes` (`:~150`; refuses a scope an event subscription still needs), `tokensView`. Audit `apps.token_create | token_revoke | scopes`. A non-custom app answers 409 `NOT_CUSTOM`.
- **Frontend effect:** none on the storefront. Effective scopes are token scopes intersected with the app's current approval, so narrowing narrows every token at once (`tokens.js` `verifyToken`).
- **States:** 409 `TOO_MANY`; 409 `CONFIRM_WIDEN` with the added permissions; validation errors per field.
- **Proof:** `test:app-tokens` (62 checks); `drill:apps` stage `tokens`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no IP allowlist, no write scopes (all v1 is read-only), no per-token rate limit setting, no token rotation helper (create then revoke), no expiry alert, tokens are created by a human and not tied to an owner who leaves.

### E14. API calls log
- **Feature:** `components/admin/apps/CallLog.js`; `GET /api/admin/apps/[id]/calls` (`.../calls/route.js:12-22`).
- **Who:** `audit.read` (admin, owner).
- **What it does:** the app's last 100 API calls: time, method, path, status, token name.
- **Backend:** `callsView` (`tokens.js:~215`) reads `audit_log` rows with action `apps.api_call` and actor = install id.
- **Proof:** `test:app-tokens`; `drill:apps` stage `tokens`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** 100 calls, no filter, no counts per day, no latency, no error-rate chart, no export. Query strings are not recorded (path only), so what an app asked for is not visible.

### E15. Public Apps API v1 (for custom apps)
- **Feature:** `GET /api/apps/v1/{me, products, products/[handle], collections, offers, orders, orders/[id]}` (`app/api/apps/v1/**/route.js`), shared gate `lib/plugins/api-auth.js`, reads `lib/plugins/api-reads.js`. Documented in `docs/APPS_API.md`.
- **Who:** a Bearer token (`Authorization: Bearer sea_...`) for an enabled custom app. Scopes: `storefront.read` (products, collections), `offers.read`, `orders.read`; `me` needs none. Not a merchant role; cookies are never read.
- **What it does:** GET only, no CORS. Paging `?limit=` (1 to 100, default 50) and `?cursor=`. Orders are always redacted as for support: no customer field, no `cart_id`, no idempotency key, coupon codes shown only as "Coupon" (`api-reads.js:100-108`). Offers are live ones only, without codes or engine switches.
- **Backend:** `requireAppToken` (`api-auth.js:82-110`): unknown token is rate limited by IP (30 a minute) and answered 401; a known token has 120 calls a minute per token and 120 per app (per store scope; per instance unless Upstash); a revoked, expired or app-off token is audited then 401; a missing scope is audited then 403 with plain words; every attributable call writes a **strict** `apps.api_call` audit row before the answer. `touchToken` updates `last_used_at` once a minute.
- **Frontend effect:** none.
- **States:** 401 `INVALID_TOKEN`, 403 `FORBIDDEN`, 429 `RATE_LIMITED` with `Retry-After`, 503 `AUDIT_UNAVAILABLE`, 400 `BAD_LIMIT | BAD_CURSOR | BAD_STATUS`, 404, 500 `FAILED`.
- **Proof:** `test:app-tokens` (anonymous, cookies only, other store's host, expired, scope-denied, redaction); `drill:apps`. A loopback client, not a real third-party app.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** read-only; no customers, inventory, collections writes, carts, or content; no webhooks for product or customer changes; no GraphQL or bulk export; offset cursors for products and collections (`api-reads.js:36-47`) can skip or repeat rows when the catalog changes mid-walk; no OpenAPI file; no versioning policy beyond `v1`; no API usage dashboard or per-plan quota; rate limits are per instance without Upstash (`docs/APPS_API.md:87`).

### E16. Turned off by Storeasy (the operator kill switch, as the merchant sees it)
- **Feature:** feature flag `ff_plugin-<id>` (custom: `ff_plugin-custom-<hex>`), `lib/plugins/catalog.js:52`; set by operators in the platform Flags page (see platform atlas).
- **Who:** an operator. Merchants cannot change it.
- **What it does:** a flag off (global or per store) makes: Install and Turn on fail (409 `TURNED_OFF_BY_STOREASY`, `installs.js:84`); a warning banner and badge on the app page and list; blocks hidden (`placement.js:136-148`, **fails closed** when flags cannot be read); deliveries Skipped, sweeps skipped, API token calls 401, WhatsApp and Reviews sends stopped; Subscriptions pricing off; the Copilot refuses to run (`copilot.js:106-109`).
- **Backend:** `isKilled` (`installs.js:65`, fails open when the flag does not exist), `refuseIfKilled`, `placement.js` kill reader, `deliveries.js`, `sweeps.js`, `tokens.js verifyToken`.
- **Frontend effect:** storefront blocks disappear within the flag cache window (30 s).
- **States:** banner "Turned off by Storeasy"; Turn on disabled.
- **Proof:** `test:apps`, `test:plugin-slots`, `test:plugin-sweeps`, `test:plugin-webhooks`.
- **Status:** Working. Verified: suite.
- **Gaps:** **it does not stop Insights** (E48, a separate code path), the Reviews write page is gated through `flagState` but its public JSON-LD is gated only through the block; the merchant is not notified when an app is killed or restored; no reason or ETA is shown; no per-merchant view of what was killed and when.

---

### E17. Plugin system: manifests and the catalog
- **Feature:** `lib/plugins/manifest.js`, `lib/plugins/catalog.js`, `lib/plugins/settings.js`, types `lib/types/ecosystem.ts`.
- **Who:** developers (code). Not a merchant feature.
- **What it does:** a manifest is frozen data: `id, name, version (semver), summary, description, icon (one of 8, manifest.js:25), author, scopes, settings, events, egress (<=10 hosts), blocks (<=6)`. Unknown keys, bad ids, unknown scopes, events without their scope, egress hosts that are IPs, private names or Shopify, and defaults that fail their own checks are all rejected at load (`manifest.js:158-179`, `defineManifest` throws). Settings kinds: text, number, boolean, choice, list, secret (max 500). `checkCatalog()` (`catalog.js:57`) also checks the kill-switch flag key is valid.
- **Backend:** none at runtime beyond the checks.
- **Proof:** `test:apps` (catalog contract), `test:plugin-slots`, `test:plugin-sweeps`. 
- **Status:** Working. Verified: suite.
- **Gaps:** manifests are in-repo only (no signed packages, no uploads, no versioned migrations of settings between plugin versions: `installs.version` is stored at install and never updated); no declared data-retention or privacy fields; no per-plugin entitlement (every store may install every plugin).

### E18. Plugin system: storefront slots and blocks
- **Feature:** `lib/plugins/slots.js`, `lib/plugins/blocks.js`, `components/plugins/PluginSlot.js`, `components/plugins/blocks/*`.
- **Who:** shoppers see it; founders place it (E8).
- **What it does:** five fixed slots (`slots.js:16-22`): `storefront.pdp.under_price`, `storefront.pdp.under_atc`, `storefront.pdp.below_fold`, `storefront.order.status` (order status page, both the signed-link page and the account page), `storefront.footer.above` (every page). A slot shows at most 3 live blocks (`SLOT_MAX_BLOCKS`). Seven primitives Storeasy owns: `badge_row`, `notice`, `rating_summary`, `review_list`, `link_list`, `tracking_timeline` (and the props check `validateBlockProps`). **A plugin ships no markup or JavaScript**: it hands text, numbers and storefront paths to a primitive; unknown keys are dropped; hrefs must be storefront paths; each slot passes the block only the context fields it declares (product fields, or an order's id and states, no contact details, `slots.js:13-14`).
- **Backend:** `slotBlocks` (`placement.js:136-174`): one query per request over `plugin_placements` joined to enabled installs; each live block's `data()` resolver gets a 300 ms budget; a throw, timeout or invalid props skips that block and logs (`plugin_block_data_failed`, `plugin_block_invalid`); a slot that cannot be read renders nothing (`PluginSlot.js:36-40`). Mounted in `app/(storefront)/layout.js:419`, `components/pdp/PdpLayouts.js:63-68`, `app/(storefront)/orders/[orderId]/page.js:158`, `app/(storefront)/account/orders/[orderId]/page.js:128`.
- **Frontend effect:** the live blocks, server-rendered inside `[data-plugin-slot]` wrappers.
- **States:** empty slot renders nothing; a founder's preview shows Off blocks with a note.
- **Proof:** `test:plugin-slots` (the suite scans the Edge import graph); `drill:apps` stage `slots`, `drill:plugins`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** five slots only (nothing in cart, checkout, collection pages, header, search, account home, emails); no theme-designer control over the wrapper spacing beyond the slot's `className`; a block that fails is only logged, with no merchant-visible "this block is not showing because..." state; the Subscriptions choice and Shiprocket estimates are not blocks (they are wired directly into the PDP and checkout).

### E19. Plugin system: events, outbox, delivery and retries
- **Feature:** `lib/plugins/events.js`, `lib/plugins/deliveries.js`, `lib/plugins/topics.js`, `lib/plugins/sign.js`, worker types `plugin_fanout`, `plugin_delivery` (`lib/platform/worker.js:212-219`).
- **Who:** the system. Merchants see it as Deliveries (E12).
- **What it does:** events: `order.created` (emitted after payment capture or COD acceptance, `lib/payment-settle.js:58`), `order.fulfilled` (`lib/order-projection.js:122`), `ping` (test), and the internal `order.delivery_updated` (Shiprocket emits, only WhatsApp may subscribe, `topics.js:22-30`). `emitOrderEvent` writes nothing when no app is On (events are never backfilled, `events.js:69`). The body is an order snapshot with **no customer name, email, phone or address** (`topics.js:45-73`), capped at 256 KB by dropping line items. Fan-out creates one `plugin_deliveries` row per subscriber (unique per event and install); a paused endpoint gets a Skipped row. Delivery: signed with Standard Webhooks v1 (HMAC-SHA256, two signatures during a rotation), sent through the egress guard; 2xx = delivered; 410 fails it and pauses the endpoint; anything else retries after about 1 min, 5 min, 30 min, 2 h, 6 h, 12 h, 24 h (+-20%), 8 attempts, then Failed (`deliveries.js:41-45`); an endpoint failing 72 h is auto-paused with an audit row and an email to owners and admins (`deliveries.js:86-117`). Events and deliveries are pruned after 30 days (`events.js:140-149`).
- **Backend:** tables `plugin_events`, `plugin_deliveries`, `plugin_endpoints`; jobs; per-tick caps: **2 sends per app and 4 per store per tick, a tick is one minute, 12 deliveries leased a run, 30 s a run** (`worker.js:70-74, 360-380`).
- **Frontend effect:** none directly; first-party handlers act (invites, WhatsApp messages).
- **States:** pending, retrying, delivered, failed, skipped; held-back deliveries go to the back of the line for a minute.
- **Proof:** `test:plugin-webhooks` (112 checks: signing vector, retry schedule, auto-pause, claims, caps), `test:whatsapp`, `test:reviews`; `drill:apps`. Loopback receivers only.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** throughput is capped at roughly 120 sends an hour per app and 240 an hour per store (all first-party handlers share the store's 4 per tick), so an order burst backs up (see Defects D4); no per-app concurrency or fan-out controls; no dead-letter view beyond Failed rows; no delivery metrics or SLA; retry count and waits are not configurable; internal (first-party) deliveries have no auto-pause or alert.

### E20. Plugin system: scheduled sweeps
- **Feature:** `lib/plugins/sweeps.js`; job `plugin_sweep`, queued from `app/api/jobs/tick/route.js:27`.
- **Who:** the system, every 10-minute window.
- **What it does:** walks every **active** store; inside each store's own context runs the registered sweep for every enabled, un-killed install: Reviews (invite emails), Subscriptions (reminders, misses), WhatsApp (cart reminders), Shiprocket (tracking polls). Handlers get `install`, `now`, `secrets()`, a `fetch` bound to the manifest's egress list, and a logger. A throw is logged and counted, never retried until the next window; the walk stops before a store once the deadline passes (`sweeps.js:105-127`).
- **Backend:** `plugin_installs`, tenant list from the control plane; job idempotency per window (`sweeps.js:129-133`).
- **Proof:** `test:plugin-sweeps` (15 checks), per-plugin suites.
- **Status:** Working. Verified: suite.
- **Gaps:** one serial loop over all stores every 10 minutes, including stores that have no plugin installed (each is opened to check); no per-store timeout or fairness beyond the global deadline; no merchant-visible "last run, last error" per app; no manual "run now".

### E21. Plugin system: egress guard
- **Feature:** `lib/plugins/egress.js` (`safeFetch`, `checkUrl`, `checkEndpointUrl`, `guardedLookup`), `lib/plugins/hosts.js`; `lib/couriers/http.js` is its reading twin for Shiprocket.
- **Who:** the system.
- **What it does:** every outbound call a plugin or custom app makes goes through it: HTTPS port 443 only; no credentials in the URL; the host is a public DNS name on the caller's allowlist; DNS is resolved at connect time and refused if **any** address is private, loopback, link-local, carrier NAT, multicast, reserved, NAT64, Teredo or an IPv6 form carrying a private IPv4; no redirects are followed; 5 s to connect and 10 s total; at most 4 KB of the answer is read; Shopify hosts are refused (`hosts.js:14`). Loopback is allowed only when `STOREASY_PLUGIN_EGRESS_LOCAL=1` outside Vercel in test or development (`egress.js:131`).
- **Proof:** `test:plugin-webhooks` (every blocked range, DNS rebinding, mixed answers, redirect, port, IP literal); `test:shiprocket`.
- **Status:** Working. Verified: suite.
- **Gaps:** no per-app egress log or allowlist view for the merchant; the first-party egress hosts are code only; no outbound rate limit per app.

### E22. Plugin system: handlers and cross-plugin events
- **Feature:** `lib/plugins/handlers.js` (first-party handlers by plugin and topic), `lib/plugins/first-party/*`.
- **What it does:** a manifest names events; the code for them lives here. Today only **Reviews** (`order.fulfilled`) and **WhatsApp** (`order.created`, `order.fulfilled`, `order.delivery_updated`) have handlers (`handlers.js:20-28`). Shiprocket and WhatsApp are linked through the internal `order.delivery_updated` event, which no custom app may subscribe to (`topics.js:29`).
- **Proof:** `test:whatsapp` (only the WhatsApp manifest receives the internal topic), `test:reviews`, `test:shiprocket`.
- **Status:** Working. Verified: suite.
- **Gaps:** no plugin-to-plugin contract beyond that one topic; no merchant-defined automations over these events (the separate Automations screen is outside this area).

---

### E23. Trust badges (plugin, id `trust-badges`)
- **Feature:** `lib/plugins/first-party/trust-badges/manifest.js`; no admin screen of its own (uses E5 and E8); storefront blocks `badges` (primitive `badge_row`) and `guarantee` (`notice`).
- **Who:** install and settings `apps.manage`; read `apps.read`.
- **What it does:** Settings: up to 4 badges, each an icon from `truck, shield, return, leaf, award, heart` and a label up to 40 chars (defaults: Free shipping, Secure checkout, Easy returns). Blocks: **Badges** (slots `storefront.pdp.under_atc` or `below_fold`), **Guarantee note** (`below_fold` or `footer.above`; title, text, optional link text and store link).
- **Backend:** settings in `plugin_installs.settings`; placements in `plugin_placements`; no scopes, no events, no outside service. Kill flag `ff_plugin-trust-badges`.
- **Frontend effect:** a badge row or a short note appears on product pages or above the footer once its placement is Live.
- **States:** an empty badge list or a guarantee note with no text cannot be saved Live (`BLOCK_INVALID`).
- **Proof:** `test:plugin-slots`, `test:apps`; `drill:apps` stage `slots` (the founder's flow end to end).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** same badges on every product (no per-product or per-collection text); icons limited to six; no custom icon upload; no localisation per market.

---

### E24. Reviews: plugin settings and install (id `reviews`)
- **Feature:** `lib/plugins/first-party/reviews/manifest.js`; settings via E5.
- **Who:** `apps.manage`.
- **What it does:** scope `orders.read`; events `order.fulfilled`; settings: email buyers a review invite (default off), days after fulfilment to send it (1 to 30, default 7), show store replies (default on). Three blocks, each Off at install: **Stars** (`rating_summary`, `pdp.under_price`), **Reviews** (`review_list`, `pdp.below_fold`, "see all" link), **Review links** (`link_list`, `order.status`).
- **Backend:** handler `onOrderFulfilled` (`reviews/handlers.js:10-21`) creates one invite per distinct product on the order (`createInvites`, `lib/reviews/store.js:~80`, unique per order and product); tables `review_invites`, `reviews`, `review_optouts`; cache tag `plugins` for stats. Kill flag `ff_plugin-reviews`.
- **Frontend effect:** stars, list and links on the storefront once the blocks are Live; `AggregateRating` JSON-LD only while the Stars block is Live and at least one approved review exists (`lib/reviews/jsonld.js:11-20`).
- **States:** a store one migration behind reads as empty (`notMigratedYet`).
- **Proof:** `test:reviews` (60 checks); `drill:plugins` stage `reviews`. Email goes through `lib/notifications.js` -> `lib/mail.js`; with no mail provider it records a dev mock row and sends nothing (`notifications.js:86`), so no real email was sent in any suite or drill.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** invites only for orders fulfilled after install (no backfill, `events.js:69`); no import of existing reviews; no photo or video reviews; no Google Shopping or review-feed export; no reminder email; no bulk or manual invite; no automatic spam or profanity filter; no per-product rating on collection cards or search.

### E25. Reviews: buyer writes a review (storefront and public API)
- **Feature:** `app/(storefront)/reviews/write/page.js`, `app/api/reviews/route.js` (`POST`), opt-out page `app/(storefront)/reviews/optout/page.js`, all-reviews page `app/(storefront)/products/[handle]/reviews/page.js`.
- **Who:** the anonymous shopper holding a signed invite link (HMAC token, 60 days, `lib/reviews/tokens.js:40`); `SameOrigin` required.
- **What it does:** a buyer rates 1 to 5 stars, writes an optional title, a body (20 to 2000 chars) and a display name; the review is saved **pending**. Once per product per order. A second form posts the "Don't ask me for reviews" opt-out (email hash). Every refused link gets the same words.
- **Backend:** `submitReview` (`lib/reviews/store.js:133`), one conditional insert marks the invite used (`used_at IS NULL`, `reviews.invite_id` unique). `reviewsActive()` requires the plugin enabled and not killed (fails closed). Rate limit 10 posts an hour per address with the **synchronous** in-memory limiter (`route.js:33`).
- **Frontend effect:** a pending review is invisible until approved (E26).
- **States:** 410 refused (used, expired, tampered, another store, plugin off); 422 field errors (JS) or a redirect with the field list (plain form); 500.
- **Proof:** `test:reviews` (tampered, expired, other-store, replayed links; approved-only reads).
- **Status:** Working. Verified: suite.
- **Gaps:** only buyers can review (no "question and answer", no un-verified reviews option); rate limit is per server instance (not Upstash-backed); no review editing or deletion by the buyer after submit; no multi-language.

### E26. Reviews: the review queue (`/admin/reviews`)
- **Feature:** `app/(console)/admin/(authed)/reviews/page.js`, `components/admin/reviews/{ReviewQueue,ReviewRow,ReplyDialog}.js`, `app/api/admin/reviews/route.js`. (Lives in the main nav, `lib/admin/nav.js:26`.)
- **Who:** read `reviews.read` (support and up); Approve, Reject, Hide, Restore, Reply `reviews.moderate` (staff and up) (`authz.js:20`). Support: no email, no order id, no reject reason (`redactReviewForRole`, `moderate.js:~99`).
- **What it does:** tabs Pending, Approved, Rejected, Hidden with counts; filters by star rating and product (in the address); the review with product, stars, text, name; bulk Approve and Reject (up to 50, Reject takes a reason up to 200); Hide and Restore one at a time; **Reply** (public, up to 1000 chars; empty removes it).
- **Backend:** `listQueue`, `moderate`, `reply` (`lib/reviews/moderate.js`); state moves are guarded (approve from pending or rejected; reject from pending or approved; hide from approved; restore from hidden); wrong-state single moves answer 409; audit `reviews.approve | reject | hide | restore | reply`; invalidates the `plugins` cache.
- **Frontend effect:** an approved review appears in the Reviews block and counts in Stars and JSON-LD; replies appear when "Show store replies" is on.
- **States:** empty per tab; 404 gone; 409 wrong state; first 50 only.
- **Proof:** `test:reviews`; `drill:plugins` stage `reviews`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** reachable and usable even if the Reviews app is uninstalled or Off (the page does not check the install); list capped at 50 with no paging or search by text or name; no auto-approve rule for 5-star or known buyers; no notification to staff of new pending reviews; no spam detection; "verified buyer" is shown for every review (hard-coded `verified: true`, `moderate.js:~81`); no edit-before-approve; no export; no reply notification to the buyer.

### E27. Reviews: storefront display (stars, list, JSON-LD)
- **Feature:** blocks `stars`, `list`, `links` (see E24), `components/plugins/blocks/{RatingSummary,ReviewList,LinkList,Stars}.js`, `lib/reviews/{stats,jsonld}.js`.
- **What it does:** approved reviews only, never an email, order id or customer id. Stars show average and count with a `#reviews` link; the list shows ten newest with distribution and replies; the order-page block lists one signed write link per product bought. JSON-LD `AggregateRating` is emitted only while Stars is Live.
- **Proof:** `test:reviews`.
- **Status:** Working. Verified: suite.
- **Gaps:** ten reviews with "see all" only; no sorting or filtering by rating on the PDP; no helpful votes.

---

### E28. Subscriptions: plugin settings and the shopper choice (id `subscriptions`)
- **Feature:** `lib/plugins/first-party/subscriptions/manifest.js`; `lib/subscriptions/pricing.js`; shopper API `app/api/account/subscriptions/route.js`.
- **Who:** settings `apps.manage`; the shopper acts on their own subscriptions (customer cookie).
- **What it does:** settings: subscriber discount 0 to 30%, which of 14, 30, 45, 60, 90 day intervals are offered (30 and 60 on by default), eligible products (all, or those with a tag), reminder days before due (1 to 7), days to pay after due (1 to 14). The shopper subscribes on a product page and **pays each delivery at a normal checkout when it is due**; "Nothing is charged automatically". Shoppers can skip, pause, resume, swap, change interval or quantity, cancel and pay from their account.
- **Backend:** `subscriptionSettings()` (`pricing.js:47-71`) returns null (everything off) when the plugin is not enabled, killed, or no interval is ticked. The discount is rebuilt on the server from settings; nothing from the request is trusted. A renewal is a cart (`lib/subscriptions/renewal.js`) paid through the existing checkout (`app/api/checkout/route.js:238`). Tables `subscriptions` and history.
- **Frontend effect:** a "Subscribe and save" choice on eligible product pages and the cart; an account page for the shopper; reminder and pause emails.
- **States:** off and killed behave as one-time pricing.
- **Proof:** `test:subscriptions` (1137 lines, real routes against a real control plane); `drill:plugins` stage `subscriptions`. Email goes through `notify` (a dev mock row when no mail provider is set); no payment gateway was called for a renewal.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** by design no automatic charge and no stored card, so this is "scheduled reminders to reorder", not recurring billing; no dunning retries, no proration, no per-product discount or interval, no subscription-only products, no tax or shipping rules per cycle, no merchant-initiated edit of a shopper's plan beyond Pause and Cancel, no CSV export; it is not a slot block and cannot be repositioned.

### E29. Subscriptions: admin list and detail (`/admin/subscriptions`)
- **Feature:** `app/(console)/admin/(authed)/subscriptions/page.js`, `components/admin/subscriptions/{SubscriptionTable,SubscriptionDetail}.js`, `app/api/admin/subscriptions/route.js`. (Main nav, `lib/admin/nav.js:27`.)
- **Who:** read `subscriptions.read` (support and up; support sees no customer details); Pause and Cancel `subscriptions.manage` (staff and up).
- **What it does:** filter by Active, Paused, Cancelled; list rows; detail with history; **Pause** and **Cancel** for a customer, each needing a reason (up to 200), audited.
- **Backend:** `consoleList`, `consoleDetail` (`lib/subscriptions/console.js:30, 38`); `merchantAction` (`lib/subscriptions/actions.js:140`); audit `subscriptions.pause | subscriptions.cancel` with the reason.
- **Frontend effect:** the shopper's account shows the new state; an email is sent for a pause caused by missed payments (not for a merchant action).
- **States:** empty list; 404 not found; 400 reason needed.
- **Proof:** `test:subscriptions`; `drill:plugins`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** reachable when the plugin is uninstalled; no Resume, skip, edit, refund or move-date for the merchant; no paging or search by customer; no revenue or churn numbers; no export; the shopper is not emailed when the store cancels or pauses their plan (code-read: `merchantAction` sends nothing).

### E30. Subscriptions: sweep (reminders, missed payments)
- **Feature:** `lib/plugins/first-party/subscriptions/sweep.js`, every 10 minutes (E20).
- **What it does:** ends a timed pause; for a delivery inside the reminder window marks it due and emails one reminder (price today, link to /account, no payment link); for a reminded delivery unpaid after the grace days marks it missed and schedules the next; two misses in a row pause the plan with an email; a delivery that passed with no reminder (plugin Off) is skipped forward, never counted as a miss. Every step is a conditional write; emails carry idempotency keys; 200 rows a window.
- **Proof:** `test:subscriptions`, `test:plugin-sweeps`.
- **Status:** Working. Verified: suite.
- **Gaps:** 200-row batch per 10 minutes (a large store lags); reminder timing is whole days; no per-store send-time or timezone choice.

---

### E31. WhatsApp: connection and settings (id `whatsapp`)
- **Feature:** `lib/plugins/first-party/whatsapp/manifest.js`; settings through E5; connection words from `connection()` (`lib/messaging/whatsapp.js:163`); card E32.
- **Who:** `apps.manage`.
- **What it does:** scope `orders.read`; events `order.created`, `order.fulfilled`, `order.delivery_updated`; egress `graph.facebook.com`. Settings: phone number ID, access token (secret), app secret (secret, checks Meta's webhook signature), webhook verify token (secret), cart reminder delay 1 to 24 h (default 2), most marketing messages a day for the whole store (default 200).
- **Backend:** provider chosen by `WHATSAPP_PROVIDER` (`whatsapp.js:156-160`): `stub` records a `notifications` row and sends nothing (default outside production); `meta` calls the WhatsApp Cloud API `v27.0` templates; in production with nothing set the card says "Not connected" and nothing sends. **Meta was never called for real by any suite or drill.**
- **Frontend effect:** none unless shoppers have opted in (E34).
- **States:** "Not connected: no WhatsApp provider is set up for this store, so nothing is sent." / "Test mode: messages are recorded here and not sent to anyone." / "Not connected: add the phone number ID, access token and app secret in Settings." / "Connected to the WhatsApp Cloud API." (the last is claimed without any API call).
- **Proof:** `test:whatsapp` (42 checks, a fake `fetch`); `drill:plugins` stage `whatsapp` on the stub provider.
- **Status:** Partial. Verified: suite, drill. Needs `WHATSAPP_PROVIDER=meta` and the founder's own Meta setup; the real Meta path is untested outside a fake fetch.
- **Gaps:** the founder must bring their own WhatsApp Business number, templates and Meta app (no embedded signup, no BSP); no "send a test message" or "check connection"; the "Connected" state is a field-presence check; the webhook address to paste into Meta is not shown in the card; no template status sync from Meta; no inbound conversation view or reply.

### E32. WhatsApp: templates (edit and approve)
- **Feature:** `components/admin/apps/WhatsAppCard.js`; `GET|POST /api/admin/apps/[id]/whatsapp` (`.../whatsapp/route.js:58-90`).
- **Who:** read `apps.read`; Edit and Approve `apps.manage` (admin, owner).
- **What it does:** four templates (Order placed, Order shipped, Order delivered, Cart reminder; the last is marketing). Per template: message words (1 to 1024 chars; fields `{store} {order} {total} {link} {first_name} {stop}`; `{link}` and `{stop}` are required), the Meta template name and language. **Any edit returns the template to Draft.** **Approve** marks it approved by the founder; **only approved templates send**.
- **Backend:** `saveTemplate`, `approveTemplate` (`lib/messaging/whatsapp.js:89-120`); table `whatsapp_templates` (seeded as drafts from `templates.js`); audit `apps.whatsapp_template_save | whatsapp_template_approve`.
- **Frontend effect:** none directly; unapproved templates mean a skipped send (`template_unapproved`).
- **States:** 422 plain problems (unknown field, missing `{stop}`, bad Meta name); 404 unknown kind; 404 when the id is not the WhatsApp install.
- **Proof:** `test:whatsapp`; `drill:plugins` stage `whatsapp`.
- **Status:** Working (Storeasy side). Verified: suite, drill.
- **Gaps:** "Approve" is a Storeasy-side sign-off only; it does not submit the template to Meta or read Meta's review result, so an approved template can still be refused by Meta (see D1); no preview with real order data; no per-language variants; no media headers or buttons; no version history of wording beyond the audit row.

### E33. WhatsApp: message log and caps panel
- **Feature:** the lower part of `WhatsAppCard.js`; same route GET.
- **Who:** `apps.read`; support sees masked phones.
- **What it does:** shows the current limits (cart reminder delay, store daily cap, 1 marketing message a day and 2 a week per phone, quiet hours 21:00 to 09:00 store time) and the last 50 WhatsApp messages: kind, phone, status Sent, Sending or Failed, marketing flag, time. The text of a message is never shown.
- **Backend:** reads `notifications` where `type LIKE 'whatsapp_%'` (`whatsapp/route.js:39`); caps from `lib/messaging/caps.js`.
- **Proof:** `test:whatsapp`.
- **Status:** Working. Verified: suite.
- **Gaps:** 50 rows, no filter, no delivery or read receipts from Meta (status is only Storeasy's own queued, sent, failed), no counts or cost, no export; the error reason is not shown.

### E34. WhatsApp: shopper consent and order updates (storefront)
- **Feature:** checkout boxes `components/checkout/WhatsAppConsent.js` -> `app/api/messaging/consent/route.js`; account toggles `components/account/MessagingPrefs.js` -> `app/api/account/messaging/route.js`; stop page `app/(storefront)/m/stop/page.js` -> `app/api/messaging/stop/route.js`; handlers `lib/plugins/first-party/whatsapp/handlers.js`.
- **Who:** the shopper. Two separate, unticked-by-default consents: "order updates" and "offers and cart reminders" (marketing). Consent rows hold the exact words shown and a wording version (`lib/messaging/consent.js:83-106`).
- **What it does:** with live consent, one message each for order placed, shipped (link to tracking when present) and delivered; **one message per order and status** (key `wa:<kind>:<orderId>`). Consent is re-read at send time, so a revoke stops queued sends (`sendGated`, `whatsapp.js:214-254`). Every message carries a signed stop link; replying STOP also revokes (E36).
- **Backend:** tables `messaging_consents`, `notifications`; rate limits (10 ticks per 10 minutes per IP; marketing 3 a day per IP and a phone on at most 2 carts' marketing consents a week, `consent/route.js`); phone is hashed; privacy erase removes consents (`eraseConsents`, `consent.js:212`).
- **Frontend effect:** WhatsApp messages from the store's own number.
- **States:** no cart cookie 400; capped marketing ticks answer as usual and write nothing.
- **Proof:** `test:whatsapp` (consent, caps, signed links, erase); `drill:plugins` stage `whatsapp` (stub provider).
- **Status:** Partial. Verified: suite, drill. A failed provider send is not retried successfully (D1).
- **Gaps:** the typed phone number is **not verified** (no OTP; the code says so, `consent.js:109`), so someone can opt in another person's number; no per-order message log for the merchant; no way for a merchant to see or revoke a shopper's consent from the console; only India-shaped defaults for quiet hours.

### E35. WhatsApp: abandoned cart reminder (sweep)
- **Feature:** `lib/plugins/first-party/whatsapp/sweep.js`, every 10 minutes.
- **What it does:** one reminder per cart, ever, when: a live marketing consent is bound to the cart, the cart has items and no order, both have been idle for the delay (1 to 24 h) and the cart moved in the last 7 days, outside quiet hours, within the phone and store caps. The link `/cart/r/<signed token>` restores the cart (`app/(storefront)/cart/r/[token]/route.js`).
- **Backend:** `whatsapp_reminders` marks a cart done; up to 50 candidates a window; the walk stops at quiet hours, a store cap, "not connected" or an unapproved template.
- **Proof:** `test:whatsapp`.
- **Status:** Partial. Verified: suite. A provider failure marks the cart done and it is never retried (`sweep.js:74-75`).
- **Gaps:** one reminder per cart (no sequence); no discount code in the reminder; no A/B; no opt-in by email; 50 carts per window.

### E36. WhatsApp: Meta webhook (verify and STOP)
- **Feature:** `GET|POST /api/whatsapp/webhook` (`app/api/whatsapp/webhook/route.js:33-99`), store from the host.
- **Who:** Meta. GET answers the challenge only when the verify token matches (constant time). POST needs `X-Hub-Signature-256` = HMAC-SHA256 of the raw body keyed by the app secret (constant time); no secret, no signature or a wrong one is 401; body over 256 KB is 413 before any HMAC work.
- **What it does:** an inbound text of STOP, STOP ALL, UNSUBSCRIBE or CANCEL revokes every WhatsApp consent for that number. Everything else is acknowledged and ignored.
- **Backend:** reads the install's encrypted secrets (a disabled install still works, `route.js:24`); `revokePhone`.
- **Proof:** `test:whatsapp` (signature, size, verify token).
- **Status:** Working. Verified: suite. Meta itself never called it.
- **Gaps:** delivery status callbacks (sent, delivered, read, failed) from Meta are ignored, so the log cannot show real delivery; no inbound customer messages are stored or shown.

### E37. WhatsApp: stop link page
- **Feature:** `app/(storefront)/m/stop/page.js`, `app/api/messaging/stop/route.js`.
- **What it does:** a signed token (400 days) names one consent; the form POST revokes every live WhatsApp consent for that phone and redirects with `done` or `bad`. 20 per 10 minutes.
- **Proof:** `test:whatsapp`.
- **Status:** Working. Verified: suite.
- **Gaps:** none beyond E34.

---

### E38. Shiprocket: connection and settings (id `shiprocket`)
- **Feature:** `lib/plugins/first-party/shiprocket/manifest.js`; settings through E5.
- **Who:** `apps.manage`.
- **What it does:** scope `orders.read`; egress `apiv2.shiprocket.in`. Settings: API user email, API user password (secret), pickup PIN code, usual parcel weight 100 to 30000 g (default 500), "Delivery dates come from" Store (default) or Shiprocket.
- **Backend:** `lib/couriers/shiprocket.js`: login token cached **encrypted** in `courier_auth` for 9 days and refreshed once on a 401 (`:111-124`); PIN answers cached 12 h in `courier_pin_cache`; provider `live` by default in production, `stub` from fixtures elsewhere (`:50-56`). Saving credentials or the pickup PIN clears the caches.
- **Proof:** `test:shiprocket` (78 checks, injected provider and fixtures); `drill:plugins` stage `shiprocket` (stub). **The real Shiprocket API was never called** by any suite or drill; payload shapes come from recorded fixtures (`scripts/fixtures/shiprocket/`).
- **Status:** Partial. Verified: suite, drill. Real-API behaviour unverified.
- **Gaps:** no "test credentials" button; read-only integration: no label, AWB, pickup, NDR or return creation, no rate calculator or courier choice; one Shiprocket account per store; weight is one number for all products; no fee or COD decisions (by design).

### E39. Shiprocket: delivery date estimates (storefront)
- **Feature:** `lib/delivery/estimate-source.js` called by `app/api/pincode/route.js:41` and `app/api/checkout/route.js:104, 395`; courier code `courierEstimate` (`lib/plugins/first-party/shiprocket/sweep.js:91`).
- **What it does:** when the founder picks "Shiprocket" and the app is On and not killed, a shopper's PIN code gets the couriers' own min and max days; if couriers don't reach the PIN the store estimate is kept with `serviceable: false` ("Couriers don't reach this PIN code yet", ordering not blocked); no answer inside 1.5 s, a login failure or nothing usable falls back to the store's own estimate. Fees and COD are never decided here.
- **Frontend effect:** the delivery estimate on the product page, cart and checkout, and the estimate stored on the order.
- **Proof:** `test:shiprocket` (timeout, fallback, serviceability), `drill:plugins`.
- **Status:** Partial. Verified: suite, drill (stub).
- **Gaps:** one weight for every product; the cache is 12 h per PIN regardless of weight or COD; no cost or courier option shown to the shopper; a courier outage silently falls back (no merchant alert).

### E40. Shiprocket: tracking webhook key and the webhook address
- **Feature:** `components/admin/apps/ShiprocketCard.js`; `GET|POST /api/admin/apps/[id]/parcel-key` (`.../parcel-key/route.js:27-50`); public `POST /api/parcel-updates` (`app/api/parcel-updates/route.js:52-78`).
- **Who:** read `apps.read`; Rotate `apps.manage`.
- **What it does:** the card shows the address to paste into Shiprocket (`https://<store host>/api/parcel-updates`, warns if it contains words Shiprocket refuses) and whether a key is set. **Rotate** makes a new key shown once (the previous key works 24 h). The webhook compares `x-api-key` in constant time against a store-bound hash.
- **Backend:** `rotateWebhookKey` (`lib/couriers/tracking.js:206-231`) stores only a hash inside the install's encrypted secrets; audit `apps.shiprocket_token_rotate`. The webhook body is only a hint: it queues a `courier_refetch` job (idempotent per update) and Shiprocket's own answer is what gets written; an unknown AWB is logged and ignored (still 200); 300 requests a minute; body over 64 KB is 413.
- **Frontend effect:** the order page's tracking block updates after a refetch.
- **States:** 401 bad key; 404 when the app is not installed; 409 conflicts.
- **Proof:** `test:shiprocket`; `drill:plugins` stage `shiprocket`. Stub only.
- **Status:** Partial. Verified: suite, drill.
- **Gaps:** the key must be copied by hand into Shiprocket; no check that Shiprocket is actually calling it; `GET` ignores its `[id]` (`parcel-key/route.js:27-33`); no list of recent webhook calls.

### E41. Shiprocket: tracking sweep and the order-page timeline
- **Feature:** `shiprocketSweep` (`first-party/shiprocket/sweep.js:57`), `lib/couriers/tracking.js` (`dueShipments`, `applyTracking`), block `tracking` (`tracking_timeline`, slot `storefront.order.status`, data `block.js:24`).
- **What it does:** every 10 minutes: re-polls up to 50 parcels (not delivered, not fetched for 4 hours; then new fulfilments with an AWB from the last 30 days); a refused login stops the run. Writes `shipment_tracking` (status, courier, ETD, scans up to 50, no names or phone numbers). A move into out for delivery or delivered emits `order.delivery_updated` once per AWB and status (consumed by WhatsApp). The block shows headline, "Expected by ..." and scans for the order the shopper is already allowed to see; no courier call happens while the shopper waits.
- **Frontend effect:** the timeline on the order status page once the placement is Live (default Off).
- **Proof:** `test:shiprocket`, `drill:plugins` (a parcel moved along with fixtures).
- **Status:** Partial. Verified: suite, drill (stub).
- **Gaps:** works only when a fulfilment already carries an AWB (from Shopify; Storeasy never writes to Shopify); 50 parcels per 10 minutes; polling instead of push for most updates unless the webhook is set up; no RTO or NDR actions; no merchant view of tracking states or failures (shopper-facing only).

---

### E42. AI: provider layer and prompt guard
- **Feature:** `lib/ai/provider.js` (`complete`, `aiProvider`), `lib/ai/prompt-guard.js`.
- **Who:** code only (server).
- **What it does:** one door to a model: `AI_PROVIDER` = `anthropic` (default; raw `POST https://api.anthropic.com/v1/messages`, model `claude-sonnet-5-5` unless `AI_MODEL`, JSON-schema output, server-side refusal fallback), `openai` or `gemini` (need `AI_MODEL`), `stub` (tests and drills; refused in production). No key means "not set up" with honest words, never a mock. A provider failure is `AI_UNAVAILABLE`, a refusal `AI_REFUSED`. The prompt guard scrubs email, phone and handle shapes from catalog text and refuses an outgoing prompt that still holds an email, an Indian or E.164 phone, an `@handle` or an order id.
- **Backend:** one `fetch` with **no timeout or abort** (`provider.js:83-96`).
- **Proof:** `test:copilot` (41 checks: Anthropic body shape, OpenAI and Gemini model required, zero PII in every outgoing body, stub refuses production). **Anthropic, OpenAI and Gemini were never called for real in the suite; the design harness keeps the owner's real `ANTHROPIC_API_KEY`, so Insights can be run for real locally by hand (`scripts/design-harness.js:114-120`).**
- **Status:** Working (stubbed proof). Verified: suite.
- **Gaps:** one global provider and model per deployment, chosen by env, not per store or per task; merchants cannot choose a model; no bring-your-own-key; no streaming; no retries; no request timeout; no prompt or response logging for audit (only token counts); no content-safety layer beyond the copilot's banned-claims scan.

### E43. Copilot screen (`/admin/copilot`)
- **Feature:** `app/(console)/admin/(authed)/copilot/page.js`, `components/admin/copilot/{CopilotTasks,BudgetMeter,RunHistory,ProductPicker}.js`, `GET /api/admin/copilot` (`app/api/admin/copilot/route.js:27-37`). Main nav (`lib/admin/nav.js:52`).
- **Who:** read `storefront.read` (every role, support too, `copilot/page.js:21`). Run buttons follow the task's action (`copilotView`'s `can`, `lib/ai/view.js:18`); support gets none in the markup. Install button inside the page needs `apps.manage`.
- **What it does:** before install: "Install the AI copilot" card (calls the Apps install with no scopes). After: today's budget meter, a "blocked" notice when Storeasy has turned it off, it is Off in Apps, or no provider is set up (with the reason, for example `ANTHROPIC_API_KEY is missing`), three task cards (E44-E46), and the last 30 runs.
- **Backend:** `copilotState()` (`lib/ai/copilot.js:81-104`), `copilotView`; a failed read gives "We couldn't load the copilot" with Try again.
- **States:** not installed; Off; killed; not configured; ledger missing ("Your store needs an update", 503 `STORE_UPDATE_NEEDED`); loading; error.
- **Proof:** `test:copilot` (routes as every caller, support reads with no run controls); `drill:plugins` stage `copilot` (stub provider and fixtures).
- **Status:** Working. Verified: suite, drill (stub).
- **Gaps:** no model or provider choice, no tone or brand-voice editor on the page (voice comes from tenant config `brand_voice`), no free-form prompt, no image or blog tasks, no scheduled runs, no per-user usage.

### E44. Copilot task: Starter store
- **Feature:** POST `{ task: "starter" }` (`copilot/route.js:41-62`), writer `writeStarter` (`lib/ai/copilot.js:277`).
- **Who:** `storefront.write` (staff and up).
- **What it does:** from catalog and brand only (up to 20 available products, 20 collections, store name, tagline, voice, brand tokens), writes a home page draft: hero, a featured products rail, a short about text and up to 6 questions. If the home page has unpublished edits the draft is kept in **History** only; otherwise it becomes the draft.
- **Backend:** rules in order (`copilot.js:12-31`): kill switch, install enabled, provider configured, ledger ready (else `CopilotError`); prompt with products named p1, p2 (ids never leave); outgoing check; **budget reserved first** by one conditional insert; model call with schema; the answer is parsed and every suggestion is checked against registry limits and the banned-claims scan (`scanText` shopper and claims), dropping any hit and naming it; drafts written through `documents.saveVersion` and `saveDraft`; settle with real tokens. Audit `copilot.run` (task, tokens, drafts, removed) on success. Never publishes; never touches legal or policy documents.
- **Frontend effect:** none live. The draft appears in the editor (`/admin/editor?doc=doc_home`).
- **States:** 409 not installed, 409 off, 403 killed, 503 not configured, 429 budget, 502 provider failed or refused, 503 unavailable, "Nothing was made: ..." with reasons when everything was dropped.
- **Proof:** `test:copilot`, `drill:plugins` stage `copilot` (fixtures).
- **Status:** Working. Verified: suite, drill (stub).
- **Gaps:** no approval step before the draft lands (the draft exists at once; approval is the founder's Publish); the audit row holds no prompt, model or copy, so there is no review trail of what the AI wrote; one fixed output shape; no regenerate-section; no multi-language.

### E45. Copilot task: Product SEO and FAQs
- **Feature:** POST `{ task: "product_seo", productIds: [up to 10] }`, writer `writeProductSeo` (`copilot.js:350`), picker `ProductPicker.js`.
- **Who:** `storefront.write`.
- **What it does:** for each chosen product: a search title (<= 70), a search description (<= 160) and up to 6 questions with answers taken only from the product's own description, saved as product content drafts (or kept in History if the product has unpublished edits).
- **Backend:** as E44; `documents.openEntityContent`, `keepAsDraft`; products capped at 10 (`MAX_PRODUCTS`); a suggestion that is too long or claims something is dropped and named.
- **Proof:** `test:copilot`, `drill:plugins`.
- **Status:** Working. Verified: suite, drill (stub).
- **Gaps:** the picker lists only the first 200 products by title (`lib/ai/view.js:19`), so a bigger catalog cannot reach later products; no bulk run (all products, or by collection or tag); no title or alt-text tasks; no approval queue.

### E46. Copilot task: Offer ideas
- **Feature:** POST `{ task: "offer_ideas" }`, writer `writeOffers` (`copilot.js:409`).
- **Who:** `offers.write` (staff and up).
- **What it does:** up to 3 offers (a coupon with a code, tiered quantity, or buy X get one free), **created switched off**, never more than 30% off (a buy-x-get-one needs buy >= 3), with the reason in the title log; the founder tries each in the simulator before turning it on.
- **Backend:** `validateOffer`, `upsertOffer({ enabled: false })`; extra audit row `offers.write` per offer with `source: "copilot"` (`copilot.js:445`); offer id `copilot-<slug>-<hex>`.
- **Frontend effect:** offers appear in Offers as off. Nothing changes on the storefront until the founder turns one on.
- **Proof:** `test:copilot`, `drill:plugins`.
- **Status:** Working. Verified: suite, drill (stub).
- **Gaps:** the model sees prices and product text but no margin, cost or sales data, so ideas are not profit-aware; no link back from the offer to the run that made it beyond `config.source`; no approval workflow separate from the Offers screen.

### E47. AI budgets and usage (Copilot daily meter)
- **Feature:** `lib/ai/budget.js`, `components/admin/copilot/BudgetMeter.js`, ledger table `ai_usage_ledger` (migration 0043), platform metric `ai_copilot_tokens`.
- **Who:** read by everyone who can open the Copilot. Set by an operator through tenant config `ai_daily_tokens` (default 100,000 tokens a store day, store timezone).
- **What it does:** a run **reserves** (estimated prompt + `max_tokens`, including thinking) with one conditional `INSERT ... SELECT WHERE spent + reserve <= budget`, so concurrent runs cannot pass the cap; a provider failure before an answer frees the reservation; an answer settles with the provider's real tokens; a day's spend counts reserved rows at the reservation and settled rows at real tokens. The meter shows "N of M tokens used today; resets at midnight". Settle also records platform usage so operators see AI cost (`lib/platform/costs.js:13`).
- **Backend:** `reserve`, `settle`, `release`, `usageToday`, `listRuns`.
- **States:** 429 `AI_BUDGET` with the numbers and "ask Storeasy to raise it"; an old store without the ledger shows "isn't available".
- **Proof:** `test:copilot` (concurrency, release, settle).
- **Status:** Partial. Verified: suite.
- **Gaps:** **no UI or API anywhere to raise a store's budget** (`ai_daily_tokens` and `ai_budget_tokens` are read only by `lib/ai/*`; the operator tenant PATCH does not accept them, `app/api/platform/tenants/[id]/route.js:~60-110`); no per-user or per-task caps, no monthly view, no spend in money, no alert at 80%, no usage history beyond the 30 runs; a hung provider call leaves a `reserved` row that is never freed (D2).

### E48. Copilot run history
- **Feature:** `components/admin/copilot/RunHistory.js`; data `listRuns({ limit: 30 })`.
- **Who:** every role that can open the page.
- **What it does:** the last 30 runs: task, who, when, tokens, a "Running" or "Didn't finish" badge, and links to each draft or offer made. The copy and prompt are never shown again.
- **Proof:** `test:copilot`, `drill:plugins`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no paging or filter; no way to see what was written without opening each draft; no "undo this run" (the founder must discard each draft); a crashed run stays "Running" for ever; no failed-run row for a refused or unavailable provider with its reason (only `release`d rows show "Didn't finish").

### E49. AI insights (`/admin/insights`)
- **Feature:** `app/(console)/admin/(authed)/insights/page.js`, `components/admin/insights/InsightsList.js`, `app/api/admin/insights/route.js`, `lib/ai/insights.js`. Main nav `lib/admin/nav.js:51`. Not a plugin: it has no install, no kill switch and no Apps entry.
- **Who:** read `storefront.read` (the page has **no role check**: it only requires a signed-in actor, `insights/page.js:15-19`, while the GET route requires `storefront.read`); Generate, Apply, Dismiss, Restore `storefront.write` (staff and up).
- **What it does:** **Generate** asks the model for up to 5 proposals from facts about this store (catalog counts, top sellers from recent orders, **searches with zero results**, current hero, bundles); each proposal has a title, a mechanism, the facts it cites, and optionally a hero or announcement draft. **Apply** saves one draft through the content writer (a draft only; the announcement draft turns the bar on in the draft); **Dismiss** and **Restore** toggle status.
- **Backend:** `generateInsights` (`insights.js:203-245`): configured and not stub; monthly token budget (default 200,000, `ai_budget_tokens`) checked against the platform ledger (`ai_tokens`); PII regex guard; model reply must parse and every proposal must cite real fact ids and an allowlisted component, else the whole answer is rejected and nothing is stored; row in `ai_insights`; usage recorded. Model `AI_INSIGHTS_MODEL` (default `claude-haiku-5-5`) on Anthropic. `applyInsightDraft` writes through `lib/content-writes.js` and reports drafts that cannot yet be published. Audit action `storefront.write` on `ai_insight:<id>`.
- **Frontend effect:** a draft in the editor; nothing live until Publish.
- **States:** "Insights aren't set up for this store yet." (no key); "This month's budget is used up."; failed read gives Try again; support sees no controls.
- **Proof:** `test:copilot` (shared provider layer) and the suites that mention insights (`test:growth`, `test:growth-ui`, `test:console-shell`, `test:audit-hotfixes`); there is no `test-insights.js`. Not re-checked in this pass. Real Anthropic is callable on the local harness only if the owner's shell holds a key.
- **Status:** Working. Verified: code-read (provider layer: suite).
- **Gaps:** the kill switch `ff_plugin-ai-copilot` does **not** stop Insights; budget is checked then spent (not reserved), so concurrent clicks can overspend; **zero-result shopper search terms** (shopper-typed text, up to 40 chars each) go to the model, guarded only by a regex, which is a different privacy rule from the Copilot's "no search data"; AI_FAILED and AI_BUDGET answer as 422, not 502 or 429 (`insights/route.js` catch); no approval trail beyond the audit row; no model choice; budgets cannot be raised from any screen (D3).

---

### Plugin table

| Plugin id | Kill-switch flag | Slots / blocks | Events consumed | Events emitted | Outside service | Env vars | Works without them? |
|---|---|---|---|---|---|---|---|
| `trust-badges` | `ff_plugin-trust-badges` | `badges` (`badge_row`: `pdp.under_atc`, `pdp.below_fold`); `guarantee` (`notice`: `pdp.below_fold`, `footer.above`) | none | none | none | none | Yes, fully |
| `reviews` | `ff_plugin-reviews` | `stars` (`rating_summary`: `pdp.under_price`); `list` (`review_list`: `pdp.below_fold`); `links` (`link_list`: `order.status`) | `order.fulfilled` | none | email through the store's mail (Resend) for invites | `RESEND_API_KEY`, `MAIL_FROM` for real email | Yes; with no mail provider invites are not delivered but order-page links still work |
| `subscriptions` | `ff_plugin-subscriptions` | none (PDP and cart wired directly) | none (a 10-min sweep) | none | email for reminders | mail vars | Yes; no payment gateway needed (nothing is charged automatically; each renewal uses normal checkout, so Razorpay or COD as usual) |
| `whatsapp` | `ff_plugin-whatsapp` | none | `order.created`, `order.fulfilled`, `order.delivery_updated` (internal) | none | Meta WhatsApp Cloud API `graph.facebook.com` (v27.0) | `WHATSAPP_PROVIDER=meta`; per store: phone number ID, access token, app secret, verify token | **No in production:** nothing sends until `meta` is set and the store connects; outside production the stub records only |
| `shiprocket` | `ff_plugin-shiprocket` | `tracking` (`tracking_timeline`: `order.status`) | none (a 10-min sweep and a webhook) | `order.delivery_updated` (to WhatsApp only) | Shiprocket `apiv2.shiprocket.in` | `SHIPROCKET_PROVIDER` (`live` default in production, `stub` elsewhere); per store: API email and password, pickup PIN | Installs and saves without them; does nothing useful without credentials; estimates fall back to the store's own |
| `ai-copilot` | `ff_plugin-ai-copilot` | none (page `/admin/copilot`) | none | none | Anthropic (default), OpenAI or Gemini | `ANTHROPIC_API_KEY` (or the others), `AI_PROVIDER`, `AI_MODEL` | **No:** refuses with "isn't set up" when no key; never mocked |
| custom (`custom:<hex>`) | `ff_plugin-custom-<hex>` | none | the topics the founder chose (`order.created`, `order.fulfilled`) | none | the founder's own HTTPS address | none | Yes; needs a reachable endpoint |

Not a plugin but in this area: **AI insights** (E49) has no flag and no install.

### Every page.js and route.js in this area

Pages:
- `app/(console)/admin/(authed)/apps/page.js` (+ `loading.js`)
- `app/(console)/admin/(authed)/apps/[id]/page.js` (+ `loading.js`)
- `app/(console)/admin/(authed)/copilot/page.js`
- `app/(console)/admin/(authed)/insights/page.js`
- `app/(console)/admin/(authed)/reviews/page.js`
- `app/(console)/admin/(authed)/subscriptions/page.js`
- Storefront pages of the plugins: `app/(storefront)/reviews/write/page.js`, `reviews/optout/page.js`, `products/[handle]/reviews/page.js`, `m/stop/page.js`, `cart/r/[token]/route.js`

Admin API routes:
- `app/api/admin/apps/route.js` (GET catalog and installs; POST install, create_custom)
- `app/api/admin/apps/[id]/route.js` (GET; POST enable, disable, uninstall, settings)
- `app/api/admin/apps/[id]/blocks/route.js` (placements)
- `app/api/admin/apps/[id]/webhooks/route.js` (endpoint, rotate, test, pause, resume, resend, deliveries)
- `app/api/admin/apps/[id]/tokens/route.js` (create, revoke, scopes)
- `app/api/admin/apps/[id]/calls/route.js` (API call log)
- `app/api/admin/apps/[id]/whatsapp/route.js` (templates, log)
- `app/api/admin/apps/[id]/parcel-key/route.js` (Shiprocket key)
- `app/api/admin/copilot/route.js` (state, run)
- `app/api/admin/insights/route.js` (list, generate, dismiss, restore, apply)
- `app/api/admin/reviews/route.js` (queue, moderate, reply)
- `app/api/admin/subscriptions/route.js` (list, detail, pause, cancel)

Public routes (plugin side):
- `app/api/apps/v1/me/route.js`, `products/route.js`, `products/[handle]/route.js`, `collections/route.js`, `offers/route.js`, `orders/route.js`, `orders/[id]/route.js`
- `app/api/parcel-updates/route.js` (Shiprocket webhook)
- `app/api/whatsapp/webhook/route.js` (Meta webhook)
- `app/api/reviews/route.js` (buyer review and opt-out)
- `app/api/messaging/consent/route.js`, `app/api/messaging/stop/route.js` (WhatsApp consent, stop)
- `app/api/account/messaging/route.js` (account toggles), `app/api/account/subscriptions/route.js` (shopper subscriptions)
- `app/api/pincode/route.js` and `app/api/checkout/route.js` (call the Shiprocket estimate)
- `app/api/jobs/tick/route.js` (queues `plugin_sweep`; runs jobs)

### Routes with no UI caller

- `GET /api/admin/apps/[id]/calls` has a caller (`CallLog.js`); `GET /api/admin/apps` is used by the page server-side and by no client fetch (the page reads `listInstalls` directly), so the route is an API only.
- `POST /api/admin/apps/[id]/webhooks { endpoint: { topics } }`: the route and `saveEndpoint` accept a changed topic list; no UI sends `topics` (E11).
- `POST /api/admin/apps/[id]/tokens { scopes }` has a UI; none missing.
- `POST /api/admin/insights { restore }` and `{ dismiss }` have buttons; none missing.
- No admin route in this area lacks a test (every one is in `test:apps`, `test:app-tokens`, `test:plugin-webhooks`, `test:copilot`, `test:reviews`, `test:subscriptions`, `test:whatsapp` or `test:shiprocket`).

### UI with no working backend

- WhatsApp card "Connected to the WhatsApp Cloud API." and the Shiprocket settings have **no connection test**; the words come from field presence only (E31, E38).
- WhatsApp "Approve" is Storeasy-only; it has no Meta-side submission or status (E32).
- The Copilot "Install" button calls the generic Apps install; works.
- No other UI found without a backend.

### Enterprise gaps, ranked for this area

1. **No AI guardrails, approval trail or cost controls an enterprise buyer can use.** One env-chosen provider and model for the whole product; no per-store model choice or bring-your-own-key; the audit row stores task and token counts but not the prompt, model, or what was written; budgets (`ai_daily_tokens`, `ai_budget_tokens`) cannot be changed from any screen; no per-user caps, spend in money, or alerts; Insights bypasses the kill switch and the daily ledger; shopper search terms go to the model in Insights.
2. **No app marketplace and no OAuth for third parties.** Six first-party apps compiled in; custom apps use a pasted HTTPS address and a manually minted bearer token; no app registration, no OAuth install with scope consent, no listing, review or signing, no versioning, no developer docs portal beyond two markdown files, no sandbox store or test mode.
3. **No per-app observability, logs, retries control and billing.** Deliveries show only 50 rows, no search or export; no response bodies; no health or SLA; no usage or cost per app and no billing for apps; internal (first-party) deliveries have no alerting; sweeps have no merchant-visible last-run or error; throughput is capped near 120 sends an hour per app and 4 per store per minute.
4. **Permission review is thin.** Three read scopes only (`storefront.read`, `offers.read`, `orders.read`); no write scopes; the install dialog does not list events, outbound hosts or the data a plugin reads server-side; staff cannot see who changed an app; no approval workflow (request, approve) for installs by lower roles; no per-app rate limits other than the API v1 120 a minute (per instance without Upstash).
5. **Messaging and courier integrations are bring-your-own and unverified end to end.** WhatsApp needs the founder's own Meta setup, has no connection test, no template sync from Meta, no delivery receipts, and an unproven consent number; Shiprocket is read-only (no shipments, labels, NDR or returns), has no connection test, and has never been called against the real API in any test. Neither has a sandbox.
6. Smaller: no events beyond two order topics; five fixed storefront slots; no staged install or scheduled off; settings have no history or revert; uninstall leaves plain settings and data with no export or delete choice; Reviews has no import, photos, spam filter or feeds; Subscriptions does not charge automatically by design.

### Possible defects

Each is from code-read and needs a run to confirm. Ordered by impact.

- **D1. A failed WhatsApp send is never retried successfully.** `sendWhatsApp` claims the message by inserting a `notifications` row keyed by the idempotency key and `INSERT OR IGNORE` (`lib/messaging/whatsapp.js:187-194`). If Meta refuses, the row is saved with status `failed` and keeps the key. The handler reports `provider_failed` as a failed attempt (`handlers.js:55`), so the delivery retries; but the retry finds the held key, returns `{ duplicate: true }` and `sendGated` answers `skipped: already_sent` (`whatsapp.js:249`), which the handler counts as success. Result: the shopper never gets the message and the delivery shows Delivered. The suite creates and then deletes the failed row (`scripts/test-whatsapp.js:219-239`), so a retry was never tested. The cart reminder also marks the cart done on `provider_failed` (`whatsapp/sweep.js:74-75`). The "Approve" step does not check Meta's template state, so a template Meta has not approved fails exactly this way.
- **D2. Copilot budget reservations can stay held for the day.** The provider `fetch` has no timeout (`lib/ai/provider.js:83-96`) and the route has no `maxDuration`; if the function is killed mid-call the `reserved` row is never released or settled (`budget.js:94`) and counts against the day's budget until midnight; the run shows "Running" for ever (`RunHistory.js:8`). No reaper exists.
- **D3. Budget errors point the founder to something that cannot be done.** The 429 says "ask Storeasy to raise it", but no operator screen, route or script in the repo sets `ai_daily_tokens` or `ai_budget_tokens` (the tenant PATCH accepts only a fixed list, `app/api/platform/tenants/[id]/route.js`).
- **D4. Plugin send throughput is tight.** Per tick (one minute): 2 sends per app, 4 per store, 12 leased (`lib/platform/worker.js:70-74`). First-party handlers (WhatsApp, Reviews) count against the same store cap as custom apps, so a sale with hundreds of orders backs up order-confirmation WhatsApp messages and webhooks for hours.
- **D5. Insights ignores the plugin controls and double-spends.** Not covered by `ff_plugin-ai-copilot` or the Copilot install; the monthly budget is checked before the call and recorded after (`insights.js:211-242`), so parallel clicks pass together; failures answer 422 (`insights/route.js`, last catch); the page has no `storefront.read` check (`insights/page.js:15-19`), only a signed-in check (the data it hands a role without `storefront.read` is none today because every role holds it).
- **D6. Copilot product picker cannot reach large catalogs.** `copilotView` loads 200 products by title (`lib/ai/view.js:19`); the picker filters inside that list and shows 50.
- **D7. Uninstall wording overstates.** "its settings are cleared" (`AppDangerZone.js` words) but plain settings are kept on the archived row (`installs.js:271`).
- **D8. Reviews and Subscriptions admin pages stay usable after uninstall.** Neither page checks the install; the moderation queue and subscription actions keep working while the storefront side is off.
- **D9. "Verified buyer" is hard-coded.** `verified: true` for every review in the queue (`lib/reviews/moderate.js` listQueue); true today because reviews need an invite, but it is not read from data.
- **D10. Placements editable while an app is Off or killed.** `updatePlacement` checks neither (`placement.js:287-369`); a founder can switch a block Live and see no effect, with only a card note.
- **D11. Rate limits are per server instance.** Reviews POST uses the synchronous in-memory limiter (`app/api/reviews/route.js:33`), API v1 and the consent routes use `rateLimitAsync` that is per instance unless Upstash is configured (`docs/APPS_API.md:87`).
- **D12. Webhook "Edit address" cannot change events.** The route and library accept `topics`; the card sends only the URL (`WebhooksCard.js:136`).
- **D13. WhatsApp "Connected" is a field-presence check.** `connection()` says "Connected to the WhatsApp Cloud API." from settings only (`whatsapp.js:167-170`); it also demands the app secret that sending itself does not need.
- **D14. WhatsApp opt-in is not verified.** A typed phone is trusted (`consent.js:109` says so); marketing ticks are capped but order-update ticks are not capped per phone, so someone can sign another person up for order updates.
- **D15. Shiprocket parcel-key GET ignores its `[id]`.** It answers for whichever Shiprocket install the store has (`parcel-key/route.js:27-33`); harmless but inconsistent.
- **D16. Plugin version is never updated.** `plugin_installs.version` is written at install (`installs.js:232`) and the page shows it; a code upgrade to a manifest leaves it stale, and nothing migrates settings.
- **D17. `GET /api/admin/apps` returns the catalog and installs but the page reads them directly.** Two read paths that can drift (not a bug today).

Verified in this pass: code-read only. Not run: any suite, any drill, any provider call.


---

## File index: paths the sections cite by URL

The sections above cite these files by their URL (for example `/admin/offers/<id>`), not by file path. This index maps each file to its section, so the coverage check (`node docs/atlas/coverage.mjs admin`) can confirm that no page or route is missing.

| File | Section |
|---|---|
| `app/(console)/admin/(authed)/automations/page.js` | B (Automations) |
| `app/(console)/admin/(authed)/bundles/[id]/page.js` | B (Bundles) |
| `app/(console)/admin/(authed)/experiments/[slug]/page.js` | B (Experiments) |
| `app/(console)/admin/(authed)/experiments/page.js` | B (Experiments) |
| `app/(console)/admin/(authed)/offers/[id]/page.js` | B (Offers) |
| `app/(console)/admin/(authed)/quizzes/[slug]/page.js` | B (Quizzes) |
| `app/(console)/admin/(authed)/releases/page.js` | A (publishing; the page is a redirect since 1.2.0) |
| `app/(console)/admin/(authed)/settings/audit/page.js` | D (Settings) |
| `app/(console)/admin/(authed)/settings/checkout/page.js` | D (Settings) |
| `app/(console)/admin/(authed)/settings/domains/page.js` | D (Settings) |
| `app/(console)/admin/(authed)/settings/help/page.js` | D (Settings) |
| `app/(console)/admin/(authed)/settings/markets/page.js` | D (Settings) |
| `app/(console)/admin/(authed)/settings/shipping/page.js` | D (Settings) |
| `app/(console)/admin/(authed)/settings/tracking/page.js` | D (Settings) |
| `app/(console)/admin/(authed)/themes/[id]/page.js` | A (Themes) |
| `app/api/admin/accept-invite/route.js` | D (invites) |
| `app/api/admin/automations/route.js` | B (Automations) |
| `app/api/admin/bundles/route.js` | B (Bundles) |
| `app/api/admin/documents/route.js` | A (Studio, Editor, History) |
| `app/api/admin/media/route.js` | A (Media) |
| `app/api/admin/offers/[id]/revert/route.js` | B (Offers) |
| `app/api/admin/offers/[id]/route.js` | B (Offers) |
| `app/api/admin/offers/route.js` | B (Offers) |
| `app/api/admin/offers/simulate/route.js` | B (Offers) |
| `app/api/admin/offers/targets/route.js` | B (Offers) |
| `app/api/admin/onboarding/route.js` | D (Onboarding) |
| `app/api/admin/preview-session/route.js` | A (preview) |
| `app/api/admin/releases/route.js` | A (publishing; the page is a redirect since 1.2.0) |
| `app/api/admin/shopify/callback/route.js` | D (Connect Shopify) |
| `app/api/admin/support-entry/route.js` | D (support access; see platform.md 7.2) |
