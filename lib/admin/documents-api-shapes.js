// P3-SCAFFOLD (phase 3 plan decision 3): the one response contract of the
// documents console API (PUT /api/admin/documents, lib/admin/documents-api.js)
// for phase 3. Data only: no imports, no functions, edge-safe.
//
// Who reads it:
//   - the batch 1 and 2 server tests assert each response they get against the
//     example of that outcome here (the same keys, all the way down);
//   - P3-SESSION's client (components/admin/editor/documentsApi.js) imports it,
//     and its tests feed every example below to the client's mapper;
//   - P3-PUBLISHUI and the other editor parts render these examples (SSR).
//
// Shape of this file:
//   SHAPES[operation] = {
//     request:          an example request body, exactly as the editor sends it;
//     requestOptional?: key paths of the request that may be left out;
//     access:           the capability requireAdmin checks for it;
//     outcomes:         { name: { status, since, body, optional?, addedInPhase3? } },
//     sameOutcomesAs?:  the operation whose outcomes this one shares, instead
//                       of its own `outcomes` (publishSet answers what publish
//                       answers). A walker must follow it: publishSet has no
//                       outcomes key.
//   }
//   COMMON.outcomes: the outcomes any operation can give (400 parse, 401/403,
//   404, 428, 5xx, 501) unless the operation lists its own.
//
//   status    the HTTP status of that outcome.
//   since     "p2": the API emits it today (code and fields copied from
//             lib/admin/documents-api.js, lib/documents/*.js and
//             lib/cms/issues.js, nothing renamed); "p3": added in phase 3;
//             "p4": added in phase 4 (P4-LIVEROW: product and collection
//             content, the cart ruling, the in-batch mode guard).
//             An outcome is "p3" when it is new, even if its code is reused
//             from today (PUBLISHED_ELSEWHERE for Undo, for example).
//   body      one example of the whole body: every key it carries. Values are
//             examples of the right type, never real data.
//   optional  key paths that may be absent from a real body, written with
//             "[]" for "every element", e.g. "rows[].note". Every key not
//             listed here is always present. The example still shows every
//             optional key, so its type is known. A key whose value may be
//             null is not optional: it is present with null (its comment says so).
//
// Fields marked "p3" inside a "p2" outcome are added to that outcome in phase 3
// (the owner item is named); until then the API leaves them out. They are
// listed in `addedInPhase3` on that outcome so a phase 2 response can still be
// compared against the rest.
//
// Plain words: every `error` and `message` is founder-facing text. No code,
// hash, raw actor id or version id is ever shown to the founder; the ids in
// these bodies are for the editor only.

export const SHAPES_VERSION = 1;

// ---- shared pieces -------------------------------------------------------------------
// Written out again in each body below (no references), so each example reads
// on its own. These are the named pieces the bodies are made of.

// An issue as lib/cms/issues.js issue() makes it (ISSUE_KEYS). severity is
// "error", "warning" or "incomplete" (draft mode). Any of the position keys
// may be null.
export const ISSUE = {
  documentId: "doc_home",
  sectionId: "sec_hero",
  blockId: null,
  field: "title",
  code: "REQUIRED",
  severity: "error",
  message: "Add a title.",
  autoFix: null,
};

// A publish issue (P3-CHECKS): the issue above plus
//   level    "blocks" | "warns" | "inherited"
//   anchor   the field anchor the editor scrolls to, P3-VALIDATE's
//            fieldAnchor(): "f-<sectionId, or doc for a document-level
//            field>-<field path with . turned into ->" ("f-sec_hero-title")
//   where    plain words for where it is, "<section> · <field>" ("Hero · Title",
//            the "Banner · Button" form)
//   actions  what the founder can do about it, at least one, each one of
//            {type: "hideSection",   documentId, sectionId}   a block in a section
//            {type: "removeSection", documentId, sectionId}   a structure block in
//                                    a section, or a reference warning there
//            {type: "removeItem",    documentId, sectionId?, field, index}
//                                    one entry of a list (a product, a menu
//                                    item, an old address); sectionId only
//                                    inside a section
//            {type: "publishBoth",   documentId}              publish the link's
//                                    target with this (its offer.publishSet entry)
//            {type: "openField",     documentId, sectionId?, field?}
//                                    go to the field (P3-CHECKS: when nothing
//                                    else fits, so every issue has an action)
// level (P3-CHECKS, lib/documents/checks.js levelOf):
//   blocks     severity "error": nothing is published
//   warns      a warning, or an error in a hidden section
//   inherited  already live like this (classify's id-stripped section
//              compare), or a design colour pair unchanged from live
export const PUBLISH_ISSUE = {
  ...ISSUE,
  level: "blocks",
  anchor: "f-sec_hero-title",
  where: "Hero · Title",
  actions: [
    { type: "hideSection", documentId: "doc_home", sectionId: "sec_hero" },
    { type: "removeItem", documentId: "doc_home", sectionId: "sec_hero", field: "buttons", index: 1 },
  ],
};
export const PUBLISH_ISSUE_OPTIONAL = ["actions[].sectionId", "actions[].field", "actions[].index"];
export const PUBLISH_ACTION_TYPES = ["hideSection", "removeSection", "removeItem", "publishBoth", "openField"];

// A document as the console gets it: lib/documents/service.js fromRow() plus
// publicDocument() (live, unpublishedChanges). slug, entityId,
// publishedVersionId, publishedHash, undoneVersionId and archivedAt may be null.
export const DOCUMENT = {
  id: "doc_home",
  type: "home",
  slug: null,
  entityId: null,
  label: "Home page",
  body: { type: "home", sections: [] },
  draftHash: "h_draft",
  revision: 3,
  schemaVersion: 1,
  publishedVersionId: "ver_live",
  publishedHash: "h_live",
  undoneVersionId: null,
  archivedAt: null,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-02T10:00:00.000Z",
  live: true,
  unpublishedChanges: true,
};

// P3-COMMIT: getDocument's document and every listDocuments row carry what
// this actor may do with it. reason is null when canPublish is true; for staff
// it is "Only the store owner or an admin can publish. You can edit and preview."
// Phase 10 line 1: a document's open schedule (lib/documents/schedule.js
// scheduleOf), or null. status: pending | running | stale | failed; by is a
// plain name; reason (founder words) is null unless stale or failed.
export const SCHEDULE = { setId: "sset_1", at: "2026-12-01T04:30:00.000Z", status: "pending", by: "Asha", reason: null };
export const SCHEDULE_STATUSES = ["pending", "running", "stale", "failed"];

export const ACCESS = { canPublish: false, reason: "Only the store owner or an admin can publish. You can edit and preview." };

// The `current` of a 409 refusal: the document as it is now (DOCUMENT), plus
// (P3-CHANGES, service.js stale 409; P3-UNDO for PUBLISHED_ELSEWHERE;
// P3-CHECKS for the publish conflicts DOCUMENT_CHANGED, DRAFT_CHANGED and
// PUBLISHED_ELSEWHERE, sent from batch 2)
//   updatedBy      who saved it last, "<kind>:<id>" (for the editor only); null
//                  when nobody is recorded
//   updatedByName  that person's plain name; "another tab" for the same actor
export const CURRENT = { ...DOCUMENT, updatedBy: "merchant:usr_1", updatedByName: "Asha" };

// A set the founder may publish instead (P3-CHECKS): the documents and the
// revision and draft hash the server saw, to send back as publishSet.
export const OFFER = {
  publishSet: [
    { id: "doc_home", revision: 3, draftHash: "h_draft", label: "Home page" },
    { id: "doc_7Q2M4K8P1R5T9V3X", revision: 2, draftHash: "h_draft2", label: "Diwali sale" },
  ],
};

// Undo arguments for one published row (P3-CHECKS on publish, P3-UNDO on
// listRecentlyPublished): send as { undo: { id, logId }, revision }.
export const UNDO_ARGS = { id: "doc_home", revision: 4, logId: "log_1" };

// A dry run of undo, unpublish or undoSet (P3-UNDO): nothing is written.
//   willTakeOffline  true when this would take a page offline
//   linkers          live documents that link to it (document_refs)
//   changes          what would change, in words (lib/documents/diff.js)
//   target           the version it goes back to, or null when it goes offline
//                    (and for a set)
export const DRY_RUN = {
  ok: true,
  willTakeOffline: false,
  linkers: [{ id: "doc_7Q2M4K8P1R5T9V3X", label: "Diwali sale" }],
  changes: [{ words: "Hero: title changed" }],
  target: { versionId: "ver_prev", name: "Published 2 Nov, 10:00 by Asha" },
};

