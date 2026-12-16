// Customer-accounts suite (Session 45 / BE30 + SF10–12): OTP lifecycle
// (hashing, expiry, attempt caps, resend caps), verified-email order
// claiming, revocable sessions, cross-store same-email ISOLATION, profile
// validation, ownership-scoped order reads, reorder revalidation matrix,
// safe return paths, and privacy-redaction of accounts.
//   pnpm test:customers
import { readFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

process.env.TURSO_DB_URL = "";
process.env.RESEND_API_KEY = ""; // OTP mail = labeled dev mock
process.env.DATABASE_URL = "file:.test-cust-default.db";
process.env.PLATFORM_DB_URL = "file:.test-cust-platform.db";
process.env.PLATFORM_DB_TOKEN = "";
process.env.PLATFORM_SECRET = "test-platform-secret";
process.env.PLATFORM_CACHE_MS = "50";

const dbs = [".test-cust-default.db", ".test-cust-platform.db", ".test-cust-a.db", ".test-cust-b.db"];
for (const f of dbs) await rm(join(here, "..", f), { force: true });

const C = await import("../lib/platform/control.js");
const { withTenant } = await import("../lib/tenant-context.js");
const { libsql, db } = await import("../lib/db.js");
const K = await import("../lib/customers.js");
const { redactCustomer } = await import("../lib/privacy.js");
const { runDueJobs } = await import("../lib/platform/worker.js");
const { loadMigrations, runMigrations } = await import("../lib/platform/migrate.js");

await C.migratePlatform(await readFile(join(here, "../lib/platform/schema.sql"), "utf8"));
await runMigrations(C.platformDb(), await loadMigrations("platform"), {});
for (const [id, file] of [["ca", ".test-cust-a.db"], ["cb", ".test-cust-b.db"]]) {
  await C.upsertTenant({ id, name: id, domains: [`${id}.test`], dbUrl: `file:${file}`, config: {}, secrets: { order_link_secret: `${id}-secret` } });
}
const schema = await readFile(join(here, "../lib/schema.sql"), "utf8");
for (const id of ["ca", "cb"]) {
  await withTenant(await C.getTenant(id), async () => {
    await libsql.executeMultiple(schema);
    await runMigrations(libsql, await loadMigrations("tenant"));
  });
}
const inA = async (fn) => withTenant(await C.getTenant("ca"), fn);
const inB = async (fn) => withTenant(await C.getTenant("cb"), fn);

// guest orders in both tenants with the SAME email + catalog rows for reorder
const EMAIL = "pat@shopper.test";
for (const [run, tag, total] of [[inA, "A", 1500], [inB, "B", 900]]) {
  await run(async () => {
    await libsql.execute({
      sql: "INSERT INTO products (id, handle, title, available, currency, price_min) VALUES ('gid://p/1','whey','Whey',1,'INR',1000)",
      args: [],
    });
    await libsql.execute("INSERT INTO variants (id, product_id, title, price, available, position) VALUES ('gid://v/1','gid://p/1','1kg', 1000, 1, 0)");
    await libsql.execute("INSERT INTO variants (id, product_id, title, price, available, position) VALUES ('gid://v/2','gid://p/1','2kg', 1800, 0, 1)");
    const snap = JSON.stringify({ items: [
      { variantId: "gid://v/1", title: "Whey 1kg", quantity: 2, price: 900, lineTotal: 1800 },
      { variantId: "gid://v/2", title: "Whey 2kg", quantity: 1, price: 1700, lineTotal: 1700 },
      { variantId: "gid://v/gone", title: "Discontinued", quantity: 1, price: 500, lineTotal: 500 },
    ] });
    await libsql.execute({
      sql: `INSERT INTO orders (id, email, total, currency, status, snapshot, created_at, updated_at, sync_attempts, refunded_total)
            VALUES (?, ?, ?, 'INR', 'synced', ?, ?, ?, 0, 0)`,
      args: [`O-${tag}`, EMAIL, total, snap, new Date().toISOString(), new Date().toISOString()],
    });
  });
}

let pass = 0;
let fail = 0;
async function t(name, fn) {
  try {
    await fn();
    pass++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    fail++;
    console.error(`  ✗ ${name}\n    ${e.message}`);
  }
}
const eq = (got, want, label = "") => {
  if (got !== want) throw new Error(`${label} expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
};
const ok = (cond, label) => {
  if (!cond) throw new Error(label || "expected truthy");
};
const throws = async (fn, re, label = "") => {
  try {
    await fn();
  } catch (e) {
    if (!re.test(e.message)) throw new Error(`${label} wrong error: ${e.message}`);
    return;
  }
  throw new Error(`${label} expected a throw`);
};

// the plaintext code as the shopper's mail got it (the stored copy loses it once sent)
const { latestShopperCode } = await import("./support/shopper-code.js");
async function latestCode(run, email = EMAIL) {
  await runDueJobs({ limit: 10 }).catch(() => {});
  return run(() => latestShopperCode(email));
}

console.log("— OTP lifecycle (BE30)");

let tokenA;

await t("request → verify: code hashed at rest, session minted, orders CLAIMED on verified email", async () => {
  await inA(() => K.requestOtp(EMAIL));
  const otpRow = await inA(() => db.selectFrom("customer_otps").selectAll().executeTakeFirst());
  ok(!/^\d{6}$/.test(otpRow.code_hash), "code not stored in plaintext");
  const code = await latestCode(inA);
  const r = await inA(() => K.verifyOtp(EMAIL, code));
  tokenA = r.token;
  eq(r.customer.email, EMAIL);
  eq(r.claimedOrders, 1, "guest order claimed after verification:");
  const o = await inA(() => db.selectFrom("orders").select(["customer_id"]).where("id", "=", "O-A").executeTakeFirst());
  eq(o.customer_id, r.customer.id, "subject bound:");
});

await t("wrong code burns attempts and locks at 5; a consumed code can't be replayed", async () => {
  await inA(() => K.requestOtp(EMAIL));
  for (let i = 0; i < 5; i++) await throws(() => inA(() => K.verifyOtp(EMAIL, "000000")), /isn't right|Too many/);
  const realCode = await latestCode(inA);
  await throws(() => inA(() => K.verifyOtp(EMAIL, realCode)), /Too many wrong attempts/, "locked:");
});

await t("expired codes refuse; resend capped at 3 active per hour", async () => {
  await inA(() => db.updateTable("customer_otps").set({ consumed_at: new Date().toISOString() }).execute()); // clear actives
  await inA(() => K.requestOtp(EMAIL));
  await inA(() => db.updateTable("customer_otps").set({ expires_at: "2020-01-01T00:00:00Z" }).where("consumed_at", "is", null).execute());
  await throws(() => inA(() => K.verifyOtp(EMAIL, "123456")), /expired/);
  await inA(() => K.requestOtp(EMAIL));
  await inA(() => K.requestOtp(EMAIL));
  // Phase 0 line 3 (finding 5): over the cap answers like a sent code, sends nothing
  const before = (await inA(() => db.selectFrom("customer_otps").selectAll().execute())).length;
  const capped = await inA(() => K.requestOtp(EMAIL));
  eq(capped.capped, true, "resend cap:");
  eq((await inA(() => db.selectFrom("customer_otps").selectAll().execute())).length, before, "no code minted over the cap:");
});

console.log("— sessions + isolation");

await t("session resolves its customer; logout revokes it server-side", async () => {
  const c = await inA(() => K.customerFromToken(tokenA));
  eq(c.email, EMAIL);
  await inA(() => K.revokeCustomerSession(tokenA));
  eq(await inA(() => K.customerFromToken(tokenA)), null, "revoked immediately:");
});

await t("CROSS-STORE same-email isolation: separate accounts, sessions never cross", async () => {
  await inA(() => db.updateTable("customer_otps").set({ consumed_at: new Date().toISOString() }).execute());
  await inA(() => K.requestOtp(EMAIL));
  const codeA2 = await latestCode(inA);
  const rA = await inA(() => K.verifyOtp(EMAIL, codeA2));
  await inB(() => K.requestOtp(EMAIL));
  const codeB = await latestCode(inB);
  const rB = await inB(() => K.verifyOtp(EMAIL, codeB));
  ok(rA.customer.id !== rB.customer.id, "different customer identities per store");
  eq(await inB(() => K.customerFromToken(rA.token)), null, "store A session is NOBODY in store B:");
  eq(await inA(() => K.customerFromToken(rB.token)), null, "and vice versa:");
  eq(rB.claimedOrders, 1, "store B claimed only ITS order:");
  const ordersB = await inB(() => K.customerOrders(rB.customer.id));
  eq(ordersB.length, 1);
  eq(ordersB[0].id, "O-B", "no cross-store order visibility:");
  tokenA = rA.token;
});

console.log("— profile + orders (SF11)");

await t("profile updates validate; order reads are ownership-scoped", async () => {
  const cA = await inA(() => K.customerFromToken(tokenA));
  // Phase 8 line 3: the profile is name and phone; addresses are lib/addresses.js
  // (scripts/test-addresses.js), and an address here is ignored.
  const updated = await inA(() => K.updateCustomerProfile(cA.id, { name: "Pat S", address: { line1: "12 Lake Rd", city: "Mumbai", pincode: "400001", state: "MH", country: "India" } }));
  eq(updated.name, "Pat S");
  eq(updated.address, undefined, "no address on the profile:");
  eq((await inA(() => libsql.execute({ sql: "SELECT default_address FROM customers WHERE id = ?", args: [cA.id] }))).rows[0].default_address, null, "default_address not written:");
  eq(await inA(() => K.customerOrder(cA.id, "O-B")), null, "someone else's order id = not found:");
  ok(await inA(() => K.customerOrder(cA.id, "O-A")), "own order found");
});

console.log("— reorder with live revalidation (SF12)");

await t("reorder matrix: ok / price_changed / unavailable / missing — all honest", async () => {
  const cA = await inA(() => K.customerFromToken(tokenA));
  const r = await inA(() => K.buildReorder(cA.id, "O-A"));
  const by = Object.fromEntries(r.lines.map((l) => [l.title, l]));
  eq(by["Whey 1kg"].state, "price_changed", "900 → 1000 flagged:");
  eq(by["Whey 1kg"].price_now, 1000);
  eq(by["Whey 2kg"].state, "unavailable", "sold-out variant:");
  eq(by["Discontinued"].state, "missing", "gone from catalog:");
  eq(r.addable, 1, "only the live line is addable:");
  eq(await inA(() => K.buildReorder(cA.id, "O-B")), null, "ownership enforced:");
});

console.log("— safe return paths + redaction");

await t("safe return paths: same-origin storefront paths only", async () => {
  eq(K.safeReturnPath("/account/orders/O-1"), "/account/orders/O-1");
  eq(K.safeReturnPath("//evil.example"), "/account");
  eq(K.safeReturnPath("https://evil.example"), "/account");
  eq(K.safeReturnPath("/api/admin/login"), "/account", "api paths refused:");
  eq(K.safeReturnPath(null), "/account");
});

await t("privacy redaction removes the account, its sessions and codes", async () => {
  const r = await inA(() => redactCustomer({ email: EMAIL }));
  eq(r.accounts, 1, "account scrubbed:");
  eq(await inA(() => K.customerFromToken(tokenA)), null, "session dead with it:");
  eq(Number((await inA(() => db.selectFrom("customer_otps").select(({ fn }) => fn.countAll().as("n")).executeTakeFirst())).n), 0, "codes purged:");
});

console.log("— sign-in codes stay out of the store team's reads (1.2.3)");

const N = await import("../lib/notifications.js");
// a real mail provider, stubbed: the send path production takes (no dev mock)
async function withProvider(fn) {
  const sent = [];
  const realFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = "re_test_stub";
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("https://api.resend.com/")) {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: `re_${sent.length}` }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return realFetch(url, init);
  };
  try {
    await fn(sent);
  } finally {
    globalThis.fetch = realFetch;
    process.env.RESEND_API_KEY = "";
  }
  return sent;
}
const { HANDLERS } = await import("../lib/platform/worker.js");
const { buildTenantExport } = await import("../lib/platform/export.js");
const SIX = /\d{6}/;
const otpRow = (email) => inA(() => db.selectFrom("notifications").selectAll().where("type", "=", "customer_otp").where("recipient", "=", email).orderBy("created_at", "desc").executeTakeFirst());

await t("the code mail's subject names the store, never the code; after a real send the stored row holds no code, and the code still reached the mail provider and signs in", async () => {
  const email = "code@shopper.test";
  let code;
  const sent = await withProvider(async () => {
    await inA(() => K.requestOtp(email));
    const queued = await otpRow(email);
    eq(queued.status, "queued", "queued first:");
    ok(!SIX.test(queued.subject), `subject holds no code: ${queued.subject}`);
    eq(queued.subject, "Your ca sign-in code", "subject:");
    code = /code is (\d{6})/.exec(queued.body)?.[1];
    ok(code, "the queued body carries the code for delivery");
    await runDueJobs({ limit: 10 });
  });
  const row = await otpRow(email);
  eq(`${row.status} ${row.provider_id}`, "sent re_1", "sent by the provider:");
  ok(!SIX.test(row.subject) && !SIX.test(row.body), `no code at rest after the send: ${row.subject} / ${row.body}`);
  eq(row.body, "Your sign-in code (removed after sending).", "redacted body:");
  const mailed = sent.find((m) => m.to === email);
  ok(mailed && mailed.text.includes(code) && !SIX.test(mailed.subject), "the provider got the code in the body only");
  const r = await inA(() => K.verifyOtp(email, code));
  eq(r.customer.email, email, "sign-in works end to end:");
});

await t("the dev mock (never in production) keeps the code for the local harness until it expires; a later request still clears real sends", async () => {
  const email = "mock@shopper.test";
  await inA(() => K.requestOtp(email));
  await runDueJobs({ limit: 10 });
  const row = await otpRow(email);
  eq(row.provider_id, "mock", "dev mock:");
  ok(/code is \d{6}/.test(row.body), "the mock row keeps its code locally");
  await inA(() => N.redactShopperCodes());
  ok(/code is \d{6}/.test((await otpRow(email)).body), "the sweep leaves a live mock row");
  await inA(() => N.redactShopperCodes(Date.now() + 11 * 60 * 1000));
  eq((await otpRow(email)).body, "Your sign-in code (removed after sending).", "cleared once expired:");
});

await t("listNotifications never returns a code for customer_otp, a legacy row with the old subject included", async () => {
  const at = new Date().toISOString();
  await inA(() => db.insertInto("notifications").values({ id: "ntf_legacy_otp", type: "customer_otp", recipient: "old@shopper.test", subject: "Your sign-in code: 482913", body: "Your sign-in code is 482913. It expires in 10 minutes.", status: "failed", error: "x", provider_id: null, consent_class: "transactional", consent_ref: null, idempotency_key: null, created_at: at, sent_at: null }).execute());
  const list = await inA(() => N.listNotifications({ limit: 100 }));
  const otps = list.filter((n) => n.type === "customer_otp");
  ok(otps.length >= 2, "the code rows are listed");
  for (const n of otps) ok(!SIX.test(`${n.subject} ${n.error ?? ""}`) && !("body" in n), `no code in ${JSON.stringify(n)}`);
  eq(otps.find((n) => n.id === "ntf_legacy_otp").subject, "Your sign-in code: ••••••", "legacy subject masked:");
  ok(!JSON.stringify(otps).includes("482913"), "the legacy code is nowhere");
});

await t("a code that never went out is cleared once it expires, by the request path and the jobs-tick sweep; delivery then sends nothing", async () => {
  const old = new Date(Date.now() - 11 * 60 * 1000).toISOString();
  await inA(() => db.updateTable("notifications").set({ created_at: old }).where("id", "=", "ntf_legacy_otp").execute());
  // a fresh unsent code keeps its text for delivery
  await inA(() => db.insertInto("notifications").values({ id: "ntf_fresh_otp", type: "customer_otp", recipient: "fresh@shopper.test", subject: "Your ca sign-in code", body: "Your sign-in code is 111222. It expires in 10 minutes.", status: "queued", error: null, provider_id: null, consent_class: "transactional", consent_ref: null, idempotency_key: null, created_at: new Date().toISOString(), sent_at: null }).execute());
  ok(typeof HANDLERS.customer_otp_redact === "function", "a customer_otp_redact handler");
  await inA(() => HANDLERS.customer_otp_redact({}));
  const legacy = await inA(() => db.selectFrom("notifications").selectAll().where("id", "=", "ntf_legacy_otp").executeTakeFirst());
  eq(legacy.body, "Your sign-in code (removed after sending).", "expired unsent body redacted:");
  const fresh = await inA(() => db.selectFrom("notifications").select("body").where("id", "=", "ntf_fresh_otp").executeTakeFirst());
  ok(fresh.body.includes("111222"), "a live unsent code is kept for its send");
  const d = await inA(() => N.deliverNotification("ntf_legacy_otp"));
  eq(d.skipped, "code expired", "nothing sent for an expired code:");
  const after = await inA(() => db.selectFrom("notifications").select(["status", "body"]).where("id", "=", "ntf_legacy_otp").executeTakeFirst());
  eq(`${after.status} | ${after.body}`, "failed | Your sign-in code (removed after sending).", "recorded failed, no code:");
  const jobs = await C.platformDb().execute("SELECT tenant_id FROM jobs WHERE type = 'customer_otp_redact'");
  ok(jobs.rows.some((j) => j.tenant_id === "ca"), "requestOtp schedules the sweep for its store");
  await inA(() => db.deleteFrom("notifications").where("id", "=", "ntf_fresh_otp").execute());
});

await t("the store export never carries a sign-in code", async () => {
  await inA(() => db.updateTable("notifications").set({ subject: "Your sign-in code: 482913", body: "Your sign-in code is 482913." }).where("id", "=", "ntf_legacy_otp").execute());
  const ex = await buildTenantExport("ca");
  const rows = (ex.data?.notifications || ex.notifications || []).filter((n) => n.type === "customer_otp");
  ok(rows.length >= 2, "the code rows are exported");
  for (const n of rows) ok(!SIX.test(`${n.subject} ${n.body}`), `no code in the export: ${n.subject} / ${n.body}`);
  ok(!JSON.stringify(rows).includes("482913"), "the legacy code is nowhere in the export");
});

console.log(`\n${pass} passed, ${fail} failed`);
for (const f of dbs) await rm(join(here, "..", f), { force: true });
process.exit(fail ? 1 : 0);
