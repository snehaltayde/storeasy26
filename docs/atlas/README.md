# Storeasy Feature Atlas

The atlas lists every feature on every surface, traced from code: what it does, who may use it, what it changes in the backend, and what it changes on the other surfaces. It is the base for the UX audit (`UX-AUDIT-BRIEF.md`, to come) and the improvement backlog (`BACKLOG.md`, to come).

## Files

| File | Surface | State |
|---|---|---|
| [platform.md](platform.md) | Operator console, platform APIs, jobs, marketing site | Written 2026-12-16 |
| [admin.md](admin.md) | Store owner's console | Written 2026-12-16 (242 records, code-read) |
| [storefront.md](storefront.md) | Shopper storefront | Written 2026-12-16 (164 records, code-read) |

`node docs/atlas/coverage.mjs` prints any platform page or route that `platform.md` does not mention.

## Record template

Every feature has one record with these fields.

| Field | Content |
|---|---|
| Feature | Name, the screen and its route |
| Who | Roles allowed and where that is checked; what the least-trusted role sees |
| What it does | Every action on the screen, in plain words |
| Backend | API routes, `lib/` functions, tables read and written, jobs queued, audit rows, outside services |
| Frontend effect | What changes in the platform console, the store admin and the storefront |
| States | Empty, loading, error, conflict; what happens on failure |
| Proof | The test suite and drill that cover it, or "none" |
| Status | See below |
| Gaps | What an enterprise buyer or operator would expect that is missing |

## Status vocabulary

- **Working:** every action has a UI and a backend, and the feature does what it says.
- **Partial:** it works, but a piece is missing (no UI for part of it, CLI-only, env-gated, or it does not scale).
- **Stub:** an API or a UI exists without the other half.
- **Broken:** it does not do what it says.

Each status also says how it was checked:

- **Verified: code-read** — traced in source only.
- **Verified: suite** — a named unit suite covers it.
- **Verified: drill** — a named browser drill covers it.
- **Verified: local run** — someone ran it on the local harness (`pnpm dev:roles`).

## Cross-surface map

What a platform action changes on the other two surfaces.

| Platform action | Store admin | Storefront |
|---|---|---|
| Suspend a store | Unavailable: pages answer not-found, APIs answer 503 `TENANT_SUSPENDED`. Owners are emailed. | Not-found shell, no store content. Jobs are held (dead after 7 days). |
| Resume a store | Works again within 30 s. Owners are emailed. Held jobs are released. | Serves again within 30 s. |
| Maintenance mode | Keeps working. | Branded "Scheduled maintenance" curtain with the operator's message; team members still see the site. Checkout is closed for everyone. |
| Billing in grace (payment failed, grace not over) | Warning on the Billing page only: "A payment didn't go through". | No change. |
| Billing degraded (past grace) | "Checkout is paused because a payment is overdue"; first publish is blocked (409 `STORE_CANNOT_TAKE_PAYMENT`). | Checkout page says checkout is paused; `POST /api/checkout` answers 503. Browsing stays open. |
| Plan limit reached | A warning on the usage meter. Nothing is blocked. | No change. |
| Entitlement override | "Storeasy's team adjusted X for you, until date"; meters use the new values. | No change. |
| Open an incident with a public message | Info banner on every console page and on the sign-in and invite pages. | No change. Shoppers never see incidents. |
| `ff_checkout` off | No change. | `POST /api/checkout` answers 503 "Checkout is briefly paused". The checkout page still renders. |
| `ff_self-signup` off | No change. | Marketing host: `/signup` says signups are closed; `/pricing` "Get started" goes to `/contact`. |
| `ff_plugin-<id>` off | Install and Turn on are refused (409 `TURNED_OFF_BY_STOREASY`). | That app's blocks are hidden; its deliveries and sweeps stop. |
| `ff_theme-packages` off | Uploaded theme packages are turned off. | Flagship themes keep rendering; an uploaded package does not. |
| Open a support grant | Warning banner naming the operator, reason and end time; Settings → Team shows the grant and "End access". Owners and admins are emailed. | No change. |
| Enter a store under a grant | The operator browses the console read-only as the `support` role; PII is redacted. | No change. |
| Rotate secrets | Old console password stops working (stores with no members only). | Shoppers are signed out; old order links, sign-in codes, preview links and maintenance passes stop working. |
| New plan version | `/admin/billing` lists it; stores already subscribed keep their version. | Marketing host: `/pricing` and the landing page show it at once. |
| Edit store details | New support email and order prefix. | New name and domains (routing), at once on this server and within 30 s elsewhere. |
| Sync catalog now | Products update as slices finish. | Products update as slices finish. |
| Offboard | Same as suspended. Subscription is cancelled in Storeasy only; keys are rotated; queued jobs are deleted. | Same as suspended. |
| Privacy erasure | The shopper's personal data disappears from that store's orders. | No change. |