// ---- P6-OPEN (PUB-12): "Before you open your store" -------------------------------------
// lib/documents/opening.js openingReport(). since "p6".
//   opening  true when the store has no live release yet. On an open store:
//            { opening: false, items: [], offer: null }.
//   items    EVERY item, ok ones included, in this fixed order: payment,
//            maintenance (only while it is on), privacy, returns, test_order,
//            catalog, contact, design. contact and catalog are additions beyond
//            the spec's three items.
//            { id, level, title, message, href, who, linkLabel?, actions? }
//              level      "block" | "warn" | "info" | "ok"
//              href       a console address, or null
//              who        null | "support" (only Storeasy support can fix it)
//              linkLabel  the words of the href link; "Fix this" when absent
//              actions    buttons the editor panel runs (and only it):
//                         { type: "startPolicy", kind: "privacy"|"returns", label }
//                         { type: "markPolicyRead", id, revision, label }
//            Every item that is not ok has an href, who "support", or a
//            non-empty actions list.
//   offer    { publishSet: [...the set's items, the unpublished doc_design
//            draft when it is left out, each founder-saved policy draft of a
//            kind that is neither live nor in the set] } or null when it would
//            add nothing; items are OFFER's ({ id, revision, draftHash, label }).
//            A policy starter draft is never in an offer.
export const OPENING_LEVELS = ["block", "warn", "info", "ok"];
export const OPENING_ITEM_IDS = ["payment", "maintenance", "privacy", "returns", "test_order", "catalog", "contact", "design"];
export const OPENING_ACTION_TYPES = ["startPolicy", "markPolicyRead"];
export const OPENING_REPORT = {
  opening: true,
  items: [
    { id: "payment", level: "block", title: "Checkout is turned off", message: "Checkout is turned off, so shoppers can't pay. Turn it on in Settings.", href: "/admin/settings/checkout", who: null, linkLabel: "Open Settings" },
    { id: "privacy", level: "block", title: "Privacy page", message: "Your store needs a privacy page before it opens. Start one from a template, then read it and save it.", href: null, who: null, actions: [{ type: "startPolicy", kind: "privacy", label: "Start a privacy page" }] },
    {
      id: "returns",
      level: "block",
      title: "Returns page",
      message: "We started a returns page (your terms, returns and refunds) for you from a template. It's a starting point, not legal advice: read it, change what you need and save it before you open.",
      href: "/admin/editor?doc=doc_7Q2M4K8P1R5T9V3X",
      who: null,
      linkLabel: "Read it",
      actions: [{ type: "markPolicyRead", id: "doc_7Q2M4K8P1R5T9V3X", revision: 1, label: "I've read it" }],
    },
    { id: "test_order", level: "warn", title: "No test order yet", message: "Your store is private, so place it from the editor's preview: add a product to the cart and pay cash on delivery. Cancel it after.", href: "/admin/editor", who: null, linkLabel: "Open your preview" },
    { id: "design", level: "info", title: "Colours and logo", message: "Your colours and logo go live too.", href: "/admin/editor?doc=doc_design", who: null, linkLabel: "See your colours" },
  ],
  offer: { publishSet: [{ id: "doc_home", revision: 3, draftHash: "h_draft", label: "Home page" }, { id: "doc_design", revision: 2, draftHash: "h_design", label: "Design" }] },
};
// key paths of a report that may be absent (offer is never absent: it is null)
export const OPENING_REPORT_OPTIONAL = ["items[].linkLabel", "items[].actions", "items[].actions[].kind", "items[].actions[].id", "items[].actions[].revision"];
const REPORT_OPTIONAL = ["report.items[].linkLabel", "report.items[].actions", "report.items[].actions[].kind", "report.items[].actions[].id", "report.items[].actions[].revision"];

// ---- outcomes every operation can give -----------------------------------------------

const UNREADABLE = "The editor sent something we couldn't read, so nothing was saved. Reload the page and try again.";
const UNREADABLE_PUBLISH = "The editor sent something we couldn't read, so nothing was published. Reload the page and try again.";

export const COMMON = {
  outcomes: {
    // parseDocumentsOperation, before any authorization (documents-api.js).
    // P3-COMMIT: for publish operations the words say "…nothing was published…".
    noOperation: { status: 400, since: "p2", body: { error: UNREADABLE, code: "NO_OPERATION" } },
    unknownOperation: { status: 400, since: "p2", body: { error: UNREADABLE, code: "UNKNOWN_OPERATION" } },
    ambiguousOperation: { status: 400, since: "p2", body: { error: UNREADABLE, code: "AMBIGUOUS_OPERATION" } },
    malformed: { status: 400, since: "p2", body: { error: UNREADABLE, code: "MALFORMED" } },
    // P3-COMMIT: a malformed publish, publishSet, unpublish, undo or undoSet
    malformedPublish: { status: 400, since: "p3", body: { error: UNREADABLE_PUBLISH, code: "MALFORMED" } },
    // requireAdmin (lib/admin-auth.js): no code, by design. 403 names the
    // role: "Your role (<role>) can't do that" (staff here).
    unauthorized: { status: 401, since: "p2", body: { error: "Unauthorized" } },
    forbidden: { status: 403, since: "p2", body: { error: "Your role (staff) can't do that" } },
    // NotFoundError through failure() (lib/cms/issues.js).
    notFound: { status: 404, since: "p2", body: { error: "This page no longer exists. It may have been deleted. Reload to see your pages.", code: "NOT_FOUND" } },
    // ValidationError through failure(): validationBody(issues).
    validationFailed: {
      status: 422,
      since: "p2",
      body: { error: "There's 1 thing to fix", code: "VALIDATION_FAILED", issues: [ISSUE], errors: ["Add a title."], warnings: [] },
    },
    // infrastructure, through failure() (INFRA_CODES): never the founder's.
    databaseNotReady: { status: 503, since: "p2", body: { error: "Your store needs an update on our side first, so nothing was saved. Your changes are still here. Please contact support and we'll finish it.", code: "DATABASE_NOT_READY", retryable: false } },
    databaseUnavailable: { status: 503, since: "p2", body: { error: "We couldn't reach your store's data just now, so nothing was saved. Your changes are still here. Try again in a minute.", code: "DATABASE_UNAVAILABLE", retryable: true } },
    databaseError: { status: 503, since: "p2", body: { error: "We couldn't reach your store's data just now, so nothing was saved. Your changes are still here. Try again in a minute.", code: "DATABASE_ERROR", retryable: true } },
    saveConflict: { status: 409, since: "p2", body: { error: "Someone else saved at the same moment, so nothing was saved. Your changes are still here. Reload to see their version, then try again.", code: "SAVE_CONFLICT", retryable: true } },
    internalError: { status: 500, since: "p2", body: { error: "Something went wrong on our side, so nothing was saved. Your changes are still here. Try again, and contact support if it keeps happening.", code: "INTERNAL_ERROR", retryable: true } },
    // P3-COMMIT: the stubs in lib/documents/undo.js and changes.js until
    // their owners land (NotBuiltError, lib/documents/build.js).
    notBuilt: { status: 501, since: "p3", body: { error: "This isn't available yet.", code: "NOT_BUILT" } },
  },
};

// A store whose stored mode is not 'documents' (lib/cms-mode.js
// STORE_MODE_INVALID_MESSAGE): every write and mode read, and a batch whose
// documents guard fired, answer this 5xx (Phase 1, legacy code removal).
const MODE_INVALID = { status: 500, since: "p2", body: { error: "Something is wrong with this store's setup on our side, so nothing changed. Please contact support and we'll fix it.", code: "STORE_MODE_INVALID", retryable: false } };

const REVISION_SAVE = { status: 428, since: "p2", body: { error: "The editor didn't say which version you started from, so nothing was saved. Reload the page and try again.", code: "REVISION_REQUIRED" } };
const REVISION_PUBLISH = { status: 428, since: "p2", body: { error: "The editor didn't say which version you started from, so nothing was published. Reload the page and try again.", code: "REVISION_REQUIRED" } };

