// Release 1.0.3 regression suite: verifies production security hardening,
// baseline migration compatibility, schema-lag fallbacks, CSP/SW fixes,
// search facet sanitization, AI provider guards, and tenant export completeness.
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const H = await import("./support/route-harness.js");
H.blankOutsideServices();
process.env.DATABASE_URL = "file:.test-hf-default.db";
process.env.PLATFORM_CACHE_MS = "50";
process.env.PLATFORM_SITE_HOSTS = "";

const F = await import("./support/tenant-fixture.js");
await F.removeFixtureFiles("hf");
await rm(join(ROOT, ".test-hf-default.db"), { force: true });
await F.makePlatform({ name: "hf" });

let pass = 0;
let fail = 0;
async function t(name, fn) {
  try {
    await fn();
    pass++;
    console.log(`✓ ${name}`);
  } catch (e) {
    fail++;
    console.error(`✗ ${name}\n   ${e?.stack || e}`);
  }
}

await t("previewToken fails closed in production when store secrets are absent", async () => {
  const { previewToken, readPreviewToken } = await import("../lib/releases.js");
  const { withTenant } = await import("../lib/tenant-context.js");
  const prevEnv = { NODE_ENV: process.env.NODE_ENV, VERCEL_ENV: process.env.VERCEL_ENV, ORDER_LINK_SECRET: process.env.ORDER_LINK_SECRET, RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET };
  const fx = await F.makeTenant({ name: "hf-nosec", id: "hfnosec", mode: "documents", products: [], secrets: { order_link_secret: "", razorpay_key_secret: "" } });
  try {
    delete process.env.ORDER_LINK_SECRET;
    delete process.env.RAZORPAY_KEY_SECRET;
    process.env.NODE_ENV = "production";
    await assert.rejects(() => fx.run(() => previewToken()), (e) => e?.code === "PREVIEW_UNCONFIGURED");
    assert.equal(await fx.run(() => readPreviewToken("p.9999999999.0123456789abcdef0123")), null);
    await withTenant({ ...fx.tenant, secrets: { order_link_secret: "test-preview-order-secret" } }, async () => {
      const tok = await previewToken();
      const read = await readPreviewToken(tok);
      assert.equal(typeof read?.exp, "number");
    });
  } finally {
    await fx.cleanup();
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

await t("pixelsAllowed blocks third-party tags on tokenized order, confirmation, review & messaging routes", async () => {
  const { pixelsAllowed } = await import("../lib/track/no-pixels.js");
  assert.equal(pixelsAllowed("/orders/ORD-123"), false);
  assert.equal(pixelsAllowed("/checkout/confirmation/ORD-123"), false);
  assert.equal(pixelsAllowed("/reviews/invite"), false);
  assert.equal(pixelsAllowed("/m/stop"), false);
  assert.equal(pixelsAllowed("/products/whey-protein"), true);
  assert.equal(pixelsAllowed("/"), true);
});

await t("checkLedger accepts both historical 0001_baseline hashes and rejects a tampered hash", async () => {
  const { createClient } = await import("@libsql/client");
  const { loadMigrations, checkLedger } = await import("../lib/platform/migrate.js");
  const migrations = await loadMigrations("tenant");
  const dbPath = join(ROOT, ".test-hf-mig.db");
  await rm(dbPath, { force: true });
  const c = createClient({ url: `file:${dbPath}` });
  try {
    await c.executeMultiple("CREATE TABLE schema_migrations (id TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL);");
    const legacyBaselineHash = "0bdbd964fcb3143742c1da25055fad1779cc04cfa0431149484a056b01fd5396";
    const ts = new Date().toISOString();
    await c.execute({ sql: "INSERT INTO schema_migrations (id, checksum, applied_at) VALUES (?, ?, ?)", args: ["0001_baseline", legacyBaselineHash, ts] });
    for (const m of migrations.slice(1)) {
      await c.execute({ sql: "INSERT INTO schema_migrations (id, checksum, applied_at) VALUES (?, ?, ?)", args: [m.id, m.checksum, ts] });
    }
    const compat = await checkLedger(c, migrations);
    assert.deepEqual(compat.edited, []);
    assert.equal(compat.current, true);

    await c.execute({ sql: "UPDATE schema_migrations SET checksum = ? WHERE id = '0001_baseline'", args: [createHash("sha256").update("tampered").digest("hex")] });
    const tampered = await checkLedger(c, migrations);
    assert.deepEqual(tampered.edited, ["0001_baseline"]);
    assert.equal(tampered.current, false);
  } finally {
    c.close();
    await rm(dbPath, { force: true });
  }
});

await t("sameOrigin enforces Host match, rejects opaque/cross-site Fetch Metadata on writes, allows GET navigation", async () => {
  const { sameOrigin, requestOrigin } = await import("../lib/origin-check.js");
  const mk = (method, headers = {}) => new Request("http://127.0.0.1:3000/api/cart", { method, headers });
  assert.equal(sameOrigin(mk("POST", { host: "shop.storeasy.in", origin: "https://evil.test" })), false);
  assert.equal(sameOrigin(mk("POST", { host: "shop.storeasy.in", origin: "null" })), false);
  assert.equal(sameOrigin(mk("POST", { "x-forwarded-host": "shop.storeasy.in", "sec-fetch-site": "cross-site" })), false);
  assert.equal(sameOrigin(mk("POST", { "x-forwarded-host": "shop.storeasy.in", "sec-fetch-site": "same-site" })), false);
  assert.equal(sameOrigin(mk("GET", { "x-forwarded-host": "shop.storeasy.in", "sec-fetch-site": "cross-site" })), true);
  assert.equal(sameOrigin(mk("POST", { "x-forwarded-host": "shop.storeasy.in", "x-forwarded-proto": "https", origin: "https://shop.storeasy.in" })), true);
  assert.equal(sameOrigin(mk("POST", { host: "shop.storeasy.in", "x-forwarded-host": "evil.test", origin: "https://shop.storeasy.in" })), true);
  assert.equal(sameOrigin(mk("POST", { host: "shop.storeasy.in", "x-forwarded-host": "evil.test", origin: "https://evil.test" })), false);
  assert.equal(requestOrigin(mk("GET", { "x-forwarded-host": "shop.storeasy.in", "x-forwarded-proto": "https" })), "https://shop.storeasy.in");
});

await t("listAddresses, customerConsents, and cartState degrade gracefully on pre-0037/pre-0042 databases", async () => {
  const { listAddresses } = await import("../lib/addresses.js");
  const { customerConsents, cartState } = await import("../lib/messaging/consent.js");
  const fx = await F.makeTenant({ name: "hf-old", id: "hfold", stage: "0034", products: [] });
  try {
    const addrs = await fx.run(() => listAddresses("cust_1"));
    assert.deepEqual(addrs, []);
    const consents = await fx.run(() => customerConsents("cust_1"));
    assert.deepEqual(consents, { updates: null, marketing: null });
    const cs = await fx.run(() => cartState("cart_1"));
    assert.deepEqual(cs, { updates: false, marketing: false, phone: null });
  } finally {
    await fx.cleanup();
  }
});

await t("buildSearchDoc and facetSearchDb sanitize backticks, backslashes, and control characters identically", async () => {
  const { buildSearchDoc } = await import("../lib/catalog/search-doc.js");
  const { facetSearchDb, parseFacetParams } = await import("../lib/catalog/facets.js");
  const fx = await F.makeTenant({
    name: "hf-facets",
    id: "hffacets",
    mode: "documents",
    products: [
      {
        id: "gid://shopify/Product/7001",
        handle: "clean-whey",
        title: "Clean Whey",
        productType: "Pro`tein\\",
        vendor: "Br\\nd`\t",
        availableForSale: true,
        variants: {
          nodes: [{ id: "gid://shopify/ProductVariant/70011", title: "1`kg\\", price: { amount: "999", currencyCode: "INR" }, availableForSale: true, selectedOptions: [{ name: "Size`", value: "1\\kg`\t" }] }],
        },
      },
    ],
  });
  try {
    const doc = buildSearchDoc({
      handle: "clean-whey",
      title: "Clean Whey",
      description: "",
      display_type: "Pro`tein\\",
      display_vendor: "Br\\nd`\t",
      featured_image: "",
      price_min: 999,
      currency: "INR",
      available: true,
      logic_tags: [],
      options: ["size`:1\\kg`\t"],
      options_available: ["size`:1\\kg`\t"],
      created_at: "2026-01-01T00:00:00Z",
    });
    assert.equal(doc.product_type, "Protein");
    assert.equal(doc.vendor, "Brnd");
    assert.deepEqual(doc.options, ["size:1kg"]);

    const all = await fx.run(() => facetSearchDb(parseFacetParams({})));
    assert.deepEqual(all.counts.type, [{ value: "Protein", count: 1 }]);
    assert.deepEqual(all.counts.vendor, [{ value: "Brnd", count: 1 }]);
    assert.deepEqual(all.counts.options.map((o) => o.key), ["size:1kg"]);

    const filtered = await fx.run(() => facetSearchDb(parseFacetParams({ type: "Protein", o: "size:1kg" })));
    assert.equal(filtered.found, 1);
  } finally {
    await fx.cleanup();
  }
});

await t("AI provider sends stripped responseSchema for Gemini and throws AI_REFUSED for OpenAI refusals", async () => {
  const { complete, __setFetch, AiError } = await import("../lib/ai/provider.js");
  const prev = { AI_PROVIDER: process.env.AI_PROVIDER, AI_MODEL: process.env.AI_MODEL, GEMINI_API_KEY: process.env.GEMINI_API_KEY, OPENAI_API_KEY: process.env.OPENAI_API_KEY };
  const sent = [];
  try {
    process.env.AI_PROVIDER = "gemini";
    process.env.AI_MODEL = "gemini-2.5-pro";
    process.env.GEMINI_API_KEY = "test-gemini-key";
    __setFetch(async (url, init) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }), { status: 200 });
    });
    const r = await complete({
      system: "Sys",
      user: "Usr",
      maxTokens: 100,
      schema: { type: "object", additionalProperties: false, properties: { ok: { type: ["boolean", "null"] } } },
    });
    assert.equal(r.text, '{"ok":true}');
    const gBody = sent[0].body;
    assert.equal(gBody.generationConfig.responseMimeType, "application/json");
    assert.equal(gBody.generationConfig.responseSchema.type, "OBJECT");
    assert.equal("additionalProperties" in gBody.generationConfig.responseSchema, false);
    assert.deepEqual(gBody.generationConfig.responseSchema.properties.ok, { type: "BOOLEAN", nullable: true });

    process.env.AI_PROVIDER = "openai";
    process.env.AI_MODEL = "gpt-5";
    process.env.OPENAI_API_KEY = "test-openai-key";
    __setFetch(async () => new Response(JSON.stringify({ choices: [{ message: { refusal: "Policy violation" } }] }), { status: 200 }));
    await assert.rejects(() => complete({ system: "Sys", user: "Usr", maxTokens: 100 }), (e) => e instanceof AiError && e.code === "AI_REFUSED");
  } finally {
    __setFetch(null);
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

await t("cronAuthorized rejects ?secret= query parameter in production while accepting Bearer header", async () => {
  const { cronAuthorized } = await import("../lib/cron-auth.js");
  const prev = { CRON_SECRET: process.env.CRON_SECRET, NODE_ENV: process.env.NODE_ENV };
  try {
    process.env.CRON_SECRET = "cron-top-secret";
    process.env.NODE_ENV = "production";
    const withQuery = Object.assign(new Request("https://storeasy.in/api/jobs/tick?secret=cron-top-secret"), {
      nextUrl: new URL("https://storeasy.in/api/jobs/tick?secret=cron-top-secret"),
    });
    assert.equal(cronAuthorized(withQuery), false);
    const withHeader = new Request("https://storeasy.in/api/jobs/tick", { headers: { authorization: "Bearer cron-top-secret" } });
    assert.equal(cronAuthorized(withHeader), true);

    process.env.NODE_ENV = "development";
    assert.equal(cronAuthorized(withQuery), true);
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

await t("public/sw.js safely handles opaque responses and guarded precache", async () => {
  const sw = await readFile(join(ROOT, "public/sw.js"), "utf8");
  assert.match(sw, /VERSION\s*=\s*["']v4["']/);
  assert.match(sw, /res\.type\s*===\s*["']opaque["']/);
  assert.match(sw, /PRECACHE\.map/);
  assert.match(sw, /Response\.error\(\)/);
});

await t("buildTenantExport includes complete tenant tables and strips secret columns", async () => {
  const { buildTenantExport } = await import("../lib/platform/export.js");
  const { libsql } = await import("../lib/db.js");
  const fx = await F.makeTenant({ name: "hf-exp", id: "hfexp", mode: "documents", products: [] });
  try {
    const now = new Date().toISOString();
    await fx.run(async () => {
      await libsql.execute({
        sql: "INSERT INTO plugin_installs (id, plugin_id, kind, name, version, status, granted_scopes, settings, secrets_enc, installed_by, installed_at, updated_at) VALUES ('pin_1', 'demo', 'first_party', 'Demo', '1.0.0', 'enabled', '[]', '{}', 'TOP_SECRET_ENC', 'u_1', ?, ?)",
        args: [now, now],
      });
      await libsql.execute({
        sql: "INSERT INTO plugin_tokens (id, install_id, name, secret_hash, scopes, created_by, created_at, expires_at) VALUES ('tok_1', 'pin_1', 'Tok', 'SECRET_HASH_123', '[\"storefront.read\"]', 'u_1', ?, ?)",
        args: [now, now],
      });
    });
    const exp = await buildTenantExport(fx.id);
    for (const table of ["order_items", "bundles", "quizzes", "return_requests", "experiments", "ai_insights", "automations", "theme_packages", "plugin_placements", "plugin_installs", "plugin_tokens"]) {
      assert.equal(typeof exp.manifest.tables[table], "number", `missing exported table ${table}`);
    }
    const raw = JSON.stringify(exp);
    assert.equal(raw.includes("TOP_SECRET_ENC"), false);
    assert.equal(raw.includes("SECRET_HASH_123"), false);
  } finally {
    await fx.cleanup();
  }
});

await F.removeFixtureFiles("hf");
await rm(join(ROOT, ".test-hf-default.db"), { force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
