// Phase 10 line 2 suite: the History tab per item. The reads (listHistory
// with its `before` pages and publish-log events, compareVersion) and Restore
// as draft run through the real console API (lib/admin/documents-api.js: real
// requireAdmin, real sessions, real tenant databases with every migration);
// the tab's parts (components/admin/history) are rendered per role.
//
//   pnpm test:document-history
// request-cache must load before any app module that imports react.
import "./support/request-cache.js";
import { readFile, rm } from "node:fs/promises";
import { createRequire, registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, relative, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..");
const require = createRequire(import.meta.url);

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
process.env.DATABASE_URL = "file:.test-dh-default.db";
process.env.PLATFORM_DB_URL = "file:.test-dh-platform.db";
process.env.PLATFORM_DB_TOKEN = "";
process.env.PLATFORM_SECRET = "test-platform-secret";
process.env.PLATFORM_CACHE_MS = "50";
process.env.PLATFORM_SITE_HOSTS = "";

const STORES = ["one", "two"];
const FILES = [".test-dh-default.db", ".test-dh-platform.db", ...STORES.map((s) => `.test-dh-${s}.db`)];
for (const f of FILES) await rm(join(ROOT, f), { force: true });

const started = Date.now();
const { createClient } = await import("@libsql/client");
const C = await import("../lib/platform/control.js");
const S = await import("../lib/platform/sessions.js");
const I = await import("../lib/platform/identity.js");
const { withTenant } = await import("../lib/tenant-context.js");
const { loadMigrations, runMigrations } = await import("../lib/platform/migrate.js");
const Docs = await import("../lib/documents/service.js");
const V = await import("../lib/documents/versions.js");
const Sch = await import("../lib/documents/schedule.js");
const Gate = await import("../lib/catalog/title-gate.js");
const { handleDocumentsPut, parseDocumentsOperation, DOCUMENT_READS } = await import("../lib/admin/documents-api.js");
const { SHAPES } = await import("../lib/admin/documents-api-shapes.js");
const R = await import("../lib/registry/index.js");
const H = await import("../components/admin/history/historyModel.js");
const { mapResponse } = await import("../components/admin/editor/documentsApi.js");
const { STORE_CALL_READS, createStoreCall } = await import("../components/admin/editor/editorModel.js");

let pass = 0;
let fail = 0;
async function t(name, fn) {
  try {
    await fn();
    pass++;
    console.log(`✓ ${name}`);
  } catch (e) {
    fail++;
    console.error(`✗ ${name}\n   ${e?.stack?.split("\n").slice(0, 4).join("\n   ") || e}`);
  } finally {
    V.setCheckpointInterval(null);
    Gate.setTitleGateForTest(null);
  }
}
const canon = (v) => R.stableStringify(v === undefined ? null : JSON.parse(JSON.stringify(v)));
const eq = (got, want, label = "") => {
  if (canon(got) !== canon(want)) throw new Error(`${label} expected ${canon(want).slice(0, 700)}, got ${canon(got).slice(0, 700)}`);
};
const ok = (cond, label = "") => {
  if (!cond) throw new Error(`${label} expected truthy`);
};

// --- stores and people ------------------------------------------------------------------
await C.migratePlatform(await readFile(join(ROOT, "lib/platform/schema.sql"), "utf8"));
await runMigrations(C.platformDb(), await loadMigrations("platform"), {});
const schema = await readFile(join(ROOT, "lib/schema.sql"), "utf8");
const MIGRATIONS = await loadMigrations("tenant");
const raw = {};
const TEN = {};
const U = {
  owner: await I.createUser({ email: "owner@dh.test", name: "Asha Rao", password: "owner-pass-hist" }),
  admin: await I.createUser({ email: "admin@dh.test", name: "Meera", password: "admin-pass-hist" }),
  staff: await I.createUser({ email: "staff@dh.test", name: "Ravi", password: "staff-pass-hist" }),
  support: await I.createUser({ email: "support@dh.test", name: "Kiran", password: "support-pass-hist" }),
};
for (const s of STORES) {
  const url = `file:.test-dh-${s}.db`;
  const client = createClient({ url });
  await client.executeMultiple(schema);
  await runMigrations(client, MIGRATIONS);
  await client.execute("UPDATE cms_state SET mode = 'documents' WHERE id = 1");
  raw[s] = client;
  await C.upsertTenant({ id: `dh${s}`, name: `DH ${s}`, domains: [`dh${s}.test`], dbUrl: url, config: { site: { name: `DH ${s} Store` }, site_url: `https://dh${s}.test` }, secrets: {} });
  TEN[s] = await C.getTenant(`dh${s}`);
}
for (const role of ["owner", "admin", "staff", "support"]) await I.addMembership(U[role].id, "dhone", role);
await I.addMembership(U.owner.id, "dhtwo", "owner");
const AS = {};
for (const role of Object.keys(U)) AS[role] = (await S.createSession({ userId: U[role].id, kind: "merchant", ttlMs: 600_000 })).token;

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
const history = async (id, { as = AS.owner, store = "one", before } = {}) => {
  const r = await api({ listHistory: before ? { id, before } : id }, { as, store });
  eq(r.status, 200, `listHistory: ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body;
};
const compare = (id, versionId, { base, as = AS.owner, store = "one" } = {}) => api({ compareVersion: { id, versionId, ...(base ? { base } : {}) } }, { as, store });
const versionBodies = async (id, store = "one") => (await sql("SELECT id, kind, body FROM document_versions WHERE document_id = ? ORDER BY created_at DESC, rowid DESC", [id], store)).map((v) => ({ id: v.id, kind: v.kind, body: JSON.parse(v.body) }));
const sectionsOf = (b) => (b.sections || []).map((s) => s.id);

// both stores open, with a home page (a closed store asks the opening questions)
for (const s of STORES) {
  const home = await create("home", { body: body("home", { sections: [textSec("sec_h1", "Welcome", "Hello.")] }) }, s);
  await publishNow(home.id, s);
}
let n = 0;
const page = (slug, sections) => body("page", { meta: { slug, title: `Page ${slug}` }, sections });

// --- the operation and its permissions -----------------------------------------------------
console.log("— the reads and their permissions");
await t("parse: listHistory takes an id or { id, before: { at, id } }; compareVersion { id, versionId, base? }; anything else is 400", () => {
  eq(parseDocumentsOperation({ listHistory: "doc_home" }).op.id, "doc_home", "bare id:");
  eq(parseDocumentsOperation({ listHistory: { id: "doc_home", before: { at: "2026-11-01T00:00:00.000Z", id: "ver_1" } } }).op.before, { at: "2026-11-01T00:00:00.000Z", id: "ver_1" }, "before:");
  for (const bad of [{ listHistory: { id: "doc_home", before: "ver_1" } }, { listHistory: { id: "doc_home", before: { at: "x" } } }, { compareVersion: { id: "doc_home" } }, { compareVersion: { id: "doc_home", versionId: "ver_1", base: "shopify" } }, { compareVersion: { id: "doc_home", versionId: "ver_1" }, revision: 2 }]) {
    eq(parseDocumentsOperation(bad).code, "MALFORMED", JSON.stringify(bad));
  }
  eq(parseDocumentsOperation({ compareVersion: { id: "doc_home", versionId: "ver_1" } }).op.base, "draft", "draft by default:");
  ok(DOCUMENT_READS.includes("compareVersion") && STORE_CALL_READS.includes("compareVersion"), "a document read, and the read-only editor sends it");
  eq(SHAPES.compareVersion.access, "storefront.read", "shape access:");
});

const pageA = await create("page", { body: page("hist-a", [textSec("sec_a1", "First", "One.")]) });
await publishNow(pageA.id);
const firstLive = (await current(pageA.id)).publishedVersionId;

await t("every role reads History and compares (support too); signed out 401; staff restores; support's restore is 403 and changes nothing", async () => {
  for (const role of ["owner", "admin", "staff", "support"]) {
    const h = await history(pageA.id, { as: AS[role] });
    ok(h.versions.some((v) => v.id === firstLive && v.live), `${role}: the live version is marked`);
    const c = await compare(pageA.id, firstLive, { as: AS[role] });
    eq(c.status, 200, `${role} compare:`);
  }
  eq((await api({ listHistory: pageA.id }, { as: null })).status, 401, "signed out history:");
  eq((await api({ compareVersion: { id: pageA.id, versionId: firstLive } }, { as: null })).status, 401, "signed out compare:");
  const d = await current(pageA.id);
  const before = await sql("SELECT revision, draft_hash FROM documents WHERE id = ?", [pageA.id]);
  const r = await api({ restoreVersion: { id: pageA.id, versionId: firstLive }, revision: d.revision }, { as: AS.support });
  eq(r.status, 403, `support restore: ${JSON.stringify(r.body)}`);
  eq(await sql("SELECT revision, draft_hash FROM documents WHERE id = ?", [pageA.id]), before, "nothing changed:");
});

await t("a version id of another document, or of another store, is 404 for compare and restore (the store comes from the host)", async () => {
  const homeOne = await current("doc_home");
  const homeTwo = await current("doc_home", "two");
  // another document's version, on this store
  const cross = await compare("doc_home", firstLive);
  eq([cross.status, cross.body.code, cross.body.error], [404, "NOT_FOUND", SHAPES.compareVersion.outcomes.pruned.body.error], "another document's version:");
  const rx = await api({ restoreVersion: { id: "doc_home", versionId: firstLive }, revision: homeOne.revision });
  eq([rx.status, rx.body.code], [404, "NOT_FOUND"], "restore another document's version:");
  // store two's doc_home version, asked on store one (same document id)
  const other = homeTwo.publishedVersionId;
  ok(other && other !== homeOne.publishedVersionId, "two stores, two versions");
  const xs = await compare("doc_home", other);
  eq([xs.status, xs.body.code], [404, "NOT_FOUND"], "another store's version:");
  const xr = await api({ restoreVersion: { id: "doc_home", versionId: other }, revision: homeOne.revision });
  eq([xr.status, xr.body.code], [404, "NOT_FOUND"], "restore another store's version:");
  eq((await current("doc_home")).revision, homeOne.revision, "store one's home unchanged:");
  // and a document that isn't on this store
  const p2 = await create("page", { body: page("only-two", [textSec("sec_o1", "Two", "Only two.")]) }, "two");
  eq((await api({ listHistory: p2.id })).status, 404, "another store's document history:");
});

// --- the list -------------------------------------------------------------------------
console.log("— the list: pages, events, names");
await t("paging: 50 a page newest first, Show older with before, no row twice or missing; an event between old rows lands on its page only", async () => {
  const d = await create("page", { body: page("hist-paging", [textSec("sec_p1", "Paging", "Words.")]) });
  // 60 brought-over versions, a minute apart in 2020 (older than everything made here)
  const base = Date.parse("2020-01-01T00:00:00.000Z");
  for (let i = 0; i < 60; i++) {
    const row = await V.versionRow({ documentId: d.id, kind: "migrated", body: page("hist-paging", [textSec("sec_p1", `Old ${i}`, "Words.")]), schemaVersion: 1, createdBy: "system:migrate", createdAt: new Date(base + i * 60_000).toISOString() });
    await raw.one.execute(V.versionStatement(row));
  }
  // a taken-offline row between old versions 9 and 10 (fixture: the log as an old store had it)
  await raw.one.execute({ sql: "INSERT INTO publish_log (id, set_id, document_id, action, actor, created_at) VALUES (?, ?, ?, 'unpublish', ?, ?)", args: ["log_hist_old", "set_hist_old", d.id, `merchant:${U.owner.id}`, new Date(base + 9 * 60_000 + 30_000).toISOString()] });
  const all = (await sql("SELECT id FROM document_versions WHERE document_id = ? ORDER BY created_at DESC, rowid DESC", [d.id])).map((v) => v.id);
  ok(all.length > 60, `${all.length} versions`);
  const p1 = await history(d.id);
  eq([p1.versions.length, p1.more], [50, true], "page 1:");
  eq(p1.versions.map((v) => v.id), all.slice(0, 50), "page 1 rows, newest first:");
  ok(!p1.events.some((e) => e.id === "log_hist_old"), "the old event is not on page 1");
  const p2 = await history(d.id, { before: H.cursorOf(p1.versions) });
  eq(p2.versions.map((v) => v.id), all.slice(50), "page 2 rows:");
  eq(p2.more, false, "no page 3:");
  eq(p2.events.map((e) => [e.id, e.kind, e.by]), [["log_hist_old", "offline", "Asha Rao"]], "the event on page 2, with a plain name:");
  const merged = H.mergePages(p1, p2);
  eq(new Set(merged.versions.map((v) => v.id)).size, all.length, "every row once:");
  // a pruned cursor row: the page after it still starts after every row of its time
  const p2b = await history(d.id, { before: { at: H.cursorOf(p1.versions).at, id: "ver_gone" } });
  eq(p2b.versions[0]?.id, all[50], "a cursor whose row is gone:");
  // support pages too
  eq((await history(d.id, { as: AS.support, before: H.cursorOf(p1.versions) })).versions.length, all.length - 50, "support's page 2:");
});

await t("events are interleaved and never restorable: Taken offline, Publish undone, Published on schedule, each with who in plain words", async () => {
  n++;
  const slug = `hist-events-${n}`;
  const d = await create("page", { body: page(slug, [textSec("sec_e1", "One", "One.")]) });
  await publishNow(d.id);
  // taken offline, then published again, then that publish undone
  let cur = await current(d.id);
  eq((await api({ unpublish: { id: d.id }, revision: cur.revision })).status, 200, "taken offline:");
  await save(d.id, page(slug, [textSec("sec_e1", "Two", "Two.")]));
  await publishNow(d.id);
  const logId = (await sql("SELECT id FROM publish_log WHERE document_id = ? AND action = 'publish' ORDER BY created_at DESC, rowid DESC LIMIT 1", [d.id]))[0].id;
  cur = await current(d.id);
  const u = await api({ undo: { id: d.id, logId }, revision: cur.revision });
  eq(u.status, 200, `undo: ${JSON.stringify(u.body).slice(0, 300)}`);
  // and a scheduled publish, through the real schedule run
  await save(d.id, page(slug, [textSec("sec_e1", "Three", "Three.")]));
  cur = await current(d.id);
  const sc = await api({ schedulePublish: { ids: [{ id: d.id, revision: cur.revision, draftHash: cur.draftHash }], at: new Date(Date.now() + 3600_000).toISOString() } });
  eq(sc.status, 200, `schedule: ${JSON.stringify(sc.body).slice(0, 300)}`);
  const setId = sc.body.schedule.setId;
  const past = new Date(Date.now() - 1000).toISOString();
  await sql("UPDATE document_schedules SET run_at = ? WHERE set_id = ?", [past, setId]);
  eq((await inT(() => Sch.runSchedule(setId))).status, "published", "the scheduled run:");

  const h = await history(d.id, { as: AS.support });
  eq(h.events.map((e) => e.kind).sort(), ["offline", "scheduled", "undone"], "three events:");
  for (const e of h.events) {
    eq(Object.keys(e).sort(), ["by", "createdAt", "id", "kind"], "an event's keys (no log note):");
    eq(e.by, "Asha Rao", `${e.kind} by:`);
  }
  const rows = H.historyRows(h, { timeZone: "UTC" });
  const events = rows.filter((r) => r.type === "event");
  eq(events.map((r) => r.title).sort(), ["Publish undone", "Published on schedule", "Taken offline"], "founder words:");
  ok(events.every((r) => r.restorable === false), "events are not restorable");
  for (let i = 1; i < rows.length; i++) ok(rows[i - 1].createdAt >= rows[i].createdAt, `newest first at ${i}`);
  const firstEvent = rows.findIndex((r) => r.type === "event");
  ok(firstEvent > 0 && rows.slice(firstEvent).some((r) => r.type === "version"), "events sit between versions");
  ok(rows.some((r) => r.type === "version" && r.live && r.title === "Published"), "the live version reads Published, Live now");
  eq(H.KIND_WORDS, V.KIND_WORDS, "one set of kind words for the tab and the server:");
  eq(Object.values(H.KIND_WORDS), ["Published", "Saved automatically", "Kept draft", "Brought over from the old editor"], "kind words:");
});

await t("retention: 25 autosaves at interval 0 leave 20 checkpoints and keep every published version; the footer says so", async () => {
  V.setCheckpointInterval(0);
  n++;
  const slug = `hist-keep-${n}`;
  const d = await create("page", { body: page(slug, [textSec("sec_k1", "Keep", "v0")]) });
  await publishNow(d.id);
  await save(d.id, page(slug, [textSec("sec_k1", "Keep", "v-pub2")]));
  await publishNow(d.id);
  const published = (await sql("SELECT id FROM document_versions WHERE document_id = ? AND kind = 'published'", [d.id])).map((v) => v.id);
  eq(published.length, 2, "two published:");
  for (let i = 1; i <= 25; i++) await save(d.id, page(slug, [textSec("sec_k1", "Keep", `v${i}`)]));
  eq((await sql("SELECT count(*) AS c FROM document_versions WHERE document_id = ? AND kind = 'checkpoint'", [d.id]))[0].c, 20, "20 checkpoints:");
  for (const id of published) eq((await sql("SELECT count(*) AS c FROM document_versions WHERE id = ?", [id]))[0].c, 1, `published ${id} kept:`);
  const h = await history(d.id);
  eq(h.versions.filter((v) => v.kind === "published").length, 2, "both published in History:");
  eq(H.HISTORY_WORDS.footer, "Automatic saves keep the latest 20; published versions are kept for good.", "footer words:");
});

// --- compare -------------------------------------------------------------------------
console.log("— compare");
await t("compareVersion in founder words: a section added, removed, moved, hidden, a field changed; 'Same as your draft.'; Compare with live", async () => {
  V.setCheckpointInterval(0);
  n++;
  const slug = `hist-cmp-${n}`;
  const A = textSec("sec_c1", "Alpha", "a");
  const B = textSec("sec_c2", "Beta", "b");
  const Cc = textSec("sec_c3", "Gamma", "c");
  const d = await create("page", { body: page(slug, [A, B]) });
  await publishNow(d.id);
  const live = (await current(d.id)).publishedVersionId;
  // the draft: B moved above A, Gamma added, Alpha's title changed
  await save(d.id, page(slug, [B, { ...A, settings: { ...A.settings, title: "Alpha 2" } }, Cc]));
  const toLive = await compare(d.id, live);
  eq(toLive.status, 200, "compare:");
  const words = toLive.body.rows.map((r) => r.words);
  ok(toLive.body.base === "draft" && toLive.body.same === false, "draft base, something differs");
  const kinds = toLive.body.rows.map((r) => r.kind);
  ok(kinds.includes("removed") && words.some((w) => / removed$/.test(w)), `restoring removes Gamma: ${words}`);
  ok(kinds.includes("moved") && words.some((w) => /moved/.test(w)), `a move: ${words}`);
  ok(words.some((w) => /: title changed$/.test(w)), `a field changed: ${words}`);
  for (const w of words) ok(!/(ver_|sec_|doc_|[0-9a-f]{16})/.test(w), `no ids in words: ${w}`);
  const view = H.compareViewOf(mapResponse(toLive.status, toLive.body), "draft");
  eq([view.status, view.title], ["rows", "Restoring this would change your draft like this:"], "the view:");
  // a hidden section, the other way: the version has it hidden
  await save(d.id, page(slug, [B, { ...A, enabled: false }]));
  const hiddenVer = (await versionBodies(d.id)).find((v) => v.body.sections?.some((s) => s.id === "sec_c1" && s.enabled === false))?.id;
  await save(d.id, page(slug, [B, A]));
  const hid = await compare(d.id, hiddenVer);
  ok(hid.body.rows.some((r) => r.kind === "hidden"), `hidden: ${JSON.stringify(hid.body.rows)}`);
  // an added section: the version has Gamma, the draft not
  const gammaVer = (await versionBodies(d.id)).find((v) => sectionsOf(v.body).includes("sec_c3"))?.id;
  ok(gammaVer, "a version with Gamma");
  const add = await compare(d.id, gammaVer);
  ok(add.body.rows.some((r) => r.kind === "added"), `added: ${JSON.stringify(add.body.rows)}`);
  // the same body: "Same as your draft."
  await save(d.id, page(slug, [A, B]));
  const same = await compare(d.id, live);
  eq([same.body.same, same.body.rows], [true, []], "the same:");
  eq(H.compareViewOf(mapResponse(same.status, same.body), "draft").words, "Same as your draft.", "same words:");
  // Compare with live: the live body is the base
  const withLive = await compare(d.id, gammaVer, { base: "live" });
  eq(withLive.body.base, "live", "live base:");
  ok(withLive.body.rows.some((r) => r.kind === "added"), "against live too");
  eq(H.compareViewOf(mapResponse(withLive.status, withLive.body), "live").title, H.HISTORY_WORDS.compareLiveTitle, "live title:");
  // a page never published has no live base
  const fresh = await create("page", { body: page(`hist-fresh-${n}`, [A]) });
  const fv = (await versionBodies(fresh.id))[0]?.id;
  if (fv) {
    const nl = await compare(fresh.id, fv, { base: "live" });
    eq([nl.status, nl.body.noLive], [200, true], "nothing live:");
  }
});

await t("compareVersion of the design gives diffBodies rows without affects; of product content, overlay words (your own, back to Shopify's)", async () => {
  V.setCheckpointInterval(0);
  const brand = { accent: "#84cc16", background: "#ffffff", foreground: "#0a0a0b", radius: "md", type_scale: "regular", button_shape: "pill", section_spacing: "regular" };
  let design = await current("doc_design").catch(() => null);
  if (!design) design = await create("design", { body: { ...R.emptyBody("design"), settings: { ...R.emptyBody("design").settings, brand } } });
  else await save("doc_design", { ...design.body, settings: { ...design.body.settings, brand } });
  await save("doc_design", { ...R.emptyBody("design"), settings: { ...R.emptyBody("design").settings, brand: { ...brand, accent: "#e11d48" } } });
  const older = (await versionBodies("doc_design")).find((v) => v.body.settings?.brand?.accent === "#84cc16")?.id;
  ok(older, "a design version with the old accent");
  const c = await compare("doc_design", older);
  eq(c.status, 200, `design compare: ${JSON.stringify(c.body).slice(0, 200)}`);
  eq(c.body.rows, [{ kind: "settings", words: "Colours: accent changed" }], "design rows, no affects:");

  const pc = await create("product_content", { entityId: "gid://shopify/Product/42" });
  const v = (value) => ({ value });
  await save(pc.id, { ...pc.body, settings: { ...pc.body.settings, display_vendor: v("House brand") } });
  await save(pc.id, { ...pc.body, settings: { ...pc.body.settings, display_vendor: null } });
  const own = (await versionBodies(pc.id)).find((x) => x.body.settings?.display_vendor?.value === "House brand")?.id;
  ok(own, "a version with the own vendor");
  const ownWords = (await compare(pc.id, own)).body.rows.map((r) => r.words);
  ok(ownWords.some((w) => /: your own instead of Shopify's$/.test(w)), `own: ${ownWords}`);
  // the draft holds the own vendor now; an older version follows Shopify
  await save(pc.id, { ...pc.body, settings: { ...pc.body.settings, display_vendor: v("House brand") } });
  const shop = (await versionBodies(pc.id)).find((x) => x.body.settings?.display_vendor == null)?.id;
  const backWords = (await compare(pc.id, shop)).body.rows.map((r) => r.words);
  ok(backWords.some((w) => /: back to Shopify's$/.test(w)), `back: ${backWords}`);
});

// --- restore -------------------------------------------------------------------------
console.log("— restore as draft");
await t("staff restore: the draft becomes the version, the replaced draft is kept, live is untouched (published_hash, release_state), and the audit row names versionId and kind", async () => {
  V.setCheckpointInterval(0);
  n++;
  const slug = `hist-restore-${n}`;
  const d = await create("page", { body: page(slug, [textSec("sec_r1", "Live", "Live words.")]) });
  await publishNow(d.id);
  const liveVer = (await current(d.id)).publishedVersionId;
  await save(d.id, page(slug, [textSec("sec_r1", "Draft", "Draft words.")]));
  const before = await current(d.id);
  const release = await sql("SELECT * FROM release_state");
  const rowBefore = (await sql("SELECT published_hash, published_version_id FROM documents WHERE id = ?", [d.id]))[0];
  const r = await api({ restoreVersion: { id: d.id, versionId: liveVer }, revision: before.revision }, { as: AS.staff });
  eq(r.status, 200, `staff restore: ${JSON.stringify(r.body).slice(0, 300)}`);
  const after = await current(d.id);
  eq(after.body.sections[0].settings.title, "Live", "the draft is the version:");
  eq(after.revision, before.revision + 1, "a new revision:");
  eq((await sql("SELECT published_hash, published_version_id FROM documents WHERE id = ?", [d.id]))[0], rowBefore, "published_hash and the live version unchanged:");
  eq(await sql("SELECT * FROM release_state"), release, "release_state unchanged:");
  const kept = (await history(d.id)).versions.find((x) => x.note === "Before restoring an earlier version");
  ok(kept && kept.kind === "checkpoint", "the replaced draft is kept in History");
  const keptBody = (await versionBodies(d.id)).find((x) => x.id === kept.id).body;
  eq(keptBody.sections[0].settings.title, "Draft", "it holds the replaced draft:");
  const audit = await psql("SELECT actor, action, resource, diff FROM audit_log WHERE resource = ? ORDER BY rowid DESC LIMIT 1", [`document:${d.id}`]);
  eq(audit[0]?.action, "storefront.write", "audited:");
  const diff = JSON.parse(audit[0].diff);
  eq([diff.op, diff.versionId, diff.kind, diff.revision], ["restoreVersion", liveVer, "published", after.revision], "the audit diff:");
  // the chip: the draft is the live body again, under a new hash (Changes not published only when they differ)
  eq(H.restoreOutcomeOf(mapResponse(r.status, r.body)).kind, "ok", "the tab's outcome:");
});

await t("restore refusals in the tab's words: a pruned version, a 409 conflict (Changed somewhere else + Reload), and the title gate's own words", async () => {
  V.setCheckpointInterval(0);
  n++;
  const slug = `hist-refuse-${n}`;
  const d = await create("page", { body: page(slug, [textSec("sec_f1", "One", "One.")]) });
  await publishNow(d.id);
  const cur = await current(d.id);
  const gone = await api({ restoreVersion: { id: d.id, versionId: "ver_pruned00000000" }, revision: cur.revision });
  eq([gone.status, gone.body.code], [404, "NOT_FOUND"], "pruned:");
  eq(H.restoreOutcomeOf(mapResponse(gone.status, gone.body)), { kind: "pruned", words: "That earlier version no longer exists. Reload to see the versions you can restore." }, "pruned words:");
  eq(H.compareViewOf(mapResponse((await compare(d.id, "ver_pruned00000000")).status, (await compare(d.id, "ver_pruned00000000")).body)).status, "pruned", "compare of a pruned version:");
  const stale = await api({ restoreVersion: { id: d.id, versionId: cur.publishedVersionId }, revision: cur.revision - 1 });
  eq([stale.status, stale.body.code], [409, "DOCUMENT_CHANGED"], "stale:");
  const o = H.restoreOutcomeOf(mapResponse(stale.status, stale.body));
  eq([o.kind, o.title], ["conflict", "Changed somewhere else"], "conflict:");

  // the title gate: a version with a name the draft doesn't hold, while names are locked
  const pc = await create("product_content", { entityId: "gid://shopify/Product/77" });
  await save(pc.id, { ...pc.body, settings: { ...pc.body.settings, display_vendor: { value: "Own brand" } } });
  await save(pc.id, { ...pc.body, settings: { ...pc.body.settings, display_vendor: null } });
  const named = (await versionBodies(pc.id)).find((x) => x.body.settings?.display_vendor?.value === "Own brand").id;
  Gate.setTitleGateForTest(true);
  const p = await current(pc.id);
  const g = await api({ restoreVersion: { id: pc.id, versionId: named }, revision: p.revision }, { as: AS.staff });
  eq([g.status, g.body.code, g.body.error], [409, "TITLE_NOT_EDITABLE", Gate.TITLE_GATE_MESSAGE], "the gate:");
  eq(H.restoreOutcomeOf(mapResponse(g.status, g.body)), { kind: "refused", words: Gate.TITLE_GATE_MESSAGE }, "its own words:");
  eq((await current(pc.id)).revision, p.revision, "nothing restored:");
});

// --- the tab, rendered ----------------------------------------------------------------------
console.log("— the tab, rendered");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const swc = require("next/dist/build/swc/index.js");
await swc.loadBindings();
const compile = async (file) => (await swc.transform(await readFile(file, "utf8"), { filename: file, jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "automatic" } }, target: "es2022" }, module: { type: "commonjs" } })).code;
const toFile = (from, id) => {
  const p = id.startsWith("@/") ? join(ROOT, id.slice(2)) : resolve(dirname(from), id);
  return p.endsWith(".js") ? p : `${p}.js`;
};
const isJsx = (file) => /^components\//.test(relative(ROOT, file)) && !/(Model|documentsApi)\.js$/.test(file);
const seen = new Map();
async function loadJsx(file) {
  if (seen.has(file)) return seen.get(file);
  const mod = { exports: {} };
  seen.set(file, mod.exports);
  const code = await compile(file);
  const deps = new Map();
  for (const [, id] of code.matchAll(/require\("([^"]+)"\)/g)) {
    if (deps.has(id) || id === "react" || id === "react/jsx-runtime") continue;
    if (id.startsWith("@/") || id.startsWith(".")) {
      const target = toFile(file, id);
      deps.set(id, isJsx(target) ? await loadJsx(target) : await import(pathToFileURL(target).href));
    } else deps.set(id, require(id));
  }
  const rq = (id) => (id === "react" ? React : id === "react/jsx-runtime" ? require("react/jsx-runtime") : deps.has(id) ? deps.get(id) : require(id));
  new Function("require", "module", "exports", code)(rq, mod, mod.exports);
  seen.set(file, mod.exports);
  return mod.exports;
}
const Panel = await loadJsx(join(ROOT, "components/admin/history/HistoryPanel.js"));
const html = (props) => renderToStaticMarkup(React.createElement(Panel.HistoryPanelView, props)).replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const LIST = { status: "ready", versions: SHAPES.listHistory.outcomes.ok.body.versions, events: SHAPES.listHistory.outcomes.ok.body.events, more: true };
const ROWS = H.historyRows(LIST, { timeZone: "UTC" });
const COMPARE = H.compareViewOf({ ok: true, data: SHAPES.compareVersion.outcomes.ok.body }, "draft");

await t("rendered: support sees the list, Live now, Compare with live and the compare rows, with no Restore in the DOM; staff and owner get Restore", () => {
  const props = (canRestore) => ({ list: LIST, rows: ROWS, selectedKey: ROWS.find((r) => r.type === "version").key, compare: COMPARE, canRestore });
  const sup = html(props(false));
  for (const w of ["Published", "Live now", "Taken offline", "Asha", "Compare with live", "Restoring this would change your draft like this:", "Hero added", "Show older", H.HISTORY_WORDS.footer]) ok(sup.includes(w), `support sees ${w}`);
  ok(!/Restore/.test(sup), "support: no Restore at all");
  const staff = html(props(true));
  ok(staff.includes("data-history-restore") && staff.includes(">Restore as draft<"), "staff: Restore as draft");
  ok(html({ ...props(true), confirming: true }).includes(H.HISTORY_WORDS.confirm), "the confirm in the plan's words");
  eq(H.HISTORY_WORDS.confirm, "Your draft becomes this version. Your current draft is kept in History. Shoppers see no change until you publish.", "confirm words:");
  // an event row selected: no compare, no Restore
  const ev = html({ ...props(true), selectedKey: ROWS.find((r) => r.type === "event").key });
  ok(ev.includes(H.HISTORY_WORDS.notRestorable) && !ev.includes("data-history-restore"), "an event can't be restored");
  // every control support may use is a marked read
  for (const m of sup.match(/<button[^>]*>/g) || []) ok(m.includes("data-read-control"), `marked: ${m}`);
});

await t("rendered states: empty, loading (skeleton), error (Banner + Try again, a marked read), pruned, conflict (Changed somewhere else + Reload), 'Same as your draft.'", () => {
  const empty = html({ list: { status: "ready", versions: [], events: [], more: false }, rows: [] });
  ok(empty.includes(H.HISTORY_WORDS.empty) && empty.includes('data-history-state="empty"'), "empty");
  eq(H.HISTORY_WORDS.empty, "No saved versions yet. Versions appear when you publish, and every few minutes while you edit.", "empty words:");
  const loading = html({ list: { status: "loading" }, rows: [] });
  ok(loading.includes('data-history-state="loading"') && loading.includes('aria-busy="true"') && /data-slot="skeleton"|animate-pulse/.test(loading), "loading skeleton");
  const err = html({ list: { status: "error", message: null }, rows: [] });
  ok(err.includes(H.HISTORY_WORDS.loadFailed) && /<button[^>]*data-read-control=""[^>]*data-history-retry=""|<button[^>]*data-history-retry=""[^>]*data-read-control=""/.test(err) && err.includes(">Try again<"), "error Banner with a marked Try again");
  const pruned = html({ list: LIST, rows: ROWS, outcome: H.restoreOutcomeOf({ error: true, code: "NOT_FOUND" }) });
  ok(pruned.includes(H.HISTORY_WORDS.pruned) && pruned.includes("data-history-reload"), "pruned + Reload");
  const conflict = html({ list: LIST, rows: ROWS, outcome: H.restoreOutcomeOf({ conflict: true, code: "DOCUMENT_CHANGED" }) });
  ok(conflict.includes("Changed somewhere else") && conflict.includes(">Reload<"), "conflict + Reload");
  const same = html({ list: LIST, rows: ROWS, selectedKey: ROWS[0].key, compare: H.compareViewOf({ ok: true, data: { ok: true, base: "draft", same: true, rows: [] } }) });
  ok(same.includes("Same as your draft."), "same");
  ok(html({ list: LIST, rows: ROWS, selectedKey: ROWS[0].key, compare: { status: "loading" } }).includes("animate-pulse") || html({ list: LIST, rows: ROWS, selectedKey: ROWS[0].key, compare: { status: "loading" } }).includes("skeleton"), "compare loading skeleton");
});

await t("compare goes through the editor's store: edits waiting for their autosave are saved first, so 'Same as your draft.' is about the draft on screen", async () => {
  const order = [];
  let flushOk = true;
  const store = { readOnly: false, getState: () => ({ id: "doc_home" }), beforeNavigate: async () => (order.push("flush"), flushOk ? { ok: true } : { ok: false, code: "NOT_SAVED", message: "Not saved yet." }) };
  const api = { call: async (op, args) => (order.push(`${op}:${args.id}`), { ok: true, data: { ok: true, base: "draft", same: true, rows: [] } }) };
  const call = createStoreCall({ api, getStore: () => store });
  eq((await call("compareVersion", { id: "doc_home", versionId: "ver_1", base: "draft" })).ok, true, "answered:");
  eq(order, ["flush", "compareVersion:doc_home"], "flushed, then compared:");
  order.length = 0;
  await call("compareVersion", { id: "doc_other", versionId: "ver_1" });
  eq(order, ["compareVersion:doc_other"], "another document: no flush:");
  order.length = 0;
  flushOk = false;
  const r = await call("compareVersion", { id: "doc_home", versionId: "ver_1" });
  eq([r.error, order], [true, ["flush"]], "a save that failed: no compare of a stale draft:");
});

await t("the Studio's History follows the open document, and doc_design when the Design tab is the rail's base", () => {
  eq(H.historyTarget({ base: "sections", openId: "doc_home" }), "doc_home", "the open page:");
  eq(H.historyTarget({ base: "design", openId: "doc_home" }), "doc_design", "the Design tab:");
  eq(H.historyTarget({ base: "sections", openId: null }), null, "nothing open:");
  eq(H.relativeWhen(new Date(Date.now() - 5 * 60_000).toISOString()), "5 minutes ago", "relative:");
});

for (const c of Object.values(raw)) c.close();
for (const f of FILES) await rm(join(ROOT, f), { force: true });
console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - started) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
