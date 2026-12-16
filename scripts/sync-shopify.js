// Ops CLI for the Shopify order push (Session 12).
//   pnpm push:shopify              # sweep the queue (respects backoff/dead-letter)
//   pnpm push:shopify BL-XXXXXXXX  # push one order now (manual: a dead-lettered
//                                  # order gets a fresh set of attempts, audited)
import { pushOrderToShopify, runSyncSweep } from "../lib/shopify-push.js";
import { audit } from "../lib/platform/audit.js";

const orderId = process.argv[2];
const pushOne = async () => {
  const r = await pushOrderToShopify(orderId, { manual: true });
  if (r?.revived) await audit({ actor: { kind: "cli", id: "push:shopify" }, action: "orders.push", resource: `order:${orderId}`, diff: { ok: r.ok !== false, revived: true, previousAttempts: r.previousAttempts } });
  return r;
};
const result = orderId ? await pushOne() : await runSyncSweep({ limit: 20 });
console.log(JSON.stringify(result, null, 2));
process.exit(result.ok === false && !result.pushed ? 1 : 0);