// service.js stale(): 409 with the current document.
const CHANGED_SAVE = {
  status: 409,
  since: "p2",
  addedInPhase3: ["current.updatedBy", "current.updatedByName"],
  body: { error: "This page was changed somewhere else since you opened it, so nothing was saved. Your changes are still here: compare them with the current version, then save again.", code: "DOCUMENT_CHANGED", current: CURRENT },
};
const ARCHIVED_SAVE = { status: 409, since: "p2", body: { error: "This page was archived, so nothing was saved. Reload to see your pages.", code: "DOCUMENT_ARCHIVED", current: DOCUMENT } };
// service.js slugTaken(): `other` is null when the other page couldn't be
// read back. P3: other gains `label` (the document's label) beside today's
// `title` (its meta title, else its label); `title` is kept, not renamed.
const SLUG_TAKEN_SAVE = {
  status: 409,
  since: "p2",
  addedInPhase3: ["other.label"],
  body: { error: "Another page already uses /about: About us", code: "SLUG_TAKEN", slug: "about", other: { id: "doc_7Q2M4K8P1R5T9V3X", title: "About us", label: "About us" } },
};
// P4-LIVEROW: the cart's old CART_NOT_AVAILABLE refusal is gone (plan OQ-6:
// doc_cart saves with storefront.write and publishes with storefront.publish).

// P4-LIVEROW (OVL-01): a write naming a field Shopify owns (price, handle,
// tags, product_type, variants, …). issues: every issue, as in a 422.
const SHOPIFY_OWNED = {
  status: 422,
  since: "p4",
  body: {
    error: "Shopify owns the price, so it can't be changed here. Change it in Shopify; your store picks it up with the next catalog update.",
    code: "SHOPIFY_OWNED",
    issues: [{ ...ISSUE, sectionId: null, field: "price", code: "SHOPIFY_OWNED", message: "Shopify owns the price, so it can't be changed here. Change it in Shopify; your store picks it up with the next catalog update." }],
  },
};
// P4-LIVEROW (OVL-05, the title gate): a save that sets a new name, product
// type shown or brand shown while the gate is closed. field is the setting
// key. Clearing one is never refused. P4-SEARCH: the gate is open on every
// store now (OQ-1 (b)); its shape stays for a future gate, and error is the
// words of the condition that blocked (lib/catalog/title-gate.js CONDITIONS;
// the example is the readers condition's).
const TITLE_NOT_EDITABLE = {
  status: 409,
  since: "p4",
  body: { error: "Some screens of your store's admin still show Shopify's product names, so a new name can't be saved yet.", code: "TITLE_NOT_EDITABLE", field: "title" },
};
// P4-LIVEROW (MIG-03): the store left documents mode between the pre-check
// and the batch, whose guard refused it. Nothing changed.
// P4-SEARCH: Undo's title belt (undo and undoSet), see undo.titleNotPublishable.
const UNDO_TITLE_NOT_PUBLISHABLE = {
  status: 409,
  since: "p4",
  body: {
    error: "The earlier name for “Whey Gold” can't go live again yet, because some screens of your store's admin still show Shopify's product names. Nothing was changed.",
    code: "TITLE_NOT_PUBLISHABLE",
    documents: [{ id: "doc_prod_0123456789abcdef", label: "Whey Gold" }],
  },
};

// A draft write's 200: the document and the issues that ride along
// (incomplete and warnings; draft mode never refuses for those).
const SAVED = { status: 200, since: "p2", body: { ok: true, document: DOCUMENT, issues: [{ ...ISSUE, severity: "incomplete" }] } };

// The busy and unknown answers of a guarded build (publish.js; P3-UNDO reuses
// them through runGuardedBuild).
const PUBLISH_BUSY = { status: 503, since: "p2", body: { error: "Publishing is busy, try again in a moment: nothing was published. Your live store hasn't changed.", code: "PUBLISH_BUSY" } };
const PUBLISH_UNKNOWN = { status: 503, since: "p2", body: { error: "Your publish may have gone live. Reload to check.", code: "PUBLISH_UNKNOWN", release: { id: "rel_1" } } };
const PUBLISH_FAILED = { status: 500, since: "p2", body: { error: "Something went wrong on our side, so nothing was published. Your live store hasn't changed. Try again, and contact support if it keeps happening.", code: "PUBLISH_FAILED", reason: "THREW" } };
const DOCUMENT_DELETED = { status: 404, since: "p2", body: { error: "This page was deleted while you were publishing. Reload to see the current pages.", code: "DOCUMENT_DELETED", missing: ["doc_home"] } };

// ---- operations ----------------------------------------------------------------------

