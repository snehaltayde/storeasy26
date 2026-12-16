// The newest shopper sign-in code mailed to an address, for suites (1.2.3). A
// helper, not a suite: nothing runs on import, and lib/ is loaded lazily so a
// suite's environment is set first.
//
//   latestShopperCode(email) -> "123456" (run inside the store's withTenant)
//     The stored notification loses its code once sent (lib/notification-codes.js),
//     so this reads a still-queued row's body, and after delivery the dev mail
//     mock's outbox (test-only; always empty in production).
export async function latestShopperCode(email) {
  const { db } = await import("../../lib/db.js");
  const { testMockOutbox } = await import("../../lib/mail.js");
  const want = String(email || "").trim().toLowerCase();
  const row = await db.selectFrom("notifications").select(["body"]).where("type", "=", "customer_otp").where("recipient", "=", want).orderBy("created_at", "desc").executeTakeFirst();
  const queued = /code is (\d{6})/.exec(row?.body || "")?.[1];
  if (queued) return queued;
  const sent = testMockOutbox().filter((m) => m.to.toLowerCase() === want && /sign-in code is \d{6}/.test(m.text)).at(-1);
  const code = /code is (\d{6})/.exec(sent?.text || "")?.[1];
  if (!code) throw new Error(`no sign-in code for ${want}`);
  return code;
}
