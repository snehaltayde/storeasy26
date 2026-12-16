// The newest shopper sign-in code mailed to an address, for suites (1.2.3). A
// helper, not a suite: nothing runs on import, and lib/ is loaded lazily so a
// suite's environment is set first.
//
//   latestShopperCode(email) -> "123456" (run inside the store's withTenant)
//     Reads the notification's body: a queued row, or one "sent" by the dev
//     mail mock (never in production), keeps its code; a real send does not
//     (lib/notification-codes.js), and the subject never holds it.
export async function latestShopperCode(email) {
  const { db } = await import("../../lib/db.js");
  const want = String(email || "").trim().toLowerCase();
  const row = await db.selectFrom("notifications").select(["body"]).where("type", "=", "customer_otp").where("recipient", "=", want).orderBy("created_at", "desc").executeTakeFirst();
  const code = /code is (\d{6})/.exec(row?.body || "")?.[1];
  if (!code) throw new Error(`no sign-in code for ${want}`);
  return code;
}