export const SHAPES = {
  // ---- reads (storefront.read) ----
  getDocument: {
    access: "storefront.read",
    request: { getDocument: "doc_home" }, // or { getDocument: { id } }
    outcomes: {
      ok: { status: 200, since: "p2", addedInPhase3: ["document.access", "document.schedule"], body: { ok: true, document: { ...DOCUMENT, access: ACCESS, schedule: SCHEDULE } } },
      notFound: COMMON.outcomes.notFound,
    },
  },
  listDocuments: {
    access: "storefront.read",
    request: { listDocuments: { type: "page", includeArchived: false } }, // or { listDocuments: true }
    outcomes: {
      // service.js listDocuments(): no body. slug, entityId and archivedAt may be null.
      ok: {
        status: 200,
        since: "p2",
        addedInPhase3: ["documents[].access", "documents[].schedule"],
        body: {
          ok: true,
          documents: [
            { id: "doc_home", type: "home", slug: null, entityId: null, label: "Home page", revision: 3, live: true, unpublishedChanges: true, offline: false, archivedAt: null, updatedAt: "2026-11-02T10:00:00.000Z", access: ACCESS, schedule: SCHEDULE },
          ],
        },
      },
    },
  },
  listHistory: {
    access: "storefront.read",
    request: { listHistory: "doc_home" }, // or { listHistory: { id } }
    outcomes: {
      // versions.js listVersions(): by is a plain name, never a raw actor id;
      // note may be null. kind: checkpoint, published, undo_saved.
      // Phase 10 line 2: 50 a page (more: an older page exists; ask with
      // before: { at, id } of the last version shown); events are the
      // publish_log rows between them (kind offline | undone | scheduled),
      // never restorable
      ok: {
        status: 200,
        since: "p2",
        addedInPhase3: ["events", "more"],
        body: {
          ok: true,
          versions: [{ id: "ver_1", kind: "published", createdAt: "2026-11-02T10:00:00.000Z", by: "Asha", note: null, live: true }],
          events: [{ id: "log_1", kind: "offline", createdAt: "2026-11-02T09:00:00.000Z", by: "Asha" }],
          more: false,
        },
      },
      notFound: COMMON.outcomes.notFound,
    },
  },
  // Phase 10 line 2: what restoring a version would change in the draft (or,
  // with base "live", compared with what is live). lib/documents/changes.js.
  compareVersion: {
    access: "storefront.read",
    request: { compareVersion: { id: "doc_home", versionId: "ver_1", base: "draft" } },
    requestOptional: ["compareVersion.base"],
    outcomes: {
      ok: { status: 200, since: "p10", body: { ok: true, base: "draft", same: false, rows: [{ kind: "added", words: "Hero added" }] } },
      noLive: { status: 200, since: "p10", body: { ok: true, base: "live", same: false, rows: [], noLive: true } },
      modeInvalid: MODE_INVALID,
      // the document, or a version that isn't this document's (pruned, another document's or store's)
      notFound: COMMON.outcomes.notFound,
      pruned: { status: 404, since: "p10", body: { error: "That earlier version no longer exists. Reload to see the versions you can restore.", code: "NOT_FOUND" } },
    },
  },

  // ---- draft writes (storefront.write) ----
  createDocument: {
    access: "storefront.write",
    request: { createDocument: { type: "page", meta: { slug: "about", title: "About us" }, body: null, entityId: null } },
    outcomes: {
      ok: SAVED,
      modeInvalid: MODE_INVALID,
      // `current` only when the existing document could be read (a singleton).
      exists: { status: 409, since: "p2", optional: ["current"], body: { error: "Home page already exists, so nothing new was made. Reload to open it.", code: "DOCUMENT_EXISTS", current: DOCUMENT } },
      slugTaken: SLUG_TAKEN_SAVE,
      validationFailed: COMMON.outcomes.validationFailed,
      shopifyOwned: SHOPIFY_OWNED,
      titleNotEditable: TITLE_NOT_EDITABLE,
    },
  },
  saveDraft: {
    access: "storefront.write",
    request: { saveDraft: { id: "doc_home", body: { type: "home", sections: [] } }, revision: 3 },
    outcomes: {
      ok: SAVED,
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_SAVE,
      changed: CHANGED_SAVE,
      archived: ARCHIVED_SAVE,
      slugTaken: SLUG_TAKEN_SAVE,
      notFound: COMMON.outcomes.notFound,
      validationFailed: COMMON.outcomes.validationFailed,
      shopifyOwned: SHOPIFY_OWNED,
      titleNotEditable: TITLE_NOT_EDITABLE,
    },
  },
  discardDraft: {
    access: "storefront.write",
    request: { discardDraft: "doc_home", revision: 3 },
    outcomes: {
      ok: SAVED,
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_SAVE,
      nothingPublished: { status: 409, since: "p2", body: { error: "Home page has never been published, so there is no live version to go back to.", code: "NOTHING_PUBLISHED" } },
      changed: CHANGED_SAVE,
      archived: ARCHIVED_SAVE,
      slugTaken: SLUG_TAKEN_SAVE,
      notFound: COMMON.outcomes.notFound,
      validationFailed: COMMON.outcomes.validationFailed,
    },
  },
  restoreVersion: {
    access: "storefront.write",
    request: { restoreVersion: { id: "doc_home", versionId: "ver_1" }, revision: 3 },
    outcomes: {
      ok: SAVED,
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_SAVE,
      changed: CHANGED_SAVE,
      archived: ARCHIVED_SAVE,
      slugTaken: SLUG_TAKEN_SAVE,
      notFound: COMMON.outcomes.notFound,
      validationFailed: COMMON.outcomes.validationFailed,
    },
  },
  archive: {
    access: "storefront.write",
    request: { archive: "doc_7Q2M4K8P1R5T9V3X", revision: 2 },
    outcomes: {
      ok: { status: 200, since: "p2", body: { ok: true, document: { ...DOCUMENT, archivedAt: "2026-11-02T10:00:00.000Z", live: false, publishedVersionId: null, publishedHash: null }, issues: [] } },
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_SAVE,
      cannotArchive: { status: 409, since: "p2", body: { error: "The header is part of every store, so it can't be archived.", code: "CANNOT_ARCHIVE" } },
      // P4-LIVEROW: product and collection content say "This product's
      // content is live, so it can't be archived. To go back to what Shopify
      // sends, choose Use Shopify's on each field and publish."
      live: { status: 409, since: "p2", body: { error: "This page is live. Take it offline first, then archive it.", code: "DOCUMENT_LIVE" } },
      changed: CHANGED_SAVE,
      archived: ARCHIVED_SAVE,
      notFound: COMMON.outcomes.notFound,
    },
  },
  // P3-CHANGES (lib/documents/changes.js): the live version of one section
  // goes back into the draft. A checkpoint is written first.
  keepLiveSection: {
    access: "storefront.write",
    request: { keepLiveSection: { id: "doc_home", sectionId: "sec_banner" }, revision: 3 },
    outcomes: {
      ok: { status: 200, since: "p3", body: { ok: true, document: DOCUMENT } },
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_SAVE,
      changed: CHANGED_SAVE,
      archived: ARCHIVED_SAVE,
      notFound: COMMON.outcomes.notFound,
      validationFailed: COMMON.outcomes.validationFailed,
      notBuilt: COMMON.outcomes.notBuilt,
    },
  },
  // P3-CHANGES: keeps a body (another tab's draft) as an undo_saved version.
  // No revision: the draft, revision and hash never change.
  // P3-FIX5: from "backup" (optional; the editor's local backup offer) notes
  // the version "Edits this browser kept" instead of "Kept from another tab".
  keepAsEarlierDraft: {
    access: "storefront.write",
    request: { keepAsEarlierDraft: { id: "doc_home", body: { type: "home", sections: [] }, from: "backup" } },
    requestOptional: ["keepAsEarlierDraft.from"],
    outcomes: {
      ok: { status: 200, since: "p3", body: { ok: true, savedVersion: { id: "ver_kept", note: "Kept from another tab" } } },
      modeInvalid: MODE_INVALID,
      tooManyKept: { status: 409, since: "p3", body: { error: "There are already 10 kept drafts for this page. Open Earlier versions to tidy them.", code: "TOO_MANY_KEPT" } },
      // P3-FIX2: refused like saveDraft (nothing stored)
      archived: ARCHIVED_SAVE,
      notFound: COMMON.outcomes.notFound,
      validationFailed: COMMON.outcomes.validationFailed,
      notBuilt: COMMON.outcomes.notBuilt,
    },
  },

  // ---- publishing (storefront.publish) ----
  // publish:    { publish: { id, draftHash, confirmRepublish? }, revision }
  // publishSet: { publishSet: [{ id, revision, draftHash, confirmRepublish? }, …] }
  //             (1 to 200; a top-level revision is 400 MALFORMED)
  // P6-OPEN: both take two top-level boolean modifiers, checkOpening and
  // confirmOpen (any other operation carrying them, or a non-boolean, is 400
  // MALFORMED). THE CONTRACT: a client that opens a store must send
  // checkOpening: true; without it neither the slate design nor the policy
  // pages are checked (the payment rule and a left-out design draft are
  // checked whatever the flags say). The editor always sends it.
  publish: {
    access: "storefront.publish",
    request: { publish: { id: "doc_home", draftHash: "h_draft", confirmRepublish: true }, revision: 3, checkOpening: true, confirmOpen: false },
    requestOptional: ["publish.confirmRepublish", "checkOpening", "confirmOpen"],
    outcomes: {
      // release and setId are null when every document was already live
      // (all skipped). skipped: ids. issues: the warnings that rode along.
      // P4-LIVEROW: release is null (setId is not) when the set held only
      // product and collection content: they publish as live rows, with no
      // release. A product's liveUrl goes to its own page
      // ('/api/preview?exit=1&to=%2Fproducts%2F<handle>').
      // P3-CHECKS (sent, so required): each published item carries
      //   liveUrl  '/api/preview?exit=1&to=<path>' (lib/documents/paths.js; no token)
      //   undo     {id, revision, logId} for the new publish_log row
      // and each issue (a warning that rode along) level, anchor, where, actions.
      ok: {
        status: 200,
        since: "p2",
        body: {
          ok: true,
          release: { id: "rel_1" },
          setId: "set_1",
          published: [{ id: "doc_home", versionId: "ver_2", hash: "h_draft", liveUrl: "/api/preview?exit=1&to=%2F", undo: UNDO_ARGS }],
          skipped: [],
          issues: [{ ...PUBLISH_ISSUE, severity: "warning", level: "warns", actions: [{ type: "removeItem", documentId: "doc_home", sectionId: "sec_rail", field: "products", index: 2 }] }],
        },
        optional: ["issues[].actions[].sectionId", "issues[].actions[].field", "issues[].actions[].index"],
      },
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_PUBLISH,
      reviewRequired: { status: 428, since: "p2", body: { error: "The editor didn't say which changes you reviewed, so nothing was published. Reload the page and try again.", code: "REVIEW_REQUIRED" } },
      nothingToPublish: { status: 400, since: "p2", body: { error: "Choose at least one page to publish.", code: "NOTHING_TO_PUBLISH" } },
      setTooLarge: { status: 400, since: "p2", body: { error: "You can publish up to 200 pages at once, so nothing was published. Publish the rest in a second go.", code: "SET_TOO_LARGE" } },
      storeUsesReleases: { status: 409, since: "p2", body: { error: "This store still publishes with Releases, so nothing was published here. Publish from Releases until the move to the new editor is done.", code: "STORE_USES_RELEASES" } },
      notPublishable: { status: 409, since: "p2", body: { error: "The journal index is made by the store itself and is published with the pages that use it.", code: "NOT_PUBLISHABLE", document: "doc_journal_index" } },
      publishNotAvailable: { status: 409, since: "p2", body: { error: "Product content is saved as a draft. Publishing it isn't available yet, so nothing was published.", code: "PUBLISH_NOT_AVAILABLE", document: "doc_X" } },
      // publish.js (Phase 5 line 3): the design names an uploaded theme that is archived or missing, or its colours fail the contrast check
      themeNotPublishable: { status: 409, since: "p2", body: { error: "This theme was archived. Choose another before publishing.", code: "THEME_NOT_PUBLISHABLE", document: "doc_design" } },
      // publish.js conflictError(): one 409 for the set. Its code is the first
      // conflict's (DOCUMENT_CHANGED, DRAFT_CHANGED, PUBLISHED_ELSEWHERE or
      // DOCUMENT_ARCHIVED); `current` at the top level only when exactly one
      // document refused. P3-CHECKS sends updatedBy and updatedByName on every
      // DOCUMENT_CHANGED, DRAFT_CHANGED and PUBLISHED_ELSEWHERE current, so
      // they are required (not on DOCUMENT_ARCHIVED, whose current is DOCUMENT).
      changed: {
        status: 409,
        since: "p2",
        optional: ["current"],
        body: {
          error: "Home page was changed since you opened it, so nothing was published. Review the current version, then publish again.",
          code: "DOCUMENT_CHANGED",
          conflicts: [{ id: "doc_home", code: "DOCUMENT_CHANGED", error: "Home page was changed since you opened it, so nothing was published. Review the current version, then publish again.", current: CURRENT }],
          current: CURRENT,
        },
      },
      draftChanged: {
        status: 409,
        since: "p2",
        optional: ["current"],
        body: {
          error: "Home page changed after you reviewed it, so nothing was published. Review the changes, then publish again.",
          code: "DRAFT_CHANGED",
          conflicts: [{ id: "doc_home", code: "DRAFT_CHANGED", error: "Home page changed after you reviewed it, so nothing was published. Review the changes, then publish again.", current: CURRENT }],
          current: CURRENT,
        },
      },
      publishedElsewhere: {
        status: 409,
        since: "p2",
        optional: ["current"],
        body: {
          error: "Someone else published home page at the same moment, so your publish didn't go live. Reload to see what is live now, then publish again.",
          code: "PUBLISHED_ELSEWHERE",
          conflicts: [{ id: "doc_home", code: "PUBLISHED_ELSEWHERE", error: "Someone else published home page at the same moment, so your publish didn't go live. Reload to see what is live now, then publish again.", current: CURRENT }],
          current: CURRENT,
        },
      },
      archived: {
        status: 409,
        since: "p2",
        optional: ["current"],
        body: {
          error: "This page was archived, so nothing was published. Reload to see your pages.",
          code: "DOCUMENT_ARCHIVED",
          conflicts: [{ id: "doc_7Q2M4K8P1R5T9V3X", code: "DOCUMENT_ARCHIVED", error: "This page was archived, so nothing was published. Reload to see your pages.", current: DOCUMENT }],
          current: DOCUMENT,
        },
      },
      // publish.js refusedForIssues(): validationBody plus the blocked
      // documents. P3-CHECKS: each issue carries level, anchor, where and at
      // least one action; offer (as on LINKS_TO_UNPUBLISHED) only when one of
      // the blocks is a link to a document that isn't live, beside other blocks.
      validationFailed: {
        status: 422,
        since: "p2",
        addedInPhase3: ["offer"],
        optional: ["offer", "issues[].actions[].sectionId", "issues[].actions[].field", "issues[].actions[].index"],
        body: {
          error: "There's 1 thing to fix in “Home page”, so nothing was published.",
          code: "VALIDATION_FAILED",
          issues: [PUBLISH_ISSUE],
          errors: ["Add a title."],
          warnings: [],
          documents: [{ id: "doc_home", label: "Home page" }],
          offer: OFFER,
        },
      },
      // publish.js slugClash(): `document` is the set's document that wants
      // the address; `other` the live page holding it. P3: other gains label.
      slugTaken: {
        status: 409,
        since: "p2",
        addedInPhase3: ["other.label"],
        body: {
          error: "Another live page already uses /about: About us. Change the address of “About (new)”, then publish again.",
          code: "SLUG_TAKEN",
          slug: "about",
          document: "doc_7Q2M4K8P1R5T9V3X",
          other: { id: "doc_K3M5P7R9T1V3X5Z7", title: "About us", label: "About us" },
        },
      },
      notFound: COMMON.outcomes.notFound,
      deleted: DOCUMENT_DELETED,
      failed: PUBLISH_FAILED,
      unknown: PUBLISH_UNKNOWN,
      busy: PUBLISH_BUSY,
      // P3-CHECKS: the draft equals the body that was taken offline and
      // confirmRepublish wasn't sent.
      republishConfirmNeeded: { status: 409, since: "p3", body: { error: "You took this page offline. Publish the same content again?", code: "REPUBLISH_CONFIRM_NEEDED", id: "doc_7Q2M4K8P1R5T9V3X" } },
      // P3-CHECKS: a closed store's first publish without the home page. The
      // offer is the set plus doc_home. offer is null when the store has no
      // home page document yet (firstPublishNoHome).
      firstPublishNeedsHome: { status: 409, since: "p3", body: { error: "Publish your home page with this, so the store opens with a home page.", code: "FIRST_PUBLISH_NEEDS_HOME", offer: OFFER } },
      firstPublishNoHome: {
        status: 409,
        since: "p3",
        body: { error: "Your store opens with its home page, and it doesn't have one yet, so nothing was published. Make your home page, then publish it with this.", code: "FIRST_PUBLISH_NEEDS_HOME", offer: null },
      },
      // ---- P6-OPEN (PUB-12): only when the set opens the store (no live
      // release yet, and not a set of only product and collection content).
      // Rules in this order. report is OPENING_REPORT.
      // a. ALWAYS: shoppers couldn't pay (checkout off, Shopify mode, billing
      //    degraded). The words lead with PAYMENT_LEAD, then the payment item's.
      storeCannotTakePayment: {
        status: 409,
        since: "p6",
        optional: REPORT_OPTIONAL,
        body: { error: "Your store can't open until shoppers can pay, so nothing was published. Checkout is turned off, so shoppers can't pay. Turn it on in Settings.", code: "STORE_CANNOT_TAKE_PAYMENT", report: OPENING_REPORT },
      },
      // b. ALWAYS: an unpublished doc_design draft is left out. c. with
      //    checkOpening and no doc_design row: the slate draft was just made
      //    (system:first-run) and is offered. offer is the report's: the set,
      //    the design and any founder-saved policy drafts.
      openingNeedsDesign: {
        status: 409,
        since: "p6",
        optional: REPORT_OPTIONAL,
        body: { error: "Publish your colours and logo with this, so your store opens with them. Nothing was published.", code: "OPENING_NEEDS_DESIGN", offer: OPENING_REPORT.offer, report: OPENING_REPORT },
      },
      // d. with checkOpening: a privacy or returns page is neither live nor in
      //    the set, whatever confirmOpen says. offer is non-null only when each
      //    such kind has a founder-saved draft (then the words say "Publish
      //    your … with this"); for a starter or a missing page the report's
      //    actions and links are the fix, and offer is null.
      openingNeedsPolicies: {
        status: 409,
        since: "p6",
        optional: REPORT_OPTIONAL,
        body: { error: "Your store needs a privacy page and a returns page before it opens, so nothing was published.", code: "OPENING_NEEDS_POLICIES", report: OPENING_REPORT, offer: null },
      },
      // e. with checkOpening: a warning item (maintenance, test order,
      //    catalog, contact) and no confirmOpen: true.
      openingConfirmNeeded: {
        status: 409,
        since: "p6",
        optional: REPORT_OPTIONAL,
        body: { error: "Look over what's left before your store opens, then open it. Nothing was published yet.", code: "OPENING_CONFIRM_NEEDED", report: OPENING_REPORT },
      },
      // On a live store: the set touches a policy page (by slug) and leaves no
      // live privacy page or no live returns page. A 200 with one store-level
      // warning per missing kind, code POLICY_PAGE_MISSING, documentId the page
      // of the set that touched it.
      okPolicyPageMissing: {
        status: 200,
        since: "p6",
        body: {
          ok: true,
          release: { id: "rel_2" },
          setId: "set_2",
          published: [{ id: "doc_7Q2M4K8P1R5T9V3X", versionId: "ver_3", hash: "h_draft2", liveUrl: "/api/preview?exit=1&to=%2Fshipping", undo: { id: "doc_7Q2M4K8P1R5T9V3X", revision: 3, logId: "log_2" } }],
          skipped: [],
          issues: [
            {
              documentId: "doc_7Q2M4K8P1R5T9V3X",
              sectionId: null,
              blockId: null,
              field: null,
              code: "POLICY_PAGE_MISSING",
              severity: "warning",
              message: "After this publish your store has no live returns page (your terms, returns and refunds), and checkout links to it. Publish one soon.",
              autoFix: null,
              level: "warns",
              anchor: "f-doc",
              where: "Page",
              actions: [{ type: "openField", documentId: "doc_7Q2M4K8P1R5T9V3X" }],
            },
          ],
        },
      },
      // P4-LIVEROW (the title gate's belt): a product in the set holds a new
      // name saved before the gate closed. The whole set is refused (today's
      // set rule), naming each such product; documents: [{id, label}].
      // P4-SEARCH: in the words of the condition that blocked (none blocks
      // today; the example is the readers condition's).
      titleNotPublishable: {
        status: 409,
        since: "p4",
        body: {
          error: "The new name for “Whey Gold” can't go live yet, because some screens of your store's admin still show Shopify's product names. Reset the name or leave this product out of this publish.",
          code: "TITLE_NOT_PUBLISHABLE",
          documents: [{ id: "doc_prod_0123456789abcdef", label: "Whey Gold" }],
        },
      },
      // P4-SEARCH (P4-LIVEROW review): a product in the set is no longer in
      // Shopify. The whole set is refused, naming each such product; nothing
      // is written. documents: [{id, label}].
      productNotInShopify: {
        status: 409,
        since: "p4",
        body: {
          error: "“Whey Gold” is no longer in Shopify, so its edits can't go live. Open it and choose Discard edits, or leave it out of this publish.",
          code: "PRODUCT_NOT_IN_SHOPIFY",
          documents: [{ id: "doc_prod_0123456789abcdef", label: "Whey Gold" }],
        },
      },
      // P3-CHECKS: every block left is a link to an existing, non-archived
      // document that isn't live (never published, or taken offline). The
      // offer is the set plus each target; send it as publishSet. With two or
      // more targets the words list them ("…links to A and B, which aren't
      // published yet."). issues are every issue of the set, as in a 422.
      linksToUnpublished: {
        status: 422,
        since: "p3",
        optional: ["issues[].actions[].sectionId", "issues[].actions[].field", "issues[].actions[].index"],
        body: {
          error: "This page links to Diwali sale, which isn't published yet.",
          code: "LINKS_TO_UNPUBLISHED",
          issues: [{ ...PUBLISH_ISSUE, code: "LINKS_TO_UNPUBLISHED", message: "This page links to Diwali sale, which isn't published yet.", actions: [{ type: "publishBoth", documentId: "doc_7Q2M4K8P1R5T9V3X" }, { type: "removeItem", documentId: "doc_home", sectionId: "sec_promo", field: "links", index: 0 }] }],
          offer: OFFER,
        },
      },
    },
  },
  // publishSet answers exactly what publish answers (one handler, publish.js).
  publishSet: {
    access: "storefront.publish",
    request: {
      publishSet: [
        { id: "doc_home", revision: 3, draftHash: "h_draft" },
        { id: "doc_7Q2M4K8P1R5T9V3X", revision: 2, draftHash: "h_draft2", confirmRepublish: true },
      ],
      checkOpening: true,
      confirmOpen: true,
    },
    requestOptional: ["publishSet[].confirmRepublish", "checkOpening", "confirmOpen"],
    sameOutcomesAs: "publish",
  },

  // Phase 10 line 1 (lib/documents/schedule.js): Publish later. "p10".
  schedulePublish: {
    access: "storefront.publish",
    request: { schedulePublish: { ids: [{ id: "doc_home", revision: 3, draftHash: "h_draft", confirmRepublish: false }], at: "2026-12-01T04:30:00.000Z" } },
    requestOptional: ["schedulePublish.ids[].confirmRepublish"],
    outcomes: {
      ok: { status: 200, since: "p10", body: { ok: true, message: "Scheduled. It goes live at the time you picked, unless you change it before then.", schedule: { setId: "sset_1", at: "2026-12-01T04:30:00.000Z", documents: ["doc_home"] } } },
      timeOutOfRange: { status: 400, since: "p10", body: { error: "Pick a time at least 5 minutes from now and no more than a year ahead. Nothing was scheduled.", code: "TIME_OUT_OF_RANGE" } },
      changed: { status: 409, since: "p10", body: { error: "This was changed since you opened it, so nothing was scheduled. Reload to see the latest.", code: "DOCUMENT_CHANGED", document: "doc_home" } },
      noChanges: { status: 409, since: "p10", body: { error: "“Home page” has no changes to publish, so nothing was scheduled.", code: "NO_CHANGES", document: "doc_home" } },
      // schedule is null when the clash was found by the one-pending index
      alreadyScheduled: { status: 409, since: "p10", optional: ["document"], body: { error: "This is already scheduled to publish. Cancel that schedule first, then schedule again.", code: "ALREADY_SCHEDULED", document: "doc_home", schedule: { setId: "sset_1", at: "2026-12-01T04:30:00.000Z" } } },
      storeNotOpen: { status: 409, since: "p10", body: { error: "Your store isn't open yet. Open it with Publish first; after that you can schedule changes.", code: "STORE_NOT_OPEN" } },
      notAvailable: { status: 409, since: "p10", body: { error: "Publishing later isn't available on this store yet. Publish now instead.", code: "SCHEDULE_NOT_AVAILABLE" } },
      // every refusal of publish (422 blockers and its 409s) in its words: publish's outcomes
      modeInvalid: MODE_INVALID,
      notFound: COMMON.outcomes.notFound,
    },
  },
  cancelSchedule: {
    access: "storefront.publish",
    request: { cancelSchedule: { setId: "sset_1" } },
    outcomes: {
      ok: { status: 200, since: "p10", body: { ok: true, message: "The schedule is cancelled. Nothing changed on your live store.", setId: "sset_1", documents: ["doc_home"] } },
      running: { status: 409, since: "p10", body: { error: "It's publishing now.", code: "SCHEDULE_RUNNING" } },
      notFound: { status: 404, since: "p10", body: { error: "That schedule no longer exists. Reload to see the latest.", code: "NOT_FOUND" } },
      modeInvalid: MODE_INVALID,
    },
  },

  // P3-UNDO (lib/documents/undo.js). Take a page offline as its own publish.
  // Refused for singletons.
  unpublish: {
    access: "storefront.publish",
    request: { unpublish: { id: "doc_7Q2M4K8P1R5T9V3X", dryRun: false }, revision: 2 },
    requestOptional: ["unpublish.dryRun"],
    outcomes: {
      ok: { status: 200, since: "p3", body: { ok: true, message: "It's offline now. To bring it back, open it and publish it again.", document: { ...DOCUMENT, live: false, publishedVersionId: null, publishedHash: null, undoneVersionId: "ver_2" } } },
      dryRun: { status: 200, since: "p3", body: { ...DRY_RUN, willTakeOffline: true, target: null } },
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_PUBLISH,
      cannotTakeOffline: { status: 409, since: "p3", body: { error: "This part of the store can't be taken offline.", code: "CANNOT_TAKE_OFFLINE" } },
      // P4-LIVEROW (orchestrator ruling): product and collection content stay
      // live; nothing is deleted and search is not told. issues is always []
      // (a 422 carries an issue list; this one has nothing to fix in a field).
      cannotTakeOfflineContent: {
        status: 422,
        since: "p4",
        body: { error: "Product content can't be taken offline. To go back to what Shopify sends, choose Use Shopify's on each field and publish.", code: "CANNOT_TAKE_OFFLINE_CONTENT", issues: [] },
      },
      changed: { status: 409, since: "p3", body: { error: "This page was changed since you opened it, so nothing changed on your live store. Reload to see the latest.", code: "DOCUMENT_CHANGED", current: CURRENT } },
      publishedElsewhere: { status: 409, since: "p3", body: { error: "This was changed after that publish. Reload to see the latest.", code: "PUBLISHED_ELSEWHERE", current: CURRENT } },
      notFound: COMMON.outcomes.notFound,
      unknown: PUBLISH_UNKNOWN,
      busy: PUBLISH_BUSY,
      failed: PUBLISH_FAILED,
      notBuilt: COMMON.outcomes.notBuilt,
    },
  },
  // P3-UNDO: Undo of one publish_log row (logId), the spec 8.6 Undo.
  undo: {
    access: "storefront.publish",
    request: { undo: { id: "doc_home", logId: "log_1", dryRun: false }, revision: 4 },
    requestOptional: ["undo.dryRun"],
    outcomes: {
      // savedVersion: only when the newer unpublished draft was kept as an
      // undo_saved version. liveUrl is null when nothing is live at that
      // address afterwards (taken offline).
      ok: {
        status: 200,
        since: "p3",
        optional: ["savedVersion"],
        body: { ok: true, message: "Home page is back to the version from 2 Nov, 10:00.", savedVersion: { id: "ver_saved", where: "Earlier versions" }, liveUrl: "/api/preview?exit=1&to=%2F", document: DOCUMENT },
      },
      // The floor: nothing earlier to go back to. Nothing was written.
      nothing: { status: 200, since: "p3", body: { ok: true, nothing: true, message: "There's nothing earlier to undo.", liveUrl: null, document: DOCUMENT } },
      dryRun: { status: 200, since: "p3", body: DRY_RUN },
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_PUBLISH,
      publishedElsewhere: { status: 409, since: "p3", body: { error: "This was changed after that publish. Reload to see the latest.", code: "PUBLISHED_ELSEWHERE", current: CURRENT } },
      changed: { status: 409, since: "p3", body: { error: "This page was changed since you opened it, so nothing changed on your live store. Reload to see the latest.", code: "DOCUMENT_CHANGED", current: CURRENT } },
      slugTaken: { status: 409, since: "p3", body: { error: "Another page already uses /about: About us", code: "SLUG_TAKEN", slug: "about", other: { id: "doc_K3M5P7R9T1V3X5Z7", title: "About us", label: "About us" } } },
      // P4-LIVEROW: product and collection content and the cart can be undone
      // now; this stays for a type declared publishable: false (none today).
      publishNotAvailable: { status: 409, since: "p3", body: { error: "Product content can't be undone here yet, so nothing changed.", code: "PUBLISH_NOT_AVAILABLE", document: "doc_X" } },
      // P4-SEARCH (the title gate's belt, for Undo): while the gate is closed,
      // an Undo that would put a product name back live is refused, naming
      // the product, in the words of the condition that blocked; a dry run
      // says so too. Nothing changed. undoSet answers the same.
      titleNotPublishable: UNDO_TITLE_NOT_PUBLISHABLE,
      notFound: COMMON.outcomes.notFound,
      unknown: PUBLISH_UNKNOWN,
      busy: PUBLISH_BUSY,
      failed: PUBLISH_FAILED,
      notBuilt: COMMON.outcomes.notBuilt,
    },
  },
  // P3-UNDO: Undo of a whole set, all or none. No top-level revision: each
  // member's current revision is read and guarded in the batch.
  undoSet: {
    access: "storefront.publish",
    request: { undoSet: { setId: "set_1", members: [{ id: "doc_home", logId: "log_1" }, { id: "doc_7Q2M4K8P1R5T9V3X", logId: "log_2" }], dryRun: false } },
    requestOptional: ["undoSet.dryRun"],
    outcomes: {
      modeInvalid: MODE_INVALID,
      titleNotPublishable: UNDO_TITLE_NOT_PUBLISHABLE,
      ok: { status: 200, since: "p3", body: { ok: true, message: "“About us” and “FAQ” are live again, as they were before that publish.", documents: [DOCUMENT] } },
      // for a set: target is null, linkers and changes cover every member
      dryRun: { status: 200, since: "p3", body: { ...DRY_RUN, target: null } },
      publishedElsewhere: { status: 409, since: "p3", body: { error: "Home page was changed after that publish. Reload to see the latest.", code: "PUBLISHED_ELSEWHERE", current: CURRENT } },
      changed: { status: 409, since: "p3", body: { error: "Home page was changed since you opened it, so nothing changed on your live store. Reload to see the latest.", code: "DOCUMENT_CHANGED", current: CURRENT } },
      notFound: COMMON.outcomes.notFound,
      unknown: PUBLISH_UNKNOWN,
      busy: PUBLISH_BUSY,
      failed: PUBLISH_FAILED,
      notBuilt: COMMON.outcomes.notBuilt,
    },
  },

  // ---- P4-LIVEROW: product and collection content ----
  // Finds the content document of a product or collection (a phase-3 row
  // too), makes it, or brings an archived one back while the product is in
  // Shopify. No revision. entityId is the Shopify gid.
  //   created / unarchived  what this call did
  //   inShopify             false when the product or collection is gone
  //   shopify               what Shopify sends now (null when gone); for a
  //                         collection only { title, handle }
  //   titleEditable, titleBlockedReason
  //                         the title gate (lib/catalog/title-gate.js);
  //                         titleBlockedReason is null when titleEditable
  //   shopifyAdminUrl       the entity's page in Shopify admin, or null
  //                         without a store domain
  openEntityContent: {
    access: "storefront.write",
    request: { openEntityContent: { type: "product_content", entityId: "gid://shopify/Product/101" } },
    outcomes: {
      ok: {
        status: 200,
        since: "p4",
        body: {
          ok: true,
          document: { ...DOCUMENT, id: "doc_prod_0123456789abcdef", type: "product_content", entityId: "gid://shopify/Product/101", label: "Whey Gold", body: { type: "product_content", settings: {}, sections: [] } },
          created: true,
          unarchived: false,
          inShopify: true,
          shopify: { title: "Whey Gold", handle: "whey-gold", description_html: "<p>Whey.</p>", vendor: "BeastLife", product_type: "Protein", gallery: [{ media: "https://cdn.shopify.com/s/files/1/whey.jpg", alt: "Whey Gold" }] },
          // P4-SEARCH: the gate is open on every store (OQ-1 (b));
          // titleBlockedReason is the blocking condition's words when a
          // future gate closes it
          titleEditable: true,
          titleBlockedReason: null,
          shopifyAdminUrl: "https://admin.shopify.com/store/beastlife/products/101",
        },
      },
      modeInvalid: MODE_INVALID,
      // a product or collection that isn't in the catalog and has no content yet
      notFound: { status: 404, since: "p4", body: { error: "This product isn't in your Shopify catalog, so there is no content to open. Reload the product list.", code: "NOT_FOUND" } },
      malformed: COMMON.outcomes.malformed,
    },
  },
  // The founder's answer to "Changed in Shopify", in the draft only:
  // 'keep' keeps their value and re-bases it on Shopify's current one;
  // 'shopify' follows Shopify again (the field is null). field is an overlay
  // field: title, description_html, gallery, display_vendor, display_type.
  resolveShopifyChange: {
    access: "storefront.write",
    request: { resolveShopifyChange: { id: "doc_prod_0123456789abcdef", field: "title", choice: "keep" }, revision: 3 },
    outcomes: {
      ok: SAVED,
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_SAVE,
      changed: CHANGED_SAVE,
      archived: ARCHIVED_SAVE,
      notProductContent: { status: 409, since: "p4", body: { error: "Only a product's content follows Shopify, so there is nothing to decide here.", code: "NOT_PRODUCT_CONTENT" } },
      productGone: { status: 409, since: "p4", body: { error: "This product is no longer in Shopify, so there is nothing to compare your version with. Your version is kept.", code: "PRODUCT_NOT_IN_SHOPIFY" } },
      notFound: COMMON.outcomes.notFound,
    },
  },
  // Removes the live row and the edits of a product that is no longer in
  // Shopify, in one guarded batch (a product that comes back between the
  // check and the batch keeps its edits). storefront.publish.
  discardOrphanEdits: {
    access: "storefront.publish",
    request: { discardOrphanEdits: { id: "doc_prod_0123456789abcdef" }, revision: 3 },
    outcomes: {
      ok: { status: 200, since: "p4", body: { ok: true, message: "The edits are gone. This product is no longer in Shopify, so nothing of it shows on your store.", document: { ...DOCUMENT, live: false, publishedVersionId: null, publishedHash: null } } },
      modeInvalid: MODE_INVALID,
      revisionRequired: REVISION_PUBLISH,
      inShopify: { status: 409, since: "p4", body: { error: "This product is in Shopify, so its edits stay. To go back to what Shopify sends, choose Use Shopify's on each field and publish.", code: "PRODUCT_IN_SHOPIFY" } },
      notProductContent: { status: 409, since: "p4", body: { error: "Only a product's content can be discarded this way.", code: "NOT_PRODUCT_CONTENT" } },
      changed: CHANGED_SAVE,
      archived: ARCHIVED_SAVE,
      notFound: COMMON.outcomes.notFound,
    },
  },

  // ---- new reads (storefront.read; P3-COMMIT checks the mode for these two) ----
  // P3-UNDO: the Recently published list, newest first, grouped by set.
  listRecentlyPublished: {
    access: "storefront.read",
    request: { listRecentlyPublished: { limit: 20 } }, // limit 1..50, default 20
    requestOptional: ["listRecentlyPublished.limit"],
    outcomes: {
      // action is publish_log.action (migration 0021), each with its words:
      //   publish    "Published"
      //   unpublish  "Took offline"
      //   undo       "Undid"
      //   scheduled  "Published on schedule"
      //   restore    "Restored"
      //   migrated   "Moved to the new editor"
      // byName is a plain name. setId is never null (publish_log.set_id is
      // NOT NULL). undo is null when canUndo is false. note: only on an undo
      // row that took a page offline ("Publish it again from the editor to
      // bring it back.").
      ok: {
        status: 200,
        since: "p3",
        optional: ["rows[].note"],
        body: {
          ok: true,
          rows: [
            {
              logId: "log_1",
              setId: "set_1",
              documentId: "doc_home",
              label: "Home page",
              action: "publish",
              actionWords: "Published",
              byName: "Asha",
              at: "2026-11-02T10:00:00.000Z",
              summary: [{ words: "Hero: title changed" }],
              canUndo: true,
              undo: UNDO_ARGS,
              note: "Publish it again from the editor to bring it back.",
            },
          ],
        },
      },
      modeInvalid: MODE_INVALID,
      notBuilt: COMMON.outcomes.notBuilt,
    },
  },
  // P3-CHANGES: what publishing this document would change, in words.
  // ---- P4-SEARCH ----
  // The editor's product list (lib/admin/product-content-list.js): every
  // product, paged by the name shoppers see (then id); the cursor is opaque.
  //   q        the published name, Shopify's name or the handle (contains)
  //   filter   "all" (default) | "changed_in_shopify" | "orphaned"
  //   limit    1..100, default 30
  // items[]: title is the PUBLISHED name (never a draft); shopifyTitle is
  // Shopify's when it differs, else null; documentId is null until the
  // product's content was opened; changedFields lists the overlay fields
  // whose draft base no longer matches Shopify. An orphaned item (its product
  // left Shopify) has handle, shopifyTitle and thumb null and inShopify false.
  // counts are the whole store's, whatever q, filter and cursor say.
  // The mode is checked like listChanges (500 STORE_MODE_INVALID on any other mode).
  listProductContent: {
    access: "storefront.read",
    request: { listProductContent: { q: "whey", filter: "all", cursor: null, limit: 30 } },
    requestOptional: ["listProductContent.q", "listProductContent.filter", "listProductContent.cursor", "listProductContent.limit"],
    outcomes: {
      ok: {
        status: 200,
        since: "p4",
        body: {
          ok: true,
          items: [
            {
              productId: "gid://shopify/Product/101",
              documentId: "doc_prod_0123456789abcdef",
              handle: "whey-gold",
              title: "Whey Gold Plus",
              shopifyTitle: "Whey Gold",
              thumb: "https://cdn.shopify.com/s/files/1/whey.jpg",
              edited: true,
              live: true,
              inShopify: true,
              changedInShopify: true,
              changedFields: ["title"],
            },
          ],
          nextCursor: "WyJXaGV5IEdvbGQgUGx1cyIsImdpZDovL3Nob3BpZnkvUHJvZHVjdC8xMDEiXQ",
          counts: { all: 412, edited: 24, changedInShopify: 1, orphaned: 0 },
        },
      },
      modeInvalid: MODE_INVALID,
      malformed: COMMON.outcomes.malformed,
    },
  },
  // P6-OPEN (PUB-12): "Before you open your store", asked before the first
  // publish (the editor's panel). ids: the set the editor would publish (0 to
  // 200 document ids), or true for none. A read: it never writes (rule c's
  // slate draft is made by the publish, not here). Checks the mode itself.
  openingChecks: {
    access: "storefront.read",
    request: { openingChecks: { ids: ["doc_home"] } },
    outcomes: {
      ok: { status: 200, since: "p6", optional: OPENING_REPORT_OPTIONAL, body: { ok: true, ...OPENING_REPORT } },
      // an open store: nothing to open
      open: { status: 200, since: "p6", body: { ok: true, opening: false, items: [], offer: null } },
      modeInvalid: MODE_INVALID,
      malformed: COMMON.outcomes.malformed,
    },
  },
  listChanges: {
    access: "storefront.read",
    request: { listChanges: { id: "doc_home" } },
    outcomes: {
      // Nothing to publish gives rows: []. kind: added | removed | edited |
      // moved | hidden | shown | settings (diff.js). sectionId: absent for a
      // document-level change. affects: doc_design rows only (token-usage.js).
      // neverPublished (P3-FIX4): doc_design only, true when the design was
      // never published. Its rows compare with the platform default, so
      // firstPublish stays false, and this tells the editor that the publish
      // is a first version with nothing to Undo to.
      ok: {
        status: 200,
        since: "p3",
        optional: ["rows[].sectionId", "rows[].affects", "neverPublished"],
        body: { ok: true, firstPublish: false, neverPublished: true, rows: [{ kind: "edited", sectionId: "sec_hero", words: "Hero: title changed", affects: [{ words: "Buttons on every page" }] }] },
      },
      // never published, or offline: what the first publish puts live
      firstPublish: { status: 200, since: "p3", body: { ok: true, firstPublish: true, sections: [{ words: "Hero" }] } },
      modeInvalid: MODE_INVALID,
      notFound: COMMON.outcomes.notFound,
      notBuilt: COMMON.outcomes.notBuilt,
    },
  },
};

// ---- phase 6 (P6-GEN-WRITE): the first-run writer ------------------------------------
// createFirstRunDocuments (lib/documents/service.js) is not an operation of
// PUT /api/admin/documents: P6-GEN's first-run route and triggers call it and
// answer with these. since "p6": added in phase 6. P6-OPEN adds its codes to
// the same "p6" set.
//   FIRST_RUN_ACTOR       a caller that is not the first-run system actor (a
//                         developer guard; plain words anyway)
//   FIRST_RUN_STORE_LIVE  the store has a live release: nothing generated
//   FIRST_RUN_RACE        a document changed between the read and the batch:
//                         nothing written (P6-GEN retries once)
//   modeInvalid           the in-batch mode guard fired: 500 STORE_MODE_INVALID
export const FIRST_RUN = {
  outcomes: {
    // written: whether anything was stored; created, refilled and unchanged
    // are document ids; skipped[].reason is 'founder' | 'published' | 'archived'
    ok: { status: 200, since: "p6", body: { ok: true, written: true, created: ["doc_home"], refilled: ["doc_design"], unchanged: [], skipped: [{ id: "doc_header", reason: "founder" }] } },
    notFirstRunActor: { status: 400, since: "p6", body: { error: "The starting store can only be made by Storeasy itself, so nothing was saved.", code: "FIRST_RUN_ACTOR" } },
    storeLive: { status: 409, since: "p6", body: { error: "Your store is already open, so the starting store wasn't made again. Your live store hasn't changed.", code: "FIRST_RUN_STORE_LIVE" } },
    race: { status: 409, since: "p6", body: { error: "Your store changed while the starting store was being made, so nothing was saved. Try again.", code: "FIRST_RUN_RACE" } },
    modeInvalid: MODE_INVALID,
    validationFailed: COMMON.outcomes.validationFailed,
  },
};
