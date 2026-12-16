# Decisions

Newest first. One entry per choice that someone might later ask "why" about. Entries made
without asking the owner are marked so they are easy to review.

## 2026-11-30 Phase 10: publishing where you edit (architect's recommendations, taken on the owner's behalf)

- **The owner said** publishing should not be its own section; it belongs in each area, with a revisions/history tab like WordPress or Shopify. Plan: `docs/plans/phase-10.md`.
- **Schema:** scheduled publishes live in a new store table `document_schedules` (migration 0045, additive), with one control-plane job `document_schedule` per scheduled set.
- **Schema:** a schedule pins the draft's hash. If the draft changed after scheduling, nothing goes live (status `stale`), so an edit never goes live unseen.
- **Permission:** a scheduled run re-checks that the person who scheduled it can still publish; a demoted or removed member's schedule fails instead of publishing.
- **Permission:** no new action strings. Schedule and cancel use `storefront.publish`; History and compare use `storefront.read`; restore stays `storefront.write` (staff may restore a draft, support may not).
- The Publishing page goes. `/admin/releases` redirects to `/admin/dashboard#publishing`; the `/api/admin/releases` API stays.
- The waiting list, schedules and recent publishes become one read-only Dashboard "Publishing" card that links into each item's own area. There is no bulk publish outside the editors. The publish badge moves to the Studio nav item.
- History retention is unchanged: autosave checkpoints every 5 minutes, the latest 20 kept, published versions kept for good. Publish-log events (taken offline, undone, scheduled) show as rows that can't be restored.
- Compare shows "what restoring would change in your draft", with a toggle to compare against live.
- Offers, bundles, pins and placements are out of scope: they are not documents and not release-gated.
- No new dependency. Release 1.2.0.

- **Line 1 build (builder's calls):**
  - **Schema:** a scheduled set's id is `sset_<16 base32>`, its rows `sch_<16 base32>` (`schId` in `lib/documents/ids.js`). A stale or failed schedule stops showing once that document is published again; Dismiss is `cancelSchedule`.
  - **Schema:** `listDocuments` rows carry `offline` (no live version, an undone one kept), so the chip can say Offline outside the editor.
  - **Permission:** a closed store can't be scheduled (409 `STORE_NOT_OPEN`): opening asks the founder questions (`confirmOpen`, policies) a run can't answer later. `publish()` takes `dryRun` (every check, no build) and `logAction` (`'scheduled'`).
  - **Permission:** the run re-reads the scheduler's membership straight from the control plane; a read that fails puts the set back to `pending` and the queue retries, so a blip never fails a schedule. A set the queue gives up on settles `failed` ("We couldn't publish this on time…").
  - A scheduled publish is undone like any publish (`UNDOABLE` includes `scheduled`, and a design kit's whole-set Undo reads `scheduled` rows too).
  - `schedule` is added to `getDocument`/`listDocuments` in `lib/admin/documents-api.js`, not `service.js` (service ← schedule ← publish ← service would be a cycle).
  - The pure schedule words and checks live in `components/admin/editor/publish/scheduleModel.js` rather than in the 1,100-line `publishModel.js`.
  - Staff see "Ask an admin to publish." through `access.askAdmin`, set by the hosts that know the person can edit; the server's `access` keeps its two keys.
  - Saving a scheduled document doesn't cancel the schedule on the server: the run finds the hash changed and settles `stale`, so the save path is untouched.
  - A scheduled run whose publish answers 5xx (503 PUBLISH_UNKNOWN can follow a commit) leaves the set `running` with its claim; the lease recovery settles it published (its own `scheduled` log rows) or back to pending. It is never put back to pending straight away, where the retry's "published after scheduling" check would call its own publish stale.

- **Line 2 build (builder's calls):**
  - **Permission:** `compareVersion` is a mode-checked read (MODE_READS, like `listChanges`), `storefront.read`, and in the read-only editor's `STORE_CALL_READS`. `restoreVersion` is unchanged (`storefront.write`); its audit diff adds `versionId` and `kind`. No new action string.
  - **Permission:** a version id is only ever read with its document id (`WHERE id = ? AND document_id = ?`) inside the host's store, so another document's or another store's version is 404, the same words as a pruned one.
  - The `before` cursor is `{ at, id }` of the last version shown; the page after it keeps the list's order (created_at, then rowid). A cursor row pruned since starts after every row of its time.
  - Events on a page are the ones newer than the page's oldest version (all older ones on the last page) and older than `before`, so paging never shows an event twice. Their `note` (ours, not the founder's) is not sent.
  - The kind and event words live in a new pure `lib/documents/history-words.js` that `versions.js` re-exports and the tab imports, instead of only in `versions.js` (which imports the control plane and can't load in the browser).
  - The Editor's History is the old "Earlier versions" toggle made a tab button ("History") with the panel in the same place; `?tab=history` opens it. The Studio rail gets a third tab, History, which follows the rail tab used last (Sections: the open document; Design: `doc_design`), and the publishing menu's History opens it in place. Visual layout is left to the ui-designer pass.
  - Restoring the design while its tab is shut (no store holds it) reads its revision and restores on the server; the Design tab's store reads the fresh draft when it opens.

## 2026-11-26 Landing v4b: the hero redone (owner feedback; choices on the owner's behalf)

- **The owner said** the v4 hero "looks really bad" and the receipt "looks too cheap ... concept is good but application is not on point". Only the hero changed.
- **Headline:** the page's sans (Geist, 600, 40 to 72px, -0.04em, 1.02 leading) in place of the display serif at up to 184px; the last two words in sky. The section headings below stay in the serif: the owner liked the rest of the page. Owner may ask for those in sans too.
- **Layout:** one block (eyebrow, headline, lede, two buttons) centred against the picture, inside the header pill's own frame (76rem), so the headline starts under the logo. The hero is one screen; it is no longer a pinned, scrubbed scene.
- **The receipt is gone.** In its place is a dark glass deck: a queue of rented apps with their typical monthly price drops, one app at a time, into a Storeasy panel where the built-in feature lands; below, the typical app bill crossed out beside the lowest plan from the catalog. Same data (`STACK`, `typicalTotal()`, `listPublicPlans()`), same link to the sources. A screen reader gets the whole bill once, as a list; the moving lists are decoration.
- **Motion:** the loop is GSAP (held under the pointer and while the hero is off screen); the entrance and the cross-out are CSS. Reduced motion shows the finished deck: three queued apps, four built-in features, both figures.
- **The pointer's companion disc was removed from the whole page.** It was the "stray dot" on the hero's second button. Buttons still lean towards the pointer.
- **New copy:** the eyebrow "A storefront for your Shopify catalog". No new claim, no new dependency.

## 2026-11-26 Landing v4: other apps' prices on the page (owner approved)

- **The owner asked for it:** "for the apps section give a standard estimate of apps, so that user know what they are saving". This replaces the earlier owner rule "no app prices on the page" (landing v1 to v3, where the founder typed every figure).
- **What a price may be:** one named app for each kind Storeasy has built in, at its lowest paid monthly plan, exactly as its public page showed it on the day it was read. Each is a row of `STACK` in `components/site/landing-copy.js` with `vendor`, `plan`, `amount`, `currency`, `basis`, `url` and `checkedAt`. Nothing is estimated, converted or rounded in the data; the page shows whole rupees and adds up what it shows.
- **The twelve figures (read 2026-11-26):** Judge.me Awesome ₹1,384.06; Appstle Subscriptions Starter ₹922.71; Interakt Growth ₹2,799 (its own price list, before taxes); AfterShip Tracking ₹1,014.98; Fast Bundle Standard (1K) ₹1,753.14; Upcart 0-200 orders ₹2,767.19; VQB Product Quiz Builder Convert ₹2,768.12; Boost AI Search & Filter Launch ₹2,675.84; PageFly Builder ₹2,214.49; Releasit COD Form & Upsells Premium ₹1,060.19; BUCKS Currency Converter Plus ₹921.78; AI Product Description-ChatGPT Basic Plan ₹1,374.83. Total shown: ₹21,656 a month. Eleven are from Shopify App Store listings, which show the vendor's dollar price as Shopify's own rupee estimate for an Indian visitor (so they move with the exchange rate); Interakt's is from its own rupee price list.
- **Which app stands for a kind** was chosen on the owner's behalf (a well-known app whose listing shows a price; the lowest paid plan, so the estimate is the floor, not the average). Owner may swap any of them: change the row and its `url` and `checkedAt`.
- **Guard (`scripts/test-marketing.js`):** every row needs all seven fields, an https `url` and the shared `checkedAt`; no price is written as text in the copy or in any landing, header or pricing component (`₹`, `$`, `Rs`, `INR`, `USD` followed by a digit); the calculator's defaults and the bill's total must equal the list. A kind of app with no public price gets no line. Still no testimonials and no customer counts.
- **Said on the page:** who each price belongs to, the plan, a link to the page, the day it was read, that larger stores pay more, and that each app does more or less than the built-in feature. The calculator stays editable, with "Back to typical prices" and "Clear all".
- **To refresh:** re-read each `url`, update `amount` and `PRICES_CHECKED`. Prices older than a few months should be re-read before a campaign.

## 2026-11-26 Plan tiers: Launch, Growth, Scale, Enterprise (owner's prices; the rest chosen on the owner's behalf; owner may change)

- **The owner said:** "our plans start with 9999 per month not 999 upto a 60000 per month and a tier up that goes to enterprise selection".
- **Chosen on the owner's behalf; owner may change:** the middle tier and its price (Growth, ₹24,999), the tier names (Launch, Growth, Scale), and every limit. The catalog (`DEFAULT_PLANS`, `lib/platform/billing.js`, whole paise): Launch 999900 (1,000 orders a month, 5 team seats), Growth 2499900 (5,000 orders, 15 seats), Scale 6000000 (25,000 orders, 40 seats). Enterprise has no price and no catalog row (`ENTERPRISE_PLAN`): its card leads to the lead form (`/contact`, and the form at the foot of `/pricing`); an operator then gives that store its own plan with `createPlanVersion`.
- **Plan ids stay `starter` and `growth`** (Launch is `starter`), and `scale` is new. Subscriptions pin a plan by id and version, so a new name and price is a new version of the same id, not a new id. Renaming the id would orphan every row that names it.
- **Existing databases:** `migrations/platform/0020_plan_tiers.sql` adds the new price as the next version of `starter` and `growth` and retires the old one, only where the version on sale is still the first default price (₹999, ₹2,999). A plan an operator already repriced is left alone, and a store already subscribed stays pinned to the version it bought. A fresh database gets the new tiers as version 1 from `ensureDefaultPlans`.
- **The free plan stays, unlisted.** Price-zero `free` is what a store with no subscription is entitled to and what signup and provisioning start a store on (`entitlementsFor`, `startSubscription(…, "free")`). `listPublicPlans()` leaves it out of the landing page and `/pricing`. **Open for the owner:** self-serve signup still starts a new store on this free plan (50 orders a month, 2 seats); whether a new store should instead start on a trial of Launch is a product decision not taken here.
- **Guard:** the landing, header and pricing components may not hold 999900, 2499900, 6000000 or the rupee figures; both pages read `listPublicPlans()` and `ENTERPRISE_PLAN`.

## 2026-11-26 Landing v4: floating header and hand-drawn artwork (on the owner's behalf)

- **The owner said:** "navigation is so old school and there is no art work its too text heavy every text should have a relevant creative artiwork".
- **Header:** a floating glass pill that draws in on scroll, a Product menu and a small-screen sheet (`components/site/SiteNavBar.js`, a client island on every marketing page; `SiteNav.js` stays the server wrapper with the logo). Both menus are disclosures (button with `aria-expanded` and `aria-controls` over plain links), inert when shut, closed by Escape with focus returned. CSS transitions only: GSAP and Lenis are still loaded by the landing page alone.
- **Artwork:** `components/site/LandingArt.js`, drawn in markup and inline SVG in the brand colours; no image files, no requests. Small glyphs are `lucide-react`, already in the stack. Pictures are `aria-hidden`; their words live in `ART` in `landing-copy.js` so the copy scan reads them. MotionRoot plays them once as they reach the window (`data-art`, `data-pop`, `data-stroke`, `data-grow`); the stylesheet draws them finished, so reduced motion and no-script see the whole picture.
- **Dependencies:** none added.

## 2026-11-26 Phase 9 line 2: subscriptions (on the owner's behalf)

- **Schema (0044, additive):** `subscriptions` (discount percent locked at signup, `cycle` = the next delivery's number, UNIQUE origin order + line), `subscription_cycles` (one row per cycle, `order_id` UNIQUE), `cart_items.subscription_interval`, `carts.subscription_id` / `subscription_cycle`. Every read of the new columns goes through `hasColumns`. The origin order is cycle 1 and gets no cycle row (two subscribed lines in one order would share an `order_id`).
- **Permissions:** the account API is the `_customer` cookie's own rows only (ownership in the WHERE; another shopper's id is the same 404 as a missing one and the row is never touched); the console reads with `subscriptions.read` (support gets no customer name, email or cancel reason) and pauses or cancels with `subscriptions.manage` and a required reason, audited as `subscriptions.pause` / `subscriptions.cancel`.
- **One order per cycle:** a renewal cart's order is placed under the server's own idempotency key `sub:<id>:<cycle>` (`orders.idempotency_key` is UNIQUE), so racing checkouts give one order and a 409; a key the page sends that starts with `sub:` is refused (400). "Pay for this delivery" reuses the cycle's renewal cart. An unpaid online attempt stays that cycle's order: the shopper reopens the same payment, and the sweep marks the cycle missed after the grace days.
- **Orders are bound to the signed-in shopper** (`createOrder({ customerId })`, a small change in `lib/orders.js`) only for carts with a subscribed line or a renewal; every other order still binds by the email claim at sign-in.
- **Rounding:** the subscriber discount rounds per unit (`Math.round(price × percent / 100)`) times the quantity, so the product page's "₹X" × quantity is exactly the cart line.
- **An exclusive coupon** switches the subscriber discount off with the other line offers (as for a bundle). The line still subscribes at its locked percent and the drawer says "your code replaces the subscriber discount".
- **When a line counts as subscribed:** plugin installed, enabled and not killed (flag read as `isKilled` does), the interval offered, the product eligible (all, or a tag; matched case-insensitively), the base market. Otherwise it is priced one-time and the drawer says so; an add with anything else stores one-time and is never refused. A renewal line keeps its subscription's percent and interval even if the store's settings changed since.
- **The renewal figure** (reminder email, account "Next delivery", console "Next amount") is the renewal cart's pricing through the checkout's payment terms at the PIN code of the subscription's first order: online payment when the store takes it, else cash on delivery. It equals the checkout total for that method and PIN code that day.
- **Renewal cart:** "Pay for this delivery" moves the cart cookie to a cart holding only that delivery; the shopper's previous cart stays in the database but is no longer the one in the drawer.
- **Due window:** a delivery is payable, and the sweep marks it due and sends one reminder, from `reminder_days` before its due date; after `grace_days` past it, it is missed and the next is scheduled; two misses in a row pause it with an email. Resume after a due date has passed makes it due now. Skip resets the miss count.
- **Settings are plain plugin settings:** five booleans for the intervals, `eligible` all/tag plus a tag, whole-number ranges from the plan. Icon "Puzzle" (the manifest's fixed icon list has no repeat icon).
- **Dependencies:** none added.
- **Review fixes (2026-11-26):** an unpaid online attempt for a delivery is cancelled and its key renamed (`…:superseded:<order>`, one conditional write, logged as an order event) just before a new attempt is placed, so an abandoned payment never locks the delivery and racing attempts still end with one order; a COD request never answers with an online attempt (409). A renewal cart whose delivery no longer stands is priced one-time and refused (409 `RENEWAL_CHANGED`), never a new signup. "Pay for this delivery" keeps the shopper's own cart id in a `cart_held` cookie; it comes back with the COD answer, a verified online payment, or the first cart read after the renewal stops standing or is emptied ("Your other items are saved; they come back after this delivery"). The grace for a missed delivery runs from both the reminder and the due date (whichever is later); a delivery that fell due and past its grace with no reminder (the plugin off) is skipped forward, not missed. A sign-up line over 10 per delivery stays one-time. Swap while a delivery is due waits in `swap_variant_id` / `swap_product_id` (added to 0044, still unmerged) and applies when the subscription moves on. The console's figures are priced in one batch.
- **Never paid twice (2026-11-26, second review):** before an unpaid online attempt is replaced, its Razorpay order is read (`fetchRazorpayOrder`); only "created" (nobody started paying) is replaced. "attempted" or "paid", or a failed read, is refused: "Your online payment for this delivery is still going through. Check back in a few minutes." (409 `RENEWAL_PAYMENT_PENDING`). A capture that still lands on a cancelled order is never applied; `markOrderPaid` records it once (`lib/late-payment.js`: an order event and a "A payment arrived for a replaced order; refund it" email to the store's support address), and the order page shows a banner with the refund steps. There is no refund API path in Storeasy (refunds are done in Razorpay, `docs/refunds.md`), so the Refund action is those steps, not a button.
- **A failed online attempt doesn't lock the delivery:** an "attempted" Razorpay order is replaced only when `GET /v1/orders/{id}/payments` shows every payment "failed" (a declined card, an expired UPI request); any payment created, authorized or captured is refused as still going through. The late-payment flag is one conditional insert (two deliveries of a capture write one), and its email goes to the store's support address or, without one, the owner member's email. A stale renewal cart keeps a one-time `carts.notice` (0044) that the drawer shows ("That delivery changed, so it was removed from your cart.") and the cart route clears.
- **Stale renewal carts clear:** the read that finds a renewal no longer standing removes that delivery's line (`cart_items.renewal = 1`, added to 0044) and clears `carts.subscription_id` / `subscription_cycle` in one conditional write; that read's checkout refuses with `RENEWAL_CHANGED`, and from then on the cart is ordinary (a Subscribe add signs up as usual). Cycles skipped because nobody was reminded (the plugin off) are `skipped_off`, separate from a shopper's `skipped`.
## 2026-11-26 Phase 9 line 1: reviews (on the owner's behalf)

- **Schema:** `migrations/tenant/0040_reviews.sql` exactly as planned (`review_invites`, `reviews`, `review_optouts`), additive. No email column: an opt-out is `sha256("review-optout-email|" + email)`, so a lost opt-out list reveals no address.
- **Permissions:** the queue reads at `reviews.read` (support and up), every write at `reviews.moderate` (staff and up). Support (and an operator under a support grant) gets no email, no order id and no reject reason (`redactReviewForRole`). The shopper routes answer only a valid signed link for this store's own invite rows.
- **Moderation states:** approve from pending or rejected; reject from pending or approved (internal reason, 200 characters, never shown to the buyer); hide from approved; restore hidden back to approved. Bulk (≤ 50) is Approve and Reject only; Hide, Restore and Reply are one review at a time. A review in another state is skipped and counted, never forced.
- **Storefront reads go through the effective catalog** (`lib/catalog/effective.js byIds`) for the product's title and picture, so the write page, the order-page links and the email show the founder's published title (`test:effective-read`'s guard).
- **Links:** `/reviews/write` and `/reviews/optout` added to the storefront href allowlist (`lib/registry/settings.js STOREFRONT_PATH`), so the Review links block's hrefs pass `isStorefrontHref`. Only those two exact paths, not `/reviews/*`.
- **The review token never leaves the page:** `/reviews/write` and `/reviews/optout` send referrer policy `origin` (not `no-referrer`, which makes the form post `Origin: null` and the origin check refuses it); the third-party pixels (gtag, Meta) never load on `/reviews/*` (`lib/track/no-pixels.js`, read by `Pixels.js`); `StripToken` removes `?t=` from the address after render (the form keeps it in a hidden field). First-party tracking already scrubs `?t=`. The all-reviews page past its last page is a 404.
- **Opt-out is a button, not a GET:** the email's link opens a page whose button posts the opt-out, so a mail scanner that follows links changes nothing.
- **Invite emails never mail the past:** the sweep sends only invites whose `send_after` passed within the last 3 days (`CATCH_UP_DAYS`), so turning emails on doesn't mail every earlier buyer (bulk invites to past buyers are "Later"). Skipped invites (opted out, no email, no link secret) are marked handled (`sent_at`) and stay usable from the order page.
- **The write page, `POST /api/reviews` and `/products/[handle]/reviews` answer only while Reviews is enabled and not killed** (`reviewsActive`, fail closed); the all-reviews page also needs the Reviews block Live, and is a 404 otherwise.
- **JSON-LD:** `aggregateRating` comes from `lib/reviews/jsonld.js reviewRating`, which asks `slotBlocks` whether the Stars block is live for this product (enabled, not killed, Live: the slot's own rules, fail closed), then the approved stats; `ratingValue` rounded to 2 decimals. The whole JSON-LD script body now escapes `<` as `\u003c` (it did not before).
- **Primitives:** `rating_summary`, `review_list`, `link_list` in `lib/plugins/blocks.js`; every prop optional so a block can go Live before any review exists (it then renders nothing). Review text collapses whitespace to single spaces in the block (the primitive's text rule); the all-reviews page keeps line breaks.
- **Banned copy:** the plugin's own words are scanned with the shopper rules on and `claims: false` ("review" is this plugin's subject, and CLAIMS is the rule for generated copy). No suite scans rendered PDP HTML with `CLAIMS`, so nothing needed scoping (checked first).
- **Seed data:** not added. The roles and design seeds are shared files outside this line's ownership; the drill sets up its own order, invite and review.

## 2026-11-26 Phase 9 line 4: Shiprocket estimate and tracking (on the owner's behalf)

- **Schema:** tenant migration `0041_shipment_tracking.sql` exactly as planned (`shipment_tracking`, `courier_auth`, `courier_pin_cache`; new tables only). Reads before it run treat the table as empty.
- **Permissions:** no new action. Settings, the webhook key and its rotation are `apps.manage` (owner, admin); the key's state and the admin order view's shipment card are `apps.read` / `orders.read`, so support reads them (no customer details: scans keep time, hub and activity, with names and phone numbers taken out). The plugin asks for the `orders.read` scope. Rotation is audited as `apps.shiprocket_token_rotate`.
- **Webhook key:** generated by Storeasy (256-bit), shown once, stored only as sha256 of `<tenant>|<key>` inside the install's encrypted secrets (`__parcel_key`), compared in constant time; a rotation keeps the previous hash for 24 hours. Uninstall clears it with the other secrets. Missing, wrong, another store's or an expired old key → 401 before the body is read.
- **Refetch, not trust:** `/api/parcel-updates` only takes an AWB from the body; a `courier_refetch` job asks Shiprocket for that AWB and its answer is what gets written. The job key is `courier_refetch:<tenant>:<awb>:<hash of status and timestamp>` (the plan's `courier_refetch:<awb>` would collide across stores and block later updates, since job keys are unique forever); it runs in `after()` and through the tick. Unknown AWBs are logged (`courier_unknown_awb`) and ignored with a 200.
- **Egress:** `safeFetch` answers only `{ ok, status }` and caps replies at 4 KB, and a sweep's `fetch` is POST-only, so the courier calls go through `lib/couriers/http.js courierFetch`: the same `checkUrl` and `guardedLookup` from `egress.js` (https, port 443, the manifest's `apiv2.shiprocket.in` only, no private address), GET allowed, up to 256 KB read. `egress.js` is unchanged; its import walk stays strict, and `test-shiprocket` adds the same walk for `lib/couriers/*` and the plugin's server code (the one pinned exception is the platform pricing page, for the reason `test-plugin-webhooks` gives).
- **Split reads from writes:** `lib/shipments.js` is reads only (database), because the order page's block loads it from the storefront; the writes, the AWB lookup, the sweep's list and the webhook key live in `lib/couriers/tracking.js`. The block's data is in `lib/plugins/first-party/shiprocket/block.js`, loaded with a dynamic import from the manifest.
- **Estimate source:** with "store" (the default) or the plugin off or killed, `estimateFor` returns the store's estimate object itself (Phase 8, byte-identical). With "shiprocket": courier `estimated_delivery_days` min and max as `{ minDays, maxDays }` (not adding the store's dispatch days: the courier's estimate starts at pickup); unserviceable adds `serviceable: false` to the store's estimate, shown as "Couriers don't reach this PIN code yet" by `DeliveryEstimate` (kind "delivery" only; an order's "Expected by" keeps the store's dates). 1.5 s overall timeout → the store's estimate (`courier_timeout`). Courier COD is ignored; fees and COD stay the store's. `lib/pincode/index.js` and `DeliveryCheck.js` needed no change (both draw through `DeliveryEstimate`). The checkout's order summary line is computed in `CheckoutFlow.js` (line 2's file) and still shows the store's dates; the PIN field's line and the order snapshot use the source.
- **Weight:** plugin number settings are whole numbers, so the default weight is grams (100–30,000, default 500), sent to Shiprocket in kg.
- **Provider:** `SHIPROCKET_PROVIDER` = `live` | `stub`; outside production the stub is the default (nothing local ever calls Shiprocket), in production only `live`, and the stub throws there. The design harness blanks `SHIPROCKET_PROVIDER` and keeps `SHIPROCKET_STUB_DIR` (where the stub reads a drill's per-AWB fixture choice). The API token is cached encrypted for 9 days (Shiprocket's lasts 10); a 401 logs in once more. Serviceability is cached 12 h per PIN (COD asked as 0, the answer's `cod` kept).
- **Statuses:** Shiprocket's label is kept as `status_label`; Storeasy's status is one of placed, in transit, out for delivery, delivered, returning (any RTO/return label), cancelled, exception (undelivered, lost, damaged, delayed). Unknown labels read as in transit. The courier link on the order page is built from the AWB on `https://shiprocket.co/tracking/` (a fixed origin in Storeasy's component; the `href` primitive stays storefront-only).
- **Sweep:** each 10-minute `plugin_sweep` re-polls up to 50 parcels: open ones not fetched for 4 h, then Shopify fulfilments with an AWB and no tracking row yet. `order.delivery_updated` is emitted on a move into out for delivery or delivered, key `delivery:<awb>:<status>`.
- **API docs:** read 2026-11-26 at apidocs.shiprocket.in (the webhook rules: no "shiprocket", "kartrocket", "sr", "kr" in the URL; `x-api-key`; answer 200; body fields `awb`, `current_status`, `etd`, `scans[]` with `sr-status`, `sr-status-label`) and Shiprocket's API helpsheet (`/auth/login`, token valid 240 h; `/courier/serviceability/`; `/courier/track/awb/{awb}`). The official page renders its collection in the browser, so the serviceability and track response fields in `scripts/fixtures/shiprocket/` (`available_courier_companies[].estimated_delivery_days`, `cod`; `tracking_data.shipment_track[]`, `shipment_track_activities[]`, `etd`, `rto_awb`) follow the widely documented shape and are confirmed by owner check 2.
- **Review fixes (same day):** `order.delivery_updated` now has `emitOrderEvent`'s shape: resource `order:<id>`, data `{ order: { id }, delivery: { awb, status, at } }` (`lib/couriers/tracking.js deliveryEvent`, pinned by a test), so line 3's handler reads `data.order.id`. It is emitted on every write at out for delivery or delivered, and the `delivery:<awb>:<status>` key dedupes, so a retry after a failed emit still emits once. Scans keep only Shiprocket's status label ("Out for delivery"), never the courier's free-text activity (it names recipients and senders), for shoppers and the console alike. An AWB Shiprocket doesn't know gets a hidden `unmatched` placeholder row (never shown; re-polled after 4 h) so it leaves the sweep's 50; the first failed login stops the run. Saving Shiprocket's settings forgets the cached API token, a new pickup PIN also clears the PIN answers, and uninstall clears both (`lib/couriers/caches.js`, called from `lib/plugins/installs.js`).
- **Second review fixes:** a parcel or scan label outside Shiprocket's status vocabulary (`KNOWN_LABELS` in `lib/couriers/normalize.js`) is replaced by the status's plain words, so courier text like "DELIVERED TO RAMESH 9876543210" never reaches support or shoppers. Unmatched placeholders are polled only for their first 7 days, and first polls only cover fulfilments updated in the last 30 days.
- **Handed to line 2:** the checkout summary's "Delivery by" (`CheckoutFlow.js:72`, line 2's file) still computes the store's dates in the browser. It should use the PIN answer's estimate when present: `GET /api/pincode` already returns it as `estimate` (`{ minDays, maxDays }`, or with `serviceable: false`), which `PincodeField` holds as `current.estimate`. The coordinator passes this to line 2; line 4 doesn't edit that file.
- **Step-0 suites:** `test-plugin-sweeps` (no built-in sweep), `test-apps` (catalog ids) and `test-plugin-slots` (primitive ids) asserted step 0's empty lists; they now read the built-in list instead. No guard was loosened.

## 2026-11-26 Phase 9 line 3: WhatsApp messages, consent-gated (on the owner's behalf)

- **Schema (0042, additive):** `messaging_consents`, `whatsapp_templates`, `whatsapp_reminders` and `idx_notifications_recipient`, as the plan. One live consent per binding (cart and/or customer) and purpose: a new phone revokes the old row (`revoked_via` "replaced"), so a typo'd number never stays covered. `phone_hash` is an HMAC of the E.164 number keyed with the store's link secret (`|whatsapp`), so no consent can be written in production without a link secret (fail closed, 503). Revoked rows stay until a privacy erase deletes them.
- **Permissions:** no new action. The card's GET is `apps.read` (support sees phones masked, never the message text); template edit and approve are `apps.manage`; caps, delay and secrets are the manifest's own settings (already `apps.manage`). Shopper routes: the consent POST binds to the cart cookie (and the `_customer` cookie) only; the account route is the signed-in shopper's own (401 signed out); stop and cart-restore are signed-token only; the webhook is signature only.
- **The internal topic:** `lib/plugins/topics.js` gains `FIRST_PARTY_INTERNAL` (internal topic → first-party plugin ids, today `order.delivery_updated` → `whatsapp`) and the manifest check accepts an internal topic only for a plugin on that list. `SUBSCRIBABLE` and the custom-app topic check are unchanged, so an outside app still can't subscribe (test:whatsapp checks a custom app, a fixture manifest and a second `whatsapp` manifest).
- **Every message carries `{stop}`:** a sixth fixed field beside the plan's five; a template without `{link}` and `{stop}` can't be saved, so no message goes out without the signed opt-out link.
- **Tokens:** stop and cart-restore tokens are `<consent id>.<exp>.<HMAC>` (no phone, no email, no cart id); stop lasts 400 days, cart 7 days. The cart link looks the cart up through the consent; a consent erased since makes the link open the home page.
- **STOP:** the stop link, an inbound "STOP" (also STOP ALL, UNSUBSCRIBE, CANCEL) and privacy erase revoke every WhatsApp consent for that phone, both purposes.
- **Sends:** `sendGated()` is the only path out; it re-reads the consent, the template, quiet hours and caps at send time. The notifications row (key `wa:<kind>:<orderId>` or `wa:cart_reminder:<cartId>`) is written before the provider call and is the once-only claim; a provider failure leaves a failed row and is not retried (the cart is marked reminded). Order updates are not capped and not held by quiet hours; marketing counts queued and sent rows over a rolling 24 h and 7 days per phone, and a rolling 24 h for the store's cap.
- **Abandoned cart:** idle is the later of the cart's `updated_at` and the consent's `granted_at`; carts idle over 7 days are skipped; 50 a window; quiet hours, the store cap, no provider or an unapproved template stop the window's walk.
- **Meta:** Cloud API v27.0 `POST /<phone-number-id>/messages` with a template, its body parameters positional in the order the fields first appear in the preview; `X-Hub-Signature-256` is `sha256=` + hex HMAC-SHA256 of the raw body with the app secret (developers.facebook.com, read 2026-11-26). The verify token is a fourth secret setting.
- **`order.delivery_updated` payload:** WhatsApp reads the status from `data.delivery.status` (or `data.status`) and sends only for `delivered`; line 4 emits it in that shape.
- **Review fixes (2026-11-26):** (1) Privacy erase by email alone also deletes the consents bound to the matched orders' carts and phones and the account's phone, since a guest's consent is bound to a cart, not an email. (2) The checkout boxes start from this cart's live consents (`GET /api/messaging/consent`, cart cookie only, phone masked); whenever a valid phone is typed while one is live, `POST { sync }` withdraws any consent on the cart for another number (`revoked_via` "phone_changed"), so a reload can't leave an old number covered. (3) A marketing row is written by one `INSERT … SELECT … WHERE` whose condition holds the three cap counts, so parallel sends can't pass the caps together (the earlier count stays only to name the reason). (4) The cart link needs a live consent and a cart that never became an order. (5) Webhook bodies over 256 KB are refused (413) before the HMAC. (6) `order.delivery_updated` is read only as `{ order: { id }, delivery: { awb, status, at } }` (line 4's contract); any other shape is dropped.
- **Final round (2026-11-26):** the "phone on a placed order" rule for marketing is reverted (it counted unverified COD orders, kept unproven carts due forever, scanned orders per cart and took cart reminders from first-time shoppers). Back to the plan: a live marketing consent bound to that cart, 1 a day and 2 a week per phone, one reminder per cart, quiet hours. The sweep's query leaves out phones at their cap, so carts that can't send never take a batch place (batch back to 50); revoked consents aren't read; quiet hours and the store cap stop the walk for everyone. Consent syncs have their own allowance (60 per 10 minutes, apart from the 10 ticks); a failed save or sync re-reads the stored state and shows it with its number. The webhook reads its body as a stream with a running 256 KB limit.
- **Risk: opting in a stranger's number.** Anyone at checkout can type someone else's phone and tick marketing. Its limit: that number gets at most one cart reminder a day and two a week (per phone, store-wide), each with a signed stop link, and replying STOP revokes it. Order updates go only to the order's own phone. A known path: a shopper's earlier guest orders with the same email are attached to their account when they sign in (`lib/customers.js` verifyOtp); an account-bound "updates" consent then also covers those orders' later status messages, but only when the order's phone matches the consent's phone.
- **Step 0's sweep suite:** `test:plugin-sweeps` now measures its fixtures beside the built-in sweeps (WhatsApp is the first), since "no built-in sweep" was step 0's state, not a rule.

## 2026-11-26 Phase 9 line 5: the AI copilot (on the owner's behalf)

- **Schema:** tenant migration `0043_ai_usage_ledger.sql` as planned (additive, one row per run). A run reserves `estimate + max_tokens`: the input estimate is deliberately generous (about 2 characters a token, plus the output schema and 600 tokens of provider framing), so a settled run never holds more than it reserved. Reserved rows count at their reservation, settled rows at their real tokens, failed rows at 0. The day is the store's own day (`config.timezone`, default Asia/Kolkata).
- **Permissions:** no new action. The page and history read with `storefront.read` (support sees the page with no run button, picker or Install); starter and product SEO/FAQs need `storefront.write`, offer ideas `offers.write`. Installing from the page uses the existing apps install route (`apps.manage`).
- **No new document version kind.** The plan's "AI version" is an `undo_saved` version noted "Draft from the AI copilot" (never pruned, listed in Earlier versions, restorable). This keeps `lib/documents/versions.js` and `service.js` (not line 5's files) unchanged. The same rule covers home and product content: the version always; the draft too only when the document has no unpublished edits (draft equals live, or an untouched first draft). A store with no home page gets the starter as its first draft.
- **Provider over raw HTTP**, as `lib/ai/insights.js` always called Anthropic: no SDK dependency (plan: no new dependency). Anthropic request with a schema: `output_config: { effort: "medium", format: { type: "json_schema" } }` and, on the default `claude-sonnet-5-5`, `fallbacks: "default"` with beta `server-side-fallback-2026-07-01`; no `thinking` field (adaptive by default; `max_tokens` bounds thinking plus reply). A `refusal` stop reason is AI_REFUSED. Docs read 2026-11-26 through the claude-api skill. OpenAI (Chat Completions, `json_schema`) and Gemini (`generateContent`) were written from their public request shapes and never called; owner check 3 covers them.
- **Insights moved onto the provider with the same request** (model, `max_tokens` 2000, system, one user message; same error words). Its model id is read from `AI_INSIGHTS_MODEL` with a checked default `claude-haiku-5-5` (closes the "Later" model-id item). On the stub provider insights stays "not set up", so drill:growth's not-set-up check holds while drills run the copilot on the stub.
- **Zero PII:** prompts name products `p1…` and collections `c1…` (no Shopify ids: a 10-digit product id looks like a phone). `assertOutgoingClean` checks shapes (email, Indian and E.164 phones, @-handles, order ids) at runtime; its `forbidden` list (exact seeded values) is used by the suite only, since reading customers to build one would break "no customers read".
- **Claims and limits:** each suggestion (hero, about text, each FAQ entry, each SEO field, each offer) is scanned on its own and dropped by itself, so one bad FAQ answer doesn't cost the product's whole draft. Offer ideas are COUPON, TIERED_QTY or BXGY (BXGY counts as free/(buy+free) against the 30% cap); FREE_GIFT is not offered (it needs a gift variant the model can't know). Each created offer also writes an `offers.write` audit row with `source: "copilot"`.
- **Banned-copy move:** `lib/copy/banned-copy.js` holds the rules unchanged; `scripts/support/banned-copy.js` re-exports them. `test-copy` skips `lib/copy` (the rule list itself, not copy), so its storefront file count stays 357.
- **Review fixes (same day):** the copilot meters its tokens as its own platform metric `ai_copilot_tokens`, so it never uses up insights' monthly `ai_tokens` budget; the operator cost estimate (`lib/platform/costs.js`) counts both. Insights names its Claude model only to Anthropic; on OpenAI or Gemini it sends their own `AI_MODEL`. The phone guard reads digit groups joined by spaces, dashes, dots or brackets as one number (Indian mobiles with 91 or 0, landlines, E.164), in both the scrub and the outgoing check; bare `name@domain`, fullwidth `＠` and social profile links are caught too. An over-long hero subtitle or questions title is dropped and named, never cut; coupon codes go through the claims scan.
- **Drills:** `drillEnv` sets `AI_PROVIDER=stub` and `AI_STUB_DIR=scripts/fixtures/ai` for every drill; the stub refuses in production.

## 2026-11-26 Phase 9 first-party plugins plan (on the owner's behalf)

- **Schema:** five additive tenant migrations in merge order: 0040 reviews, 0041 shipment tracking, 0042 WhatsApp consents and templates, 0043 AI usage ledger, 0044 subscriptions. No platform migration.
- **Permissions:** new `reviews.read` (support and up), `reviews.moderate` (staff and up), `subscriptions.read` (support and up), `subscriptions.manage` (staff and up). Plugin settings, templates and secrets stay under `apps.manage`; the copilot reuses `storefront.write` and `offers.write`. Outside apps get none of this data.
- **Reviews:** verified buyers only through a signed, single-use, 60-day invite link; only approved reviews show or count in structured data; invite emails are off by default with an opt-out; photos are deferred.
- **Subscriptions:** a scheduled re-order paid at each renewal checkout (no auto-debit, no Razorpay Subscriptions), base market only, discount locked at signup, no stacking with other line offers. Auto-debit is your call later.
- **WhatsApp:** two explicit opt-ins (order updates; offers and cart reminders), re-checked at send time, with frequency caps, quiet hours and opt-out; templates send only after you approve them. Real provider: Meta Cloud API.
- **Shiprocket:** only the delivery estimate and courier reachability, only when you choose it; fees and COD stay yours; webhooks are checked by key and then refetched.
- **AI copilot:** default model `claude-sonnet-5-5` via a provider interface; drafts only; catalog and brand data only, with the prompt checked for personal data; a daily token budget per store; generated copy passes the claims scan; operator kill switch.

## 2026-11-26 Phase 8 audit fixes P8-A, P8-B, P8-C (on the owner's behalf)

- **P8-A, email cap counted from `notifications`, no migration:** `sendCodOtp` caps email-channel sends at 5 per recipient address per hour (`EMAIL_SENDS`), counting `notifications` rows of type `cod_otp` whose `lower(trim(recipient))` is the address, since an hour ago (the `type` prefix of `idx_notifications_type_status`). Sound after redaction: `redactSentCodes` only rewrites `body`, never `recipient`. A capped send is the phone cap's path (same reply, no message, an `unmatchable()` hash, the same dummy `cod_otps` write). A hashed-email column (0040) was not needed. The one case that resets the count is `redactCustomer` scrubbing that person's rows, at their own request.
- **P8-B, per-phone try lock counts SMS challenges only:** an email challenge proves only the email, so its tries no longer count toward the phone's 10 tries an hour; the lock is checked only on SMS challenges and answers exactly like a wrong code (`COD_OTP_WRONG` / `M.wrong`, or the per-challenge `M.locked` on that challenge's 5th try, as any wrong code would). The separate `phoneLocked` sentence is removed, so nothing tells a caller the number was tried before.
- **P8-B accepted risk:** anyone can still make a phone's 6th send in an hour silently unmatchable (the 5-sends-per-phone cap), keeping that shopper from COD for up to an hour. Accepted: the cap is what stops SMS pumping to one number, the reply never says the number is capped, and prepaid checkout still works for that shopper.
- **P8-C, privacy:** `redactCustomer` sets `recipient = 'redacted'` and replaces `body` on every `notifications` row (any type: order emails, COD codes) whose recipient is the customer's email (case-insensitive) or the phone's E.164. Rows stay (the store's send history); `recipient` is NOT NULL, so a placeholder, not NULL.

## 2026-11-26 Phase 8 line 4: more than one currency and country (on the owner's behalf)

- **Schema:** migration 0039 adds `orders.market`, `base_currency`, `fx_rate`, `base_subtotal`, `base_discount_total`, `base_shipping_total`, `base_total` (additive, NULL = a base-market order). `createOrder` probes them with `hasColumns` (`ORDER_MARKET_COLUMNS`); a market order on a store without 0039 is refused before anything is stored (`MARKET_UNAVAILABLE`), never stored without its base run. `orders.market` holds the market's id, which is its first country code, fixed at save.
- **Permissions:** no new action. Settings → Markets is `settings.write` (admin, owner) for the page, the nav item and the save; support and staff get the no-access page and no market data (`settingsView`, which `settings.read` returns, carries no markets; the save's answer returns them to the writer only). Audited as `settings.write` with `config_keys: ["markets"]` and `rate_changes` ("US: 84.2 → 85").
- **Markets in `tenants.config.markets`** (`lib/markets.js validateMarkets`): countries (real ISO codes, never the store's own, never in two markets), a currency on `RAZORPAY_CURRENCIES` (`lib/money.js`: INR, USD, EUR, GBP, AED, SGD, AUD, CAD, JPY, all on Razorpay's international list, read 2026-11-26) and not the base currency, a rate (base units per 1 market unit) that keeps its date unless it changes, rounding, the market's own flat rate and free-shipping amount, enabled, and the "International payments are on in my Razorpay account" tick (refused without it). At most 10. Base market = `config.country` (default IN) and `config.currency` (default INR).
- **Rounding:** prices (variant, compare-at, bundle set price, gift value) convert by the rule; "whole" and "x.99" round **up** (a price never falls below the founder's rate); in a zero-decimal currency "x.99" is "whole". Amounts that are not prices (gift thresholds, coupon minimums, fixed coupon values, a fixed prepaid discount and its cap) convert exactly at the currency's precision. All in integer minor units.
- **Two engine runs** (`lib/cart.js getCart(id, { market })`): the presentment run converts unit prices and offers, prices lines as `toMinor(unit) × qty`, runs the offer engine with rounding to the currency's minor unit (`evaluateOffers({ round })`, new and optional: absent, the engine is byte-for-byte the old one), and the market's shipping (no COD fee, no PIN zones, no delivery estimate). The base run (`cart.base`, server only, stripped by `shopperCart`) is catalog prices through **only the offers the presentment run applied** (an applied coupon's minimum lifted, an applied gift given), so a threshold that converted across a line can't make Shopify's order differ from what the shopper was shown. Base shipping = the market's shipping × rate; the base prepaid discount is the store's rule on base goods, only when the shopper got one (`lib/checkout/market-order.js baseFigures`).
- **Offer discounts in a market round to the minor unit** (cents), not whole units as in INR; nudges still ask for whole currency units ("Add $7 more").
- **Checkout:** the address country (`address.country_code`; absent = the store's own) decides; a country that is not the store's or an enabled market's is refused (`COUNTRY_UNAVAILABLE`); a placing action whose country moves the market answers 409 `PRICE_CHANGED` with `marketChanged`, the new market's cart, rates and quote, "Your country changed — your new total is $18.99. …", and moves the `_market` cookie; the quote moves the market with a 200 the same way, so switching the country select redraws the page. COD is absent outside the base market (`codReason({ outsideBase })`, its own sentence). Razorpay is minted in the market currency in its minor units, only for a chargeable market; the webhook also refuses a capture in another currency.
- **Postal codes:** India 6 digits (PIN lookup only for India); elsewhere 3–10 letters and digits after removing spaces and hyphens, at most 12 characters typed.
- **Choosing a market:** the footer picker is a GET form to `/api/market?country=&return=` (works without JavaScript; `return` must be a path on this site, else "/"), shown only when the store sells in more than one market. An unknown or disabled country stores the base country. The `x-vercel-ip-country` suggestion applies only with no `_market` cookie and only for an enabled market. Markets come only from the request store's own config (`lib/market-request.js`), so another store's markets never apply.
- **Display:** shopper prices go through `useMoney` (`components/MarketContext.js`) or `components/Price.js` (server components), the same `convertPrice` the cart uses; with no market the output is `formatMoney`'s, byte for byte (tested). `formatMoney`'s locale follows the currency (en-IN for INR, unchanged; en-US, en-GB, en-AE, ja-JP …) and a fraction shows the currency's own decimals. `PRICE_CHANGED_MESSAGE` and the COD sentence regex use one `MONEY_PATTERN` that matches every allowlisted format. The product page's Check delivery (Indian PIN codes) is hidden in a market. The search price filter is typed in market money and converted back to base, widened by a unit.
- **Shopify and reports:** a market order's draft is the base run (lines at catalog price, base discounts, base shipping), reconciled on the base total, with `charged_currency` and `charged_total` attributes (named in `test-shopify-boundary`); `captured_amount_inr` carries the base total. `salesRollup` (dashboard and reports) sums `COALESCE(base_total, total)` behind `hasColumns`; experiment revenue and the automation `min_total` use the base total. Refund rows are not converted (they mirror the provider; owner check 3).
- **Not live FX, not per-country price lists** (plan decision 14). No new dependency.
- **Review fixes:** the Ship to `return` refuses control characters and backslashes and is resolved against a dummy origin; only its path, query and hash go back (`lib/markets.js safeReturnPath`). Shopify refunds of a market order stay in base money with their own currency code (`order_refunds.currency`, `refunded_total`), labelled with `base_currency` on shopper and console pages, and return eligibility compares `COALESCE(base_total, total)`. Reports are labelled with the store's base currency and top products count a market order's base lines. The webhook requires the capture's currency to match the order's (none is a mismatch). Checkout pages send `expectedCurrency`; a market cart from a page that names none is refused like a changed price, and a same-key retry in another currency is a conflict. Phones abroad take the address country's calling code (a small table; other countries must type the +), never +91. A positive price converts to at least one minor unit.

## 2026-11-26 Phase 8 line 5: scheduled bundles and collection offers (on the owner's behalf)

- **Schema:** migration 0038 adds `bundles.starts_at` and `bundles.ends_at` (UTC ISO, nullable, additive). Readers ask `hasColumns` first (`lib/bundles.js bundleScheduleReady`, `lib/commerce/bundle-read.js`); a store one migration behind keeps unscheduled bundles and refuses a window in words. The migration runner applies files by id, so the 0036/0037 gap until lines 2 and 3 merge is harmless.
- **Permissions:** no new action. Scheduling a bundle or offer is `offers.write` (staff, admin, owner); support gets 403 on every write. The collection picker is `GET /api/admin/offers/targets` under `offers.read` (support reads it; it lists only this store's collections). Audit `offers.write` diffs now carry `starts_at`, `ends_at` and `target: "collection"`.
- **Windows** are stored as canonical `toISOString()` (`lib/offers/validate.js scheduleWindow`), so every reader's string compare is exact to the millisecond: start inclusive, end exclusive. Any parseable date is accepted on the API and converted; start must be before end.
- **Bundle = its offer row:** `syncOffer` writes the bundle's window onto `bundle-<id>`; an edit that leaves the window out keeps it, `null` clears a bound. Once 0038 is in, any difference between the two windows is `not_ready` / `offer_differs` (the old `offer_scheduled` detail now only shows on a store without 0038; `test-commerce-exp` updated).
- **New bundle state `scheduled`** (on, offer in sync, outside its window) in `bundlesByIds`: hidden from shoppers like a turned-off bundle (not a shown state; publish checks warn with `BUNDLE_SCHEDULED`; the editor chip says Scheduled). `getBundle` returns nothing outside the window, so the bundle page is the not-found page.
- **Collection target** `{ kind: "collection", value: <handle>, label: <title> }`: a cart line's collections come from this store's `collection_products` (one subquery in `cartRows` and in the simulator's `exampleCatalog`); saving refuses a handle this store doesn't have, so another store's handle never matches. Collections are engine-only on cart lines (never in the shopper's cart JSON).
- **Words:** the founder's sentence is "Buy 2+ from Summer Edit, get 10% off" (plan words); the default shopper title is "Buy 2+, save more" (the cart adds "· 10% off", so a default never repeats the percent), BXGY "Buy 2, get 1 free". The collection page note shows offer titles only.
- **Review fixes:** a bundle row's own window decides `scheduled` before its offer row is compared, so a drifted offer never shows a hidden bundle; the bundle row and its offer row are written in one `libsql.batch` (create, edit, on/off, delete), so a failed offer write changes neither (`lib/offers/store.js offerWriteStatement`). Publish checks give a scheduled bundle its own code `BUNDLE_SCHEDULED` with the start in the store's time zone. Collection names are keyed `collection:<handle>`.
- **Bundle schedule UI** is in `BundleEditor.js` (the console's bundle screen), not `BundleForm.js` (now only the editor's inline create, which goes live at once); the plan's file list named the latter. The list chip uses `offerScheduleStatus` (draft / scheduled / active / expired, plus paused), worded by StatusBadge.

## 2026-11-26 Phase 8 line 1: pincode lookup and delivery estimates (on the owner's behalf)

- **Schema:** none. Delivery days live in `shipping_config` (`dispatchDays`, `deliveryDays {min,max}`, `zone.deliveryDays`, `zone.cod`); blank stays absent, so an existing store's JSON is unchanged. `computeShipping` adds `estimate {minDays, maxDays}` only when the store set delivery days and `zoneCod: false` only when the pincode's zone turns COD off, so a store without them keeps byte-identical cart and snapshot shapes; the order snapshot keeps both because `createOrder` already stores the whole result.
- **Permissions:** no new action. `/api/pincode` is a public read (anonymous and signed-in shoppers alike) that returns only the place and this store's public rates; the store comes from the host. Shipping settings stay `settings.read` / `settings.write`.
- **Limits:** dispatch 0–10 days, delivery 1–30 days (step 0 allowed 0–90; the plan's line 1 numbers win). The estimate counts calendar days from today in the store's `timezone` (default Asia/Kolkata): dispatch + the zone's delivery days, else the store's; dispatch alone gives no estimate.
- **Dataset path:** `lib/pincode/offline.js` reads `data/in-pincodes.json` with `node:fs` from the Node route only; `next.config.mjs` `outputFileTracingIncludes` ships the file with `/api/pincode`. `PINCODE_DATA_FILE` swaps in the hand-written fixture (`scripts/fixtures/pincodes-sample.json`) for tests and drills, and is ignored in production. A missing or broken file makes every answer `found: null` (unknown): no "not found" message on the product page or at checkout, so a real PIN is never called wrong; the shopper types city and state. `found: false` (the message) only when the file is there and lacks the pin (review fix).
- **Builder rules:** `scripts/build-pincodes.js` title-cases names, maps old state names (Orissa, Pondicherry, Jammu & Kashmir …) and moves Leh/Kargil to Ladakh and the ten original Telangana districts out of Andhra Pradesh; a pin with offices in two districts takes the most common one.
- **Fill rule:** `pincodePatch` (in `checkoutModel.js`) fills city and state only when empty or still holding the lookup's own last values; `applyAddress` itself is unchanged. While both hold the lookup's values they show as a chip with Change.
- **Rate limit:** 30 lookups per minute per IP (`rateLimitAsync`, name `pincode`). The `pincode_lookup` log line carries `{found}` only, never the pin. The pin stays in the GET query (`/api/pincode?pin=`), so the hosting platform's request logs hold it with the IP but no shopper identity (no account, email, phone or cart id in that request); accepted (review fix).
- **Order summary estimate:** after line 2 merged, `OrderSummary` renders `DeliveryEstimate` from `shipping.estimate` (CheckoutFlow asks `computeShipping` for the PIN's estimate) with the store `timeZone` passed from the checkout page.
- **One COD rule (review fix):** line 2's copied pincode-to-zone rule is gone; `paymentTerms` reads the zone through `computeShipping` (`zoneCod: false`), and both it and the product page use `codReason` in `lib/checkout/payment-terms.js`. The product page's `codForPin` says "Cash on delivery available for this PIN code" only when the zone and the whole store allow it (store open, a link secret, an SMS code it can send when every COD order needs one); the zone turning it off says it isn't available for this PIN; any store-level block hides the line. Total-bound rules (`maxTotal`, OTP above an amount) can't be known there, hence "for this PIN code".
- **Attribution (GODL):** "Contains pincode data from India Post, All India Pincode Directory (data.gov.in), published under the Government Open Data License – India (GODL)." The same line is written into the JSON header (`attribution`).

## 2026-11-26 Phase 8 line 2: prepaid nudge and COD code (on the owner's behalf)

- **Schema:** migration 0036 as planned (`cod_otps`; `orders.payment_discount`, `orders.cod_verified_at`), plus `cod_otps.cart_hash` from the review. `createOrder` writes the two columns only after `hasColumns`; the prepaid discount is also in the snapshot's `totals.paymentDiscount`. Order total = subtotal − discount_total − payment_discount + shipping_total, rounded to the currency's minor unit.
- **Permissions:** no new action. Payment rules are saved as `payment_config` by the existing `settings.write` route (admin, owner) and audited under its changed keys; support and staff get NoAccess on the screen. "Phone confirmed by code" is a time, not PII, so support sees it.
- **One pure pricing function** (`lib/checkout/payment-terms.js`): the `quote` action, every placing action, the checkout page's first render and the console's worked example all use it. The page draws with it on the store's own configs (passed by the page, no secrets) until the quote lands; the quote then replaces it. Request-body discounts are never read.
- **Zone lookup is duplicated** in `payment-terms.js` (the 3-line first-prefix rule) because `lib/shipping.js` belongs to line 1 and exports no zone; `test-cod-checkout` proves the two agree. Fold it into a `zoneFor` export when line 1 merges.
- **COD refused at the route** with `COD_UNAVAILABLE` and the quote's reason before the price check; no code is sent for a hidden COD.
- **OTP rules:** a resend for the same binding reuses the challenge with a new code and fresh tries; the 30 s cooldown is per cart (any binding); the cart cap and phone cap sum `sends` on rows sent within the window. A verified code lets the order through for 15 minutes. Wrong, expired, locked, stale (binding changed, unknown or used challenge), cooldown, cart cap and IP cap each have one fixed sentence.
- **Phone cap answers like a send:** over 5 sends per phone per hour, the route answers exactly as for a fresh phone and sends nothing (the challenge's code is never known), so no answer reveals that a number was used before.
- **Rate limits:** `quote` has its own 60 per minute; `cod_otp_send` has only its 10 per IP per 15 minutes (so its own sentence shows, not the shared 10 per minute); verify and place keep the checkout limit.
- **SMS:** `lib/messaging/sms.js` has only the `stub` provider (a `notifications` row, provider `sms-stub`), never in production. (Review fix) SMS chosen with no provider is refused with "We couldn't send a code right now…", never quietly sent by email.
- **(Review fix) What the code proves:** SMS confirms the phone, email only the email. The order page reads the channel from the consumed challenge and says "Phone confirmed by code" or "Email confirmed by code"; Settings and the worked example say the email channel confirms the email, not the phone.
- **(Review fix) Guess caps:** a resend never resets a challenge's tries (a challenge out of tries gets a new one, bounded by the send caps); a phone gets at most 10 checked tries an hour across all its challenges, then every check is "Too many wrong tries"; a capped send stores a hash no code can match and does a write of the same cost, so its answer and timing match a real send.
- **(Review fix) Binding:** 0036 gains `cod_otps.cart_hash` (sha256 of the sorted variant ids and quantities; the migration is unmerged, so it was edited in place), checked with the amount.
- **(Review fix) Code text:** a `cod_otp` notification's body is replaced with a fixed sentence once it is sent or the code has expired, on every send and check.
- **(Review fix 2) Strict phone format** (`lib/checkout/phone.js`): 10 Indian digits, optionally after +91, 91 or a leading 0, or E.164 (+, 8–15 digits, no leading 0); anything else (00 prefixes, a + inside, wrong +91 length) is refused on every checkout action with "Please enter a valid phone number." (a new sentence: there was no phone error before). Each number has one form, so one `phone_hash`. Stored order phones stay as typed.
- **(Review fix 2) Delivery after the answer:** the code's message (or the capped path's same-cost write) runs in `after()`, carrying the store context; a failed delivery makes the challenge unmatchable. A `cod_otp_redact` job (one per store per 5-minute window, due after it) clears sent and expired code text on the jobs tick too; 0036 adds `notifications(type, status)`.
- **(Review fix 2) COD hidden up front** with "Cash on delivery isn't available right now" when it needs an SMS code and SMS can't be sent. Past the per-phone try cap the answer is "We can't send a code to this number right now. You can pay online instead.", which says nothing about earlier tries.
- **IP cap and `x-forwarded-for`:** the 10-per-IP cap keys on the leftmost `x-forwarded-for` (`lib/rate-limit.js`, shared code, unchanged here). That is safe only if the host overwrites the header. Owner check on a deployed preview: confirm Vercel replaces a client-sent `x-forwarded-for`; if not, the shared limiter must key on `x-real-ip` or Vercel's own header.
- **Client retry:** placeOrder now retries only on `IDEMPOTENCY_CONFLICT`, not on every 409, since the COD answers are 409s too.
- **Not built here:** "COD only in the base market" (decision 12) has no market to check until line 4 adds markets; line 4 adds the check to `termsFor`.
- Needs the design pass (`ui-designer`): the payment step (nudge, Save badge, the COD-unavailable note), `CodOtpDialog`, and the Settings → Checkout "Cash on delivery and paying online" card.

## 2026-11-26 Phase 8 line 3: saved addresses (on the owner's behalf)

- **Schema:** 0037 `customer_addresses` exactly as planned, with the one-time copy of each valid `customers.default_address` into a default row. The copy assumes the JSON has city, state and pincode keys (every row `updateCustomerProfile` wrote does); a hand-written row without them would fail the NOT NULL columns. `default_address` stays and is no longer read or written: the profile API and form keep name and phone only, and an `address` sent to `profile` is ignored.
- **Permissions:** no new action; addresses are the signed-in shopper's own, behind the `_customer` cookie on `/api/account`. Signed out gets 401 with no data (`view=addresses` only; the older views keep their `{authenticated:false}`); another shopper's id gets the same 404 as a missing one; writes share one limit of 30 per 10 minutes per client. Only the account route and page import the readers; `scripts/test-addresses.js` walks the admin, operator, shopper and app route tables' import graphs and fails if any other route reaches them.
- **`last_used_at` on order:** one call, `markOrderAddressUsed(contact, address)`, at the end of `createOrder` in `lib/orders.js` (new orders only), instead of the plan's client-sent `address_used` action. It reads the `_customer` cookie of the request itself (never the order or the body), stamps the matching saved address, returns nothing and never fails an order. No edit to `app/api/checkout` (line 2's).
- **Save on Continue** without touching `CheckoutFlow.js` (line 2's): the picker saves a new, valid, ticked address when the address step unmounts while the checkout is still on the page, so leaving the page saves nothing. The picker finds the shopper itself (`GET /api/account`, then `view=addresses` only when signed in, so a signed-out checkout logs no 401).
- **Rules:** at most 10; the first saved becomes the default, and deleting the default promotes the next in list order; two addresses that match on every field but the label (ignoring case and spacing) are one, so the same one isn't saved twice; the label is 30 characters or fewer; country is stored as `IN` until line 4.
- **Review fixes:** 0037 gains `address_key` (every field but the label, lower-cased and trimmed, the same string in SQL and JS) with a unique `(customer_id, address_key)` index, and its copy skips a `default_address` with no city, state or pincode. A save is one `INSERT … SELECT … WHERE count < 10 AND NOT EXISTS same key`, so parallel saves can't pass the cap or the duplicate check together; an edit into an address already saved is refused. Deleting the default promotes the next in the same batch. The picker keeps its Save tick and the id of the address it saved in `sessionStorage` per cart, so Edit → Continue keeps an untick and fixing a typo edits that row; a pincode alone (line 1's prefill) still counts as an empty form. `redactCustomer` skips only a missing table; any other error stops before the account row is deleted.
- The step-0 rendering stand-in in `scripts/test-copy.js` renders the picker as nothing (it can't run its hooks); its copy is still in the source scan and in `test-addresses`.

## 2026-11-26 Phase 8 India and global checkout plan (on the owner's behalf)

- **Schema:** four additive tenant migrations: 0036 `cod_otps` + `orders.payment_discount`, `cod_verified_at`; 0037 `customer_addresses` (copies each `default_address`); 0038 `bundles.starts_at`, `ends_at`; 0039 the order's market, rate and base-currency amounts. No platform migration.
- **Permissions:** no new action. Payment and market settings are `settings.write` (admin, owner); scheduling an offer or bundle is `offers.write`, which staff already hold (status quo, so staff can make a price go live without an admin; change it if you want).
- **Saved addresses** are shopper-only data: no console, operator or app route returns them. A shopper's own delete is a real delete; order snapshots keep their copy; privacy redaction deletes them.
- **Pincodes** come from the India Post directory (data.gov.in, GODL-India) as a bundled offline file read by one Node route. Downloading it is an owner step; until then unknown pins just let the shopper type city and state.
- **Delivery estimates** come only from the store's own dispatch and delivery-day settings; with none set, no estimate shows.
- **COD:** one server quote gives both totals and the prepaid nudge; every placing action recomputes. COD OTP codes are hashed, 5 minutes, 5 attempts, rate-limited, and bound to cart, phone and amount. SMS uses a stub outside production and is refused in production until a provider is chosen; email works now.
- **Multi-currency** uses founder-set fixed rates with rounding (not live FX, not per-country price lists); two engine runs per checkout (what the shopper pays, and the base amounts for Shopify and reports); only Razorpay-supported currencies, with the international-payments tick.
- **Collection offers** target a collection handle via synced membership; schedule windows are UTC with an inclusive start and exclusive end.

## 2026-11-26 Phase 7 line 2: search filters (on the owner's behalf)

- **Permissions:** none new. `/search` with filters is an anonymous read of this store's `products` (active only) and their published values (`display_type`, `display_vendor`, variants' `selected_options`); tags are never a facet. Support and operators see what a shopper sees.
- **Schema:** no migration. The Typesense collection gains `options` and `options_available` (string[] facets of `name:value`, name lowercased), `created_at` (int64, for Newest) and `price` becomes a facet (min/max stats). A full sync recreates the collection with them; until then the facet query fails and that request uses SQL (`search_facets_fallback`).
- **At most 6 selected groups** (type, brand and option names together) so one `multi_search` stays at 7 queries; extra option groups in the URL are dropped. Option groups shown stay at 6.
- **Price and "In stock" have no counts**; the price placeholders are the cheapest and dearest price in the current results. Price filters on `price_min`.
- **Filters without a query work** (`/search?type=Tee` lists every Tee); a bare `/search` still asks for 2 characters.
- **SQL facets in one statement:** results (a window `row_number`) and every count in one `UNION ALL` over two materialized CTEs, so the `json_each` over variants runs once. Measured at 5,000 products × 4 variants (local file db, best of 3): 113 ms with no filter, 110 ms with a query, 113 ms with seven filters (the two-statement first version took 261 ms with seven filters). Under the plan's 150 ms line, so no table.
- **The SQL option label** is the alphabetically first spelling of the name (`min(label)`); Typesense shows the lowercased name with a capital first letter.
- **Option names and values are normalised the way SQLite can repeat** (review fix): a fixed set of spaces (space, tab, newlines, no-break and ideographic space) trimmed and only A-Z lowercased, in JS (`optionName`, `optionText`: Typesense keys, the URL) and SQL alike. "ÉPAISSEUR" and " Épaisseur " are one group ("Épaisseur"); "épaisseur" in lower case would be a second one. Full Unicode case folding would need a SQL function libSQL's client doesn't offer.
- **Review fixes:** backslashes are stripped from filter values; a page past the end redirects to the last page; with six groups selected the rail hides groups with nothing selected and says "Remove a filter to filter by something else."; rail element ids come from the group's position.
- **Sort and price are GET forms** (sort submits on change with JavaScript, a Sort button without it); a facet value or chip is a plain link, so Back/Forward restore filters. Without JavaScript the phone shows the rail inline (a `<noscript>` copy) instead of the sheet.

## 2026-11-26 Phase 7 line 3: phone buy bar and cart nudges (on the owner's behalf)

- **No schema or permission change.** The nudges ride on the cart read; shoppers still read only the cart their cookie names.
- **Progress shape:** `progress: { nudges: [{ kind: "spend" | "tier" | "coupon", id, text, … }], unlocked: [{ id, label }] }`, at most two nudges in the order spend, tier, coupon. Bar positions are percentages, not threshold amounts.
- **Whole units (second review fix):** shoppers add whole units, and units of a tiered, BXGY or bundle product can be discounted past any fixed step (more units cross a higher tier or free more units). No amount is honest for every way to reach it, so on the **net** shipping basis the drawer promises free shipping only when the store has **no line offer at all** (any product added could be one an offer discounts; "no line offer touches the cart" isn't enough). The gross basis keeps the promise, since it reads only the subtotal. Gifts and a coupon's minimum read only the subtotal too: they are proved at the amount and at the point where the shopper's own exclusive code turns valid (that switches gifts off).
- **Coupon nudges only when the code is worth it:** a combinable code just needs its minimum reached. An exclusive code is nudged only when the store has no line offer and no gift offer (third review fix: the smallest whole-unit add can overshoot into a gift threshold the code switches off), and only when the total with it is below the total without it.
- **Cost:** a tier nudge is proved once per match profile (the set of line offers matching a line), not per line; 60 offers × 50 lines runs in about 5 ms (`test-offer-progress` asserts under 15 ms).
- **Pincode zones (review fix):** a store whose zones set their own free-shipping amount gets no free-shipping nudge or "Unlocked" tick in the drawer (it doesn't know the pincode), rather than "on most orders" wording. Zones that only change the rate keep it.
- **Coupon nudges name only the code the shopper entered** (codes are otherwise secret).
- **A gift not yet reached is named by the offer's stored gift title**; an unlocked gift by its line's (published) title. Resolving every offer's gift title would add a statement to every cart read (`test-effective-read` holds the read at three statements).
- **Tier nudges:** the nearest next tier per offer, proved on each matching line in turn; a line a higher-priority offer claims gets none. The tier's quantity counts every matching line, so a claimed line can make the nudge fail its proof and drop rather than over-promise.
- **Variant preselection stays** (the first in-stock variant is chosen on load, as before; the drills rely on it). "Choose size" names the first option group whose value doesn't fit the others (none chosen, or a pair that doesn't exist).
- **The buy bar is always in the page** (inert and hidden until shown) so focus can return to its button when the drawer closes; the drawer is inert while closed too.
- **The old free-shipping line under the drawer's totals moved** into the progress block (same GEN-03 rule: only with rates the store chose).
- **Page room for the bar** is the body's bottom padding below `lg` while a product page is open (set by `ProductPurchase`), not a CSS rule, so `app/globals.css` (line 1's) is untouched.

## 2026-11-26 Phase 7 line 1: flagship themes (on the owner's behalf)

- **Schema:** 0035 `theme_packages.source` as planned. Flagship rows are written with `uploaded_by = 'system:storeasy'` and show "Storeasy" as their maker. The storefront read and the theme pin probe the column with `hasColumns`, so a store one migration behind still renders (its packages count as uploads).
- **Permissions:** as planned, with no new action. A flagship is addressed by its slug on the existing `/api/admin/themes/[id]` route: GET (`storefront.read`) returns the newest version's data without installing anything; apply (`storefront.write`) runs `ensureFlagship` then `applyPackage`; archiving by slug or by row id answers 409 `STOREASY_THEME`. An upload whose id is a flagship slug answers 422 `RESERVED_ID`. A store B row id is still 404 on store A, because B never installed it.
- **Kill switch:** `ff_theme-packages` is now checked after the row read and only for `source = 'upload'`, so a live flagship keeps rendering and can still be applied.
- **Update:** a card offers "Update to <name> <version>" when the version in the draft (or live, when none is in the draft) is older than the newest data. Clicking it applies the newest version as a new draft row through the same dialog.
- **Heading font:** `heading_font` lives in `BRAND_TOKEN_KEYS` and stays out of `DEFAULT_BRAND`, so `validateBrand` returns it only when it was given and existing brands produce byte-identical CSS. `brandCssVars` adds `:root[data-kit]{--display-font:…}` after the `:root` block. "Theme's" in the studio and in DesignForm removes the key. It is part of `TOKEN_KEYS`, so the font alone can make "Reset" show.
- **Console fonts:** the console root layout now also loads `Fraunces.variable` (the file was already self-hosted), so the theme cards and the onboarding picker can show a real serif heading sample. Importing next/font in a client component would have broken the node render suites.
- **Onboarding:** `themeId` is sent only when a flagship is picked, or as null when the founder moves off a saved flagship ("Keep the simple look", which brings back the palette's built-in kit). A design on an uploaded theme is therefore never touched by a palette save. When a palette is chosen over a theme, only its three colours replace the theme's: the theme's shapes and heading font stay. The theme's layouts go into their drafts, but its home layout is not used. Open Store reads `themeLayouts` (layout docs with pending drafts while the draft names a flagship) and adds them to the first publish set, so they are listed with home.
- **Preview on a card** shows only while that theme is in the draft (the draft preview). A theme that isn't applied yet has no draft to preview, so "Use this theme" comes first.
- **Review fixes:** (1) Flagship copy makes no claims or service promises (no "tested", no best sellers, no delivery times, no free exchanges, delivery or guarantees). `test:flagship-themes` runs `scanDocumentText` on every home layout. (2) Every console read of `source` goes through `hasColumns`, and a store without 0035 treats every row as an upload. On such a store `ensureFlagship` answers 409 `NOT_READY` in plain words. (3) When an old upload holds a flagship's slug and version, the message now says plainly that the theme can't be installed and to contact Storeasy support. Installing under another slug would break "the slug is the flagship". Archiving doesn't help either, because the unique (slug, version) index covers archived rows. The case only arises for uploads made before Phase 7, since uploads with reserved ids are now refused.
- **Flagship content:** written in `lib/themes/flagships.js` by the line 1 builder, not split out to a separate Sonnet pass, because the shape and the readability checks had to be settled together.

## 2026-11-26 Phase 7 flagship themes and storefront UX plan (on the owner's behalf)

- **Schema:** tenant 0035 adds `theme_packages.source` (`upload` | `storeasy`). Only uploads count toward the 30 limit and obey the uploaded-themes kill switch.
- **Permissions:** no new action. Installing and applying a Storeasy theme needs `storefront.write` (not `themes.manage`); publish stays `storefront.publish`; Storeasy themes can't be archived and their slugs are reserved.
- **Search facets are anonymous reads** of this store's active products and their published values only; counts use the same filters as results; tags are never a facet (they are offer logic tags).
- **Offer nudges are server-only** inside the cart read, and each is checked against the offer engine before it shows; checkout still recomputes totals.
- **Five flagship themes** (Volt, Bloom, Loom, Harvest, Haven) are first-party `storeasy-theme/1` packages installed on first use with a deterministic id; a new version is a new row.
- **Heading font token** `heading_font: sans | serif` (Geist | Fraunces, already self-hosted); absent means the kit decides, so existing stores are unchanged. This is the font choice Phase 6 deferred.
- **Facets:** OR within a group, AND across; disjunctive counts; URL state with hard caps; the SQL fallback computes facets live with no new table.
- **No new offer type:** nudges cover quantity tiers, gift and free-shipping thresholds and coupon minimums. Spend-percent tiers would be a later line.
- **Sticky phone buy bar** is a Storeasy protected part (`data-protected="buy-bar"`), never themed.

## 2026-11-25 Owner decision: usage-saving build mode (from Phase 6 on)

- **Low-severity review findings** are fixed without a second reviewer pass; medium, high and security fixes are still re-read.
- **A fix that changes only drill files** reruns only that drill, not the whole verify; any app-code change still gets the full verify.
- **Sonnet builds simple lines** (storefront UX, docs, simpler first-party plugins such as reviews and Shiprocket); Opus keeps payments, OTP, subscriptions, permissions, security and hard UI.
- Unchanged: the full unit suite on every merge, a reviewer pass on every line, and the phase-end browser suite and least-trusted audit.

## 2026-11-25 Phase 6 line 1: drag-and-drop studio (on the owner's behalf)

- **Schema and permissions:** none. Handles, insert points and the keyboard hold follow `storefront.write` (`dragModel.canGrab`, the same check as `RoleGate`); Publish stays `storefront.publish`. Support's Space on a row only selects.
- **One store per document, kept open for the session:** `Studio.js` keeps every store it opened (still autosaving) when the founder switches documents, so undo reaches any document's step and Publish flushes them all. `studio.registerStore(store)` lets line 2's design store join; `studio.stores()` lists them.
- **Publish reads drafts after the flush:** the dialog flushes every open store, then lists `listDocuments` rows with `unpublishedChanges`; an open document's revision and draftHash come from its store, any other's from a fresh `getDocument`. The publishSet goes through an open store in the set (it holds its own autosave and marks itself published), else straight through the API. Outcomes reuse `publishModel.outcomeOf`.
- **"Changed in this session" / "Has other edits":** ticked rows are the touched documents that differ from live and read "Changed in this session"; every other draft reads "Has other edits".
- **A drop is op `move`:** `editorModel.treeChangeOps` treats `move` like moveUp/moveDown (a `moveSection` op, so it replays over a server rewrite) instead of replacing the whole list.
- **The held section previews without saving:** while a section is held (keyboard) or dragged (pointer) the frame gets `storeasy:order` for each spot; only the drop is a store edit, so one move is one undo step and one save. Cancel posts the original order.
- **Device widths stay in the preview's bar** (PreviewPane already has Phone / Tablet / Desktop) rather than a second set in the top bar.
- **Publish flushes the design store too:** `StudioTopBar.studioStores` adds line 2's `designStoreFor(studio)` to the studio's stores (one per id), so a touched `doc_design` is flushed, pre-ticked and sent with its fresh revision and draftHash. Undo: line 2's `model.onStep` applies design steps; `Studio.js` applies a step only to a store it holds, and applying the same `restoreOps` twice changes nothing.
- **Review fixes (line 1):** Publish sends the revision and draftHash each Other draft had when the dialog opened (read in `prepare()`), so a colleague's later save is a 409, never published unseen. doc_design has one store: opening Design reuses the Design tab's store (`storeToOpen` with `designStoreFor`); a doc_design store the studio made is flushed, then disposed, before the studio moves on, so the tab's own store reads the fresh revision. A 409 ends any hold or drag (the saved order back, focus on the row's select button, nothing sent). Undo of a step on a document that isn't open switches the studio to it (`undoPlan`).
- **The drill seeds through the documents API** (home with four rich text sections published with the design, an About draft) in stage `open`; the later line 1 stages import its helpers.

## 2026-11-25 Phase 6 line 2: design tokens in the studio (on the owner's behalf)

- **Schema and permissions:** none. Token edits are documents `saveDraft` on doc_design (`storefront.write`); support and operator support get a read-only store and disabled inputs. Two reads grew a field, both `storefront.read`: `GET /api/admin/themes/[id]` answers `tokens` (the base kit's brand under the package's tokens, exactly what an apply with its brand writes: Reset to the theme's), and `GET /api/admin/themes` `state` answers `liveBrand` and `liveTheme` (the readability check compares with what shoppers see, as the publish rule does).
- **One doc_design store at a time** (review fix): the Design tab's session (a WeakMap on the studio's model, so a tab switch keeps a pending save) waits until the studio has a store, shares it whenever its id is doc_design (an own store is flushed and disposed first), and re-checks on every `studio.store` change; a shared store the studio replaced is never edited again. The own store's save state and 409 (Load theirs / Keep mine) show in the rail through the editor's `StatusLine`. No local backup for an own store (the studio's tab storage isn't in the slot's prop); `beforeunload` still sends its save with keepalive. `model.close()` (Studio.js unmount) removes the listeners and flushes, then disposes, an own store. Line 1's Publish gets the store from `designStoreFor(studio)`.
- **Undo across stores:** `studioModel.onStep(docId, fn)` and `handles(docId)` (additive): doc_design steps are applied by the Design tab alone, writing back only the keys the step changed (`stepOps`: `settings.brand`, never a whole-body snapshot); Studio.js skips a document someone else handles.
- **Reload race:** every v2 `storeasy:ready` from the frame (each load) gets the current tokens posted again once doc_design is touched, so a reload from a section save before the design save lands still draws them; no extra reload is added.
- **showDesign:** `PreviewPane` takes `showDesign` (Studio passes `history.touched.includes("doc_design")`); it turns the session's "Show design changes" on once, without reloading (the frame already draws the tokens).
- **Shared controls:** `BrandColourInput` and `BrandStepSelect` were extracted from DesignForm's `BrandControl`, same markup plus a `data-token` mark; BrandControl renders them as before.
- **Readability in the rail** is `checkBrand` with the draft's kit, the package's surfaces (only for a design naming a package) and the live brand; a "Use <colour>" button only where `suggestFix` found one (a package surface has none).

## 2026-11-25 Phase 6 step 0: the studio contract (on the owner's behalf)

- **Schema and permissions:** none, as planned. The studio page gives `can = { write: storefront.write, publish: storefront.publish }`; without write the shell uses `readOnlyApi` and a read-only store, so support and operator support send no documents write. Publish shows only with write and publish (staff read "Ask an admin to publish.").
- **Slots are files, not props:** `Studio.js` renders `SectionsRail.js` (line 1), `StudioTopBar.js` (line 1) and `DesignRail.js` (line 2), each with one `studio` prop. The two lines replace their own files and rarely touch `Studio.js`, so their branches don't collide.
- **`tokensCss` is its own plain module** (`components/preview/tokens-css.js`, relative imports) so node suites import the exact function the frame runs; `PreviewBridge.js` passes it to the bridge with the layout's `look`.
- **Order keeps non-section nodes in place:** the listed sections take the slots the listed sections held (`style.order` on every child of their parent), so a wrapper or form between sections never jumps to the top; nested sections and other documents are untouched.
- **A writer's store with no home page goes to `/admin/editor`** (which runs the first-run generator) instead of the studio copying the generator; support still opens the studio.
- **The nav's Studio item lights only on `/admin/studio`:** the editor's own addresses (product and collection content, templates) no longer mark a nav item current; `activeItem` was left as it is rather than given an alias list.
- **Every token has a CSS variable** (`--accent-*`, `--background`, `--foreground`, `--brand-radius`, `--type-scale`, `--btn-radius`, `--section-pad-y`), so all seven draw instantly. The accent is `--accent-<step>` (no `--c-accent`).

## 2026-11-25 Phase 6 studio editor plan (on the owner's behalf)

- **Schema:** none. Studio state (which documents this session changed, the undo history) lives in the browser; tokens stay in `doc_design.settings.brand`.
- **Permissions:** no new action. The studio reuses `storefront.read`, `storefront.write` and `storefront.publish`, and writes only through `/api/admin/documents`. Operator support is read-only like support.
- **Uploaded themes: override, not fork.** A founder's tokens sit on top of the package's immutable surfaces, styles and templates; "Reset to the theme's" restores the package tokens. A fork would add a package row per tweak.
- **No new token keys:** "type" is `type_scale`, "spacing" is `section_spacing` plus radius and button shape. A heading-font choice is left to Phase 7 (flagship themes), because it changes `validateBrand` and every storefront render.
- **Native drag, no `@dnd-kit`:** one flat list, composition rules already in `treeModel.move`, and `@dnd-kit/react` is pre-1.0. Keyboard pick-up/move/drop and a live region are part of the line.
- **Instant preview:** reorder uses CSS `order` and tokens are computed inside the frame from a validated brand (never sent as CSS); the reload after each save is the truth.
- **The studio is a new route** (`/admin/studio`) composing the editor's parts; `/admin/editor` stays for product and collection content. The nav's `editor` item is relabelled "Studio" and keeps its id.
- **Publish** is one dialog over `publishSet` that pre-ticks only this session's changed documents (the Phase 5 rule).

## 2026-11-25 Phase 5 line 3: switching themes (on the owner's behalf)

- **Permissions:** "Use this theme" is `POST /api/admin/themes/[id] { apply }` on `storefront.write` (staff may draft; support and operator support 403); the same POST's `{ archive }` keeps `themes.manage`. The operation is parsed before the role check (400 for a malformed or double operation). Publish adds no route: the Themes page calls the existing documents `publishSet` (`storefront.publish`, release + `publish_log` + audit in one batch); staff see "Ask an admin to publish". A built-in look keeps using `POST /api/admin/theme` (it rebuilds `settings.theme`, so `package` is cleared).
- **Theme templates ride in the surface drafts (the template gap):** applying a package writes its `pdp`, `collection`, `header` and `footer` templates into `settings.template` of the `doc_product_layout`, `doc_collection_layout`, `doc_header` and `doc_footer` drafts (created when missing, each save at the revision it read), so they outrank older stored choices once published. Choosing a built-in look after an uploaded theme (in the draft or live) sets those four templates back to null; a store that never used a package keeps its own.
- **Publish asks which drafts go with the design (review fix):** Publish on the Themes page opens a confirm listing every other pending layout or home draft with a checkbox. A layout is ticked only when its sole change from live (or from the body it was created with) is `settings.template`; the home page only when the most recent look change was a theme apply that asked for its home layout and the home draft still has the hash that apply wrote (`homeDraftHash` in the `themes.apply` audit diff; any later edit unticks it). The documents `publishSet` carries exactly the design and the ticked drafts, each at the revision and draft hash shown, so an unrelated editor edit never goes live by default.
- **Rollback restores the previous theme, layouts included (review fixes):** only when a design publish changed `settings.theme.package` (the version it replaced and the one it put live name different packages, or one names none), the design row's Undo is run as the whole publish's undo (`undoSet`) over the design and the layout rows of that set that are still live at the version that publish put live; a layout published again since is left as it is and the answer says so ("… wasn't changed back, because it was published again after that."). Any other design publish keeps the design-only Undo, so a header menu published beside a colour change is never undone with it. The whole-publish Undo works as before.
- **A half-finished apply is audited** (`themes.apply` with `partial: true`, written in a `finally`; an audit failure there is logged and never hides the apply's own error), and a layout document made or changed by someone else meanwhile answers "Someone else changed your design just now…" (409). An archived layout document is skipped, not written, and the result says so ("Header layout is archived, so the theme's header wasn't applied."). Apply needs `revision` whenever a design exists (400 `REVISION_REQUIRED`).
- **Archived live theme:** the Themes page says "Your live theme was archived. Choose another before you publish design changes." (`state.liveArchived`).
- **The publish gate lives in `publish()`:** `themePackageBlockers` (kits.js, also part of `publishBlockers`) refuses a design naming a missing, archived or unreadable package (409 `THEME_NOT_PUBLISHABLE`, "This theme was archived. Choose another before publishing.") and runs `checkBrand` with the package's surfaces, reporting only pairs the design rule's own check (without surfaces) doesn't already report. It runs for every `doc_design` publish, so the editor and the Themes page share it; undo is not gated, so a rollback to an archived theme still renders.
- **Apply details:** settings.theme = `{ kit: base, version: base kit version, package, applied_at }`; "Also use its colours" (default on) writes `settings.brand` = base kit brand overlaid by the package tokens; "Also use its home layout" (default off) replaces the doc_home draft's sections with the package's (fresh section ids) and needs `confirmHome: true` when a home page exists (409 `HOME_CONFIRM_NEEDED`). A stale `revision` is 409 `DESIGN_CHANGED` "Someone else changed your design just now…". Archived or killed (`ff_theme-packages`) packages can't be applied (409). Audit `themes.apply` `{ package, withBrand, withHome, layouts }`.
- **Theme pin:** `config.theme_pin.version` stays the base kit's version (the operator screens read it), so the package's own version is `package_version`, beside `package` (the id), `slug` and `package_name`, read from the store's row when the pin is written. A built-in look's pin has no `package` key.
- **Preview** reuses the existing preview session (`create`, then `showDesign: on`), opened in a new tab; the session is reused while the Themes page stays open.
- **DesignForm** shows a package design as "Theme: Aurora 1.2.0 (uploaded). Change it on Themes" (name and version read from `GET /api/admin/themes/[id]`), with no look picker.
- **Line 1 kill switch:** the upload refusal reads `themePackagesOff()` and words from `THEMES_OFF_WORDS` (one import from `live-package.js`); `KILL_FLAG` stays exported as an alias.
- **Decided by:** Claude
- **Slice:** Phase 5 line 3

## 2026-11-25 Phase 5 line 1: theme upload (on the owner's behalf)

- **Permissions:** upload and archive check `themes.manage` before the body is read; list, detail and Download use `storefront.read` (support and operator support read, never write). The Upload and Archive controls are hidden (RoleGate `mode="hide"`), not disabled, for roles without `themes.manage`.
- **Upload body:** the POST body is the theme file's own text (no JSON wrapper), so the 256 KB cap applies to the file; it is checked on `Content-Length` and again while streaming.
- **Scanner normalising:** each key and string is matched in two forms, all whitespace stripped (catches `java\tscript:`) and whitespace collapsed to one space (so `<p onclick=` still shows its attribute boundary); both after entity decoding (repeated, for double encoding), NFKC and case folding, with controls, soft hyphens and zero-width and bidi marks removed.
- **Registry setting names:** a key directly under a home section's `settings` that the section's kind declares (rich_text's `html`) is not a data-only key; its value is still scanned. Everywhere else `html`, `css`, `script` … are refused.
- **Links (review fix):** a home section's link must be a page on the store (`isStorefrontHref`, as the founder's Publish requires); outside, `//host`, backslash and `data:` links are refused. Sections are checked in publish mode and the registry's sanitised settings are what is stored.
- **More refusals (review fix):** entities with any number of leading zeros, CSS escapes (`\75 rl(`), `<img`, `src=`, `srcdoc=` and `style=` are refused.
- **Cap (review fix):** the 30-package cap is one guarded `INSERT … SELECT … WHERE count < 30`, so concurrent uploads can't pass it. Re-uploading an archived version says it was archived.
- **Not atomic with the audit row:** the package row (store database) and its `themes.upload` / `themes.archive` audit row (control plane) are two databases, so they can't share a transaction; a failed audit write after a stored upload leaves the row without its audit entry (the same as every other merchant write through `lib/platform/audit.js`).
- **Role colours** in a style rule are resolved with `brandRoles(tokens, base kit)` overlaid by the package's own header and hero surfaces, then held to 4.5:1.
- **Archived rows keep their slug and version:** re-uploading an archived version is 409; raise the version.
- **Kill switch:** `ff_theme-packages` off refuses uploads (409); an unreadable control plane leaves uploads on (the `flagEnabled` fallback, as Phase 4's `isKilled`). Reads are not affected.
- **Decided by:** Claude
- **Slice:** Phase 5 line 1

## 2026-11-25 Phase 5 line 2: rendering an uploaded theme (on the owner's behalf)

- **No schema or permission change.** The storefront reads `theme_packages` by id inside the store's own database; the anonymous shopper only ever sees the package the published design names.
- **Kill switch fails open for rendering.** `ff_theme-packages` off renders the base kit, but when the flags can't be read the live package stays: it was checked at upload and publish, and a control-plane outage should not change a store's look. This differs from plugin blocks (fail closed), which are optional decoration. `themePackagesOff()` and `THEMES_OFF_WORDS` live in `lib/themes/live-package.js` for line 1's upload refusal.
- **Archived rows still render.** A row is immutable, so a published design naming an archived package keeps rendering it; only a missing, corrupt or turned-off package falls back to the base kit (slog `theme_package_missing` / `theme_packages_killed`).
- **The package's base kit sets `data-kit`.** `data-kit` is `<base>-<kit version>` from the row, not the design's `theme.kit`, so the surfaces a package lays over are always its own kit's.
- **Package surfaces are CSS variables under `:root[data-theme]`.** That selector is more specific than `[data-kit]`, so they override the kit block. Only `#rrggbb` values are used; any other value keeps the kit's colour. `kitSurfaces`, `brandRoles`, `pairMatrix`, `checkBrand` and `brandCssVars` take an optional `surfaces`, so accents are corrected against them.
- **Template precedence: entity, then founder family, then theme, then platform.** The family `template` setting of `doc_header`, `doc_footer`, `doc_product_layout` and `doc_collection_layout` now defaults to null (not chosen), as the per-entity overrides already did. A new document leaves the theme's template in force. The editor's layout select offers "Your theme's layout" (null). Values already stored stay founder choices; line 3's apply writes the theme's templates into those drafts.
- **One log line a request.** The whole package resolution (kill check, row read, logs) sits behind React `cache()`, so the layout and the template read share one answer.
- **Hooks are attributes placed after the existing ones.** `data-part` sits after `data-sec`, `data-doc` and the section attributes, so preview selectors keep working. The byte-baseline suites (`test-design-doc`, `test-sections-render`, `test-preview-frame`) compare markup with the inert `data-part` hooks stripped. The buy box gains one `<div data-protected="buy-box">` wrapper; the cart drawer, `CheckoutFlow` and the checkout page's empty states carry `data-protected` on their existing roots. There is no separate cart page.

## 2026-11-25 Phase 5 uploadable themes plan (on the owner's behalf)

- **Schema:** one additive tenant table `theme_packages` (migration 0034). Rows are immutable and archived, never deleted; slug + version is unique. No platform migration.
- **Permissions:** new `themes.manage` (owner, admin) for upload and archive. Reads reuse `storefront.read`, applying a theme to the draft reuses `storefront.write`, and going live reuses `storefront.publish`.
- **Live theme = `doc_design.settings.theme.package`:** switching is a draft plus the existing Publish, preview is the existing preview session, and history and rollback come from releases.
- **Format:** one JSON file `storeasy-theme/1`, 256 KB at most; no zip, no new dependency. The zip/`.stml` design in `lib/types/ecosystem.ts` is replaced.
- **Constrained CSS:** declarative `styles` rules over 15 allowlisted parts and allowlisted properties, compiled by Storeasy; a raw CSS key is refused.
- **Refusal, not sanitising:** unsafe packages are refused at upload with every issue's location in plain words.
- **No assets or external URLs in Phase 5 packages;** fonts come from the base kit only.
- **Templates** only choose among existing layout variants and registry sections, and rank below the founder's own choices.
- **Protected parts** (buy box, cart, checkout) carry `data-protected`, never `data-part`; themes reach them only through brand tokens.
- **Operator kill switch** `ff_theme-packages`: base kit renders and uploads are refused.
- **A theme's home layout is opt-in** at apply time and lands as a draft.

## 2026-11-25 Phase 4 least-trusted audit fixes (on the owner's behalf)

- **Kill switch for custom apps:** the flag key is `ff_plugin-custom-<hex>` (the route accepts it); delivery and fan-out check it too; first-party ids may not start with `custom-`.
- **No coupon codes to apps:** `coupon_code` is dropped from webhook payloads and v1 orders (the discount total stays), and a coupon's line in `applied_offers` says only "Coupon". Events stored before the fix keep their code until the 30-day prune; nothing is hosted, so this is accepted.
- **Support:** first-party handler errors are stored as fixed words (raw text to the log), and support sees fixed words for every delivery error.
- **Rate limits:** each app has one budget of 120 calls a minute across its tokens, beside the per-token one. v1 orders with an unknown status answer 400.
- **Tests:** the order slot's context is proven end to end on both order pages (only id, status, fulfilment status and created time).
- **Audit:** `docs/cms-reviews/PHASE-4-AUDIT.md`.
- **Decided by:** Claude
- **Slice:** Phase 4 audit

## 2026-11-25 Plugin blocks in storefront slots (on the owner's behalf)

- **Schema:** tenant migration `0031_plugin_placements.sql` (table `plugin_placements`), additive.
- **Rendering:** five slots (PDP under price, under Add to cart, below the fold; order status; above the footer), at most 3 Live blocks each (a fourth is refused on save). Blocks are Storeasy-owned server components (`badge_row`, `notice`) with props validated on save and at render; no plugin JavaScript, no `"use client"`, script, iframe or handlers (tested). The order slot gets only id, status, fulfilment status and created time, after the page's token or sign-in check.
- **Reads:** one query per request for a page's slots, with no cross-request cache: the tagged data cache didn't clear across runtimes (the drill caught a switched-off block still showing), and the measured cost is about 1 ms per PDP. The kill switch fails closed for rendering: if the flag can't be read, plugin blocks don't render. Installing creates each block Off; uninstalled installs hold no place.
- **API:** `/api/admin/apps/[id]/blocks` (renamed from the plan's `placements`, which the dead-code guard reserves as a retired word); the Live/Off control is a gated toggle button.
- **Decided by:** Claude
- **Slice:** Phase 4 line 2

## 2026-11-25 Read-only app tokens (on the owner's behalf)

- **Schema:** tenant migration `0033_plugin_tokens.sql`; platform `0019_audit_actor_index.sql`; both additive.
- **Tokens:** custom apps only; `sea_tok_<id>.<secret>`, stored as a SHA-256 hash compared in constant time, shown once; at most 5 active per app (counted inside the insert); 30/90/365-day expiry; uninstall revokes them. Effective scopes are the token's ∩ the app's current approval (narrowing is refused while the app's webhook events need that permission).
- **Gate:** `requireAppToken` on `/api/apps/v1/*` only (Bearer, GET, no CORS); admin routes ignore Bearer and v1 ignores cookies. Every call, including a revoked or expired token whose secret matches, is rate-limited first (120 a minute per token across addresses; per server instance without Upstash) and then audited with `audit({strict: true})`; no audit row means 503 and no data. Unknown tokens are logged and limited by address.
- **Data:** v1 orders are redacted as for support and cut to an allowlist (no customer fields, `cart_id` or `idempotency_key`); products and collections are live content only; offers are live offers only (enabled and in their dates), with allowlisted terms and no coupon codes.
- **Decided by:** Claude
- **Slice:** Phase 4 line 4

## 2026-11-25 Signed plugin webhooks through an outbox (on the owner's behalf)

- **Schema:** tenant migration `0032_plugin_webhooks.sql` (`plugin_endpoints`, `plugin_events`, `plugin_deliveries`; `secret_enc` nullable so uninstall can clear it), additive.
- **Custom apps:** per store, at most 10 (counted inside the insert), each with one HTTPS endpoint whose host is its egress allowlist; the `whsec_` secret is shown once, encrypted, rotated with a 24 h two-signature overlap, and cleared on uninstall. Support sees the endpoint as host only (hook URLs carry credentials in the path) and never a payload. No per-app kill switch for custom apps (operators kill first-party plugins).
- **Events and payloads:** `order.created` from `runOrderEffects`, `order.fulfilled` once from the projection; no customer field in any payload (owner: no `customers.read`).
- **Egress guard (security review):** `node:https` with a guarded lookup on every connection and `all: true`, a BlockList covering private, reserved, NAT64, 6to4, Teredo, SIIT and IPv4-mapped forms (embedded IPv4 checked), HTTPS on 443 only, no redirects, no IP literals, Shopify hosts refused, 5 s connect and 10 s total, a 4 KB read cap. The local-egress test flag works only under `NODE_ENV` test or development and never on Vercel.
- **Delivery and fairness:** Standard Webhooks v1 signing; 8 attempts over about 45 h; a row is claimed atomically before sending, and a runner that loses the claim requeues; deliveries are leased apart from other jobs (at most 12 a tick), 2 per app and 4 per store, within a 30 s budget that leaves long jobs about 20 s; never in shoppers' `after()` runs; held-back deliveries go to the back of the line. Endpoint failures never page operators; a 410 or 72 h of failures pauses the endpoint (audited, owners and admins emailed).
- **Decided by:** Claude
- **Slice:** Phase 4 line 3

## 2026-11-25 Installing first-party plugins (on the owner's behalf)

- **Schema:** tenant migration `0030_plugin_installs.sql`; uninstall archives the row and clears its encrypted secrets; one live install per plugin (partial unique index).
- **Permissions:** `apps.read` (every role), `apps.manage` (owner, admin); `APP_PERMISSIONS` in `authz.js` (named so the Shopify boundary's `*_SCOPES` rule stays intact). The admin approves exactly what the plugin asks for; if its permissions changed since the dialog opened, install is refused.
- **Secrets:** encrypted; responses show only "Saved"/"Not set"; audit rows count changed secret fields without naming them; errors never repeat a value. The set-secret names sit under a reserved settings key a client can't write.
- **Kill switch:** `ff_plugin-<id>`; install and turn-on fail closed when the flag can't be read ("Storeasy can't check this app right now"); a killed plugin shows "Not available right now" in Browse.
- **Catalog:** code (`lib/plugins/first-party/`), one real plugin (Trust badges); plugins get their own list setting kind. A save whose cache refresh fails still answers 200 (logged).
- **Decided by:** Claude
- **Slice:** Phase 4 line 1

## 2026-11-25 Phase 3 least-trusted audit fixes (on the owner's behalf)

- **Schema:** platform migration `0018_export_links.sql` (additive): one row per export link.
- **Export links:** single-use and valid for 15 minutes; the spend and its `tenant.export_downloaded` audit row are one write batch, so a download that can't be audited answers 503 and leaves the link usable. Expired rows are pruned after a day.
- **Errors:** every operator route answers through `lib/platform/operator-error.js`: library refusals (`refuse()`, 4xx) keep their words, anything else gets fixed words and is logged through `scrubSecrets` with the store's address and token. A static guard in `test-platform-permissions` forbids raw `String(e…)`/`e.message` in operator answers.
- **Other:** an incident with no public message keeps its title operator-only; signing out of `/platform` ends that operator's support sessions and unused entry tokens (only theirs); operator paging is clamped (limit 1–200, offset ≤ 1,000,000); the denied-caller tests include support sessions and support-entry tokens.
- **Follow-up (Later):** `isRefusal` recognises refusals by shape, so a `TursoApiError` with a 4xx status shows its (scrubbed) words to operators; give `refuse()` an explicit marker.
- **Audit:** `docs/cms-reviews/PHASE-3-AUDIT.md`.
- **Decided by:** Claude
- **Slice:** Phase 3 audit

## 2026-11-25 Phase 4 by midnight: 5 heavy slots and one design sweep (owner decision)

- Heavy commands ran in up to 5 machine-wide slots (was 3) until Phase 4 closed; reverted to 3 on 2026-11-25 after the Phase 4 full suite passed.
- Lines 2–4 skip the per-line design pass; one design sweep covers every Phase 4 screen before the phase-end full browser suite. The reviewer, the egress guard's security review, the unit suite, the build and each slice's own drill stay on every merge.
- Lines 2 and 3 start from line 1's core commit and line 4 from line 3's, instead of waiting for merges.
- **Decided by:** owner

## 2026-11-25 External app tokens: read-only, no customer data (owner decision)

- Per-store custom apps with read-only tokens (server to server, `/api/apps/v1/*`) are fine.
- `customers.read` is not offered in Phase 4: `APP_PERMISSIONS` is `storefront.read`, `offers.read`, `orders.read`. Order webhook payloads and `/api/apps/v1/orders` never carry customer names, emails, phones or addresses; orders are always redacted as for the support role.
- **Decided by:** owner

## 2026-11-25 Phase 4 shape: plugin system (on the owner's behalf)

- **Schema:** plugin state lives in each store's own database: tenant migrations 0030 (installs), 0031 (placements), 0032 (endpoints, events, deliveries), 0033 (tokens), all additive; platform 0019 adds an `audit_log(tenant_id, actor, at)` index. One install table for first-party plugins and custom apps; uninstall archives the row; one live install per plugin.
- **Permissions:** `apps.read` for every merchant role, `apps.manage` for owner and admin (install, on/off, uninstall, settings, placements, webhooks, custom apps, tokens); an app's call list needs `audit.read`. App scopes are a separate `APP_PERMISSIONS` table in `authz.js` with `<area>.<verb>` names, read-only in v1 (`storefront.read`, `offers.read`, `orders.read`; no `customers.read`, by the owner's decision); a call's scopes are the token's ∩ the app's current approval. Tokens are SHA-256-hashed 256-bit secrets, shown once, 90-day default expiry, valid only on `/api/apps/v1/*` (Bearer, GET, no CORS); every call is audited and fails closed.
- **Storefront:** installing changes nothing; each block's placement starts Off. Slots render Storeasy-owned server-component primitives with validated props only (no iframe or script kinds; `lib/types/ecosystem.ts` changes to match); five slots, at most 3 blocks each.
- **Webhooks:** an outbox in store-database rows delivered by the existing job queue (ids only in job payloads), Standard Webhooks v1 signing, 8 attempts over about 45 h, auto-pause after 72 h failing; endpoint failures never page operators. An SSRF guard on Node built-ins (HTTPS 443 only, no redirects, DNS-checked against private ranges) with a per-plugin host allowlist; Shopify hosts always refused. Events and deliveries are kept 30 days; the privacy erase redacts them.
- **Kill switch:** the existing feature flag `ff_plugin-<id>`. Phase 4 ships one real first-party plugin, Trust badges.
- **Order:** line 1 → lines 2 and 3 side by side → line 4. Plan: `docs/plans/phase-4.md`. Line 4: read-only tokens and no `customers.read` (owner, 2026-11-25).
- **Decided by:** Claude
- **Slice:** Phase 4 plan

## 2026-11-25 Time-boxed support access across hosts (on the owner's behalf)

- **Schema:** platform migration `0017_support_sessions.sql` adds `sessions.grant_id`, `sessions.entry_origin` and an index; additive. "Closed by whom" is read from `audit_log` (no new column on `support_grants`).
- **Entry (the one new credential path):** an operator signed in with an authenticator code mints a single-use, 60-second token bound to the grant and recording the console's origin; the store's `support-entry` route spends it with one conditional update (one winner under concurrency) and accepts only a form POST whose `Origin` matches. Bootstrap (setup password), merchant and support sessions can't mint. The token is never in a URL, log or audit row; the redirect uses `requestOrigin`. Operator pages' CSP allows `form-action` to any https origin (and `*.localhost` outside production) so the form can reach a store host; the rest of the app keeps `form-action 'self'`.
- **Session:** a host-only `__Host-support` cookie (Secure, HttpOnly, Lax, Path=/), valid only for the store's current open grant, ending on the next request when the grant is closed or expires or the operator is removed; Max-Age within the grant and a 12-hour cap. Read-only and redacted exactly like the `support` role on every admin route and page. It lifts the maintenance curtain only while its grant is open (no 15-minute `_mx` pass).
- **Merchants:** owners and admins end access (`team.manage`, which ends every open grant) and read its history (`audit.read`); support and staff can't. The banner and audit view name the operator, never the id or email (operator rows carry `actor: null`). Only owners and admins are emailed when access opens.
- **Decided by:** Claude
- **Slice:** Phase 3 line 5

## 2026-11-25 Old operator console and components/console removed (on the owner's behalf)

- **Scope:** `/platform/legacy`, `PlatformAdmin`, `TenantDetail` and the 11 old panels, all of `components/console/`, the `data-legacy` CSS, the nav's "Old console" and `GET /api/platform/tenants?legacy=1` (only the old console used it; it now returns the ordinary list) are deleted. No table dropped, no migration. `useToast` stays in `components/kit/toast.js` (no sonner). The console body uses the shadcn tokens.
- **Closes:** the known gaps recorded for lines 2 and 4 (the old console's reasonless suspend and its flags cohort field) are gone with the screens.
- **Guards:** `test:no-legacy-ui` scans every tracked source file with no exemptions and checks each deleted operator file stays gone; the full operator nav order is pinned again in `test-platform-shell` and the `platform-shell` drill (line 5 adds Support access at the end when it merges). `ALL` gains the operator drills.
- **CLAUDE.md:** the folder layout no longer names `components/console/` (consoles are `components/ui/` plus `components/kit/`).
- **Decided by:** Claude
- **Slice:** Phase 3 line 7

## 2026-11-25 Operator store lifecycle and secrets (on the owner's behalf)

- **Schema:** none. New audit actions `tenant.maintenance`, `tenant.secrets_rotate`, `tenant.export`, `tenant.offboard`; new mail kinds `store_suspended`, `store_resumed`.
- **Permissions and data:** every action uses `requireOperator` and audits with `operatorActor`; no secret value in any audit row, log, error or mail. Suspend/resume needs a 5-character reason (kept in the audit log, never in the owner's email); doing either twice is 409. Offboard checks the typed store id on the server; an unknown store is 404 first.
- **Rotation:** only keys Storeasy holds: the order-link key and the store console password (the latter only while the store has no members, 409 otherwise). Merchant and Shopify keys are listed by name, never rotated or read. The order-link key also signs shopper sessions, sign-in codes, preview links and maintenance passes, so rotating it signs shoppers out; the dialog lists every effect and the 30-second cross-server cache. A new password is shown once.
- **Suspended stores:** the storefront and checkout close (503 `TENANT_SUSPENDED`), the merchant console closes on its next request. Their jobs wait 15 minutes at a time keeping attempts and place in line, are made due at once on resume, and dead-letter after 7 days (the worker re-reads the store fresh first, so a resumed store's jobs never die; a dead `webhook_apply` marks its receipt dead).
- **Known gap (until line 7):** suspend in the old console (`/platform/legacy`) sends no reason and is now refused.
- **Also fixed:** the incidents timeline breaks same-millisecond ties by insertion order.
- **Decided by:** Claude
- **Slice:** Phase 3 line 2

## 2026-11-25 Operator billing on the new UI (on the owner's behalf)

- **Schema:** platform migration `0016_subscription_changes.sql` adds `replaced_by`, `cancel_state` and `cancel_error` and a unique partial index allowing one current subscription per store. Its backfill keeps a paid-up row over an unpaid one (then the newest) and marks other live duplicates replaced and ended; nothing is deleted. Line 5 takes 0017.
- **Plan changes:** ending every live row and inserting the new one is one batch; a losing concurrent change gets 409 and its new Razorpay subscription is cancelled at once, or kept as a replaced row with `cancel_state='failed'` so the exception queue shows it and the next change retries. A paid provider subscription is cancelled at cycle end by default (`cancel_at_cycle_end`); one the founder never paid for is cancelled now. `subscriptionFor` prefers the current (not replaced) row.
- **Features and MRR** come from the subscription that is paid up or within a charged period (plus grace), never from an `authenticated` or `created` row: an unpaid upgrade unlocks nothing, a paid-to-free downgrade keeps the paid plan until the cycle ends.
- **Permissions and data:** every route uses `requireOperator` and audits with `operatorActor`; failed starts and cancels are audited too (`billing.start_failed`, `billing.cancel_failed`), on the merchant path as well. Operator reasons and Razorpay error text are operator-only: kept under `operator_only` in audit rows (the merchant Audit log drops it), never in the merchant billing API's answers (`/api/admin/billing` answers carry only plan, status, link and `previousEnded`), and the override reason is no longer shown to merchants. The founder's payment link is shown once and never listed.
- **Grace:** 1–30 days with a reason, only on the store's newest subscription in a halted, cancelled or expired state.
- **Money:** paise and rupees convert in one place (`lib/platform/billing-money.js`), integer arithmetic. Costs moved into Billing.
- **Not verified:** the Razorpay cancel API against a real account (MANUAL-CHECKS).
- **Decided by:** Claude
- **Slice:** Phase 3 line 3

## 2026-11-25 Phase 2 least-trusted audit fixes (on the owner's behalf)

- **Permissions:** support gets fixed plain words for a failed Shopify push ("Shopify refused this order. An owner or admin can see why."), never the raw text, in the order API, list, page and timeline (`redactOrderForRole`). Shopper free-text return reasons count as customer details and are hidden from support; the merchant's own decision note is hidden too, for consistency. Seven pages gained a `roleAllows` gate matching their action (analytics, offers, bundles, orders and their detail pages), with a source guard that every non-`storefront.read` page has one; no role loses access today. Inviting an existing member at or above the role is 409 `ALREADY_MEMBER` (only after the `team.manage` check), with no row or mail.
- **Tests:** support's order counts are 0 for a contact-detail search; the support-read sweep probes Phase 2's new views with fixture ids; the audit log's filters are pinned to the store (mutation-checked).
- **Audit:** `docs/cms-reviews/PHASE-2-AUDIT.md`.
- **Decided by:** Claude
- **Slice:** Phase 2 audit

## 2026-11-25 Operator stores list and store page (on the owner's behalf)

- **Permissions and data:** `GET /api/platform/tenants` (and `?legacy=1`, `?health=`) and `GET tenants/[id]` go through `requireOperator`. No `db_url`, database token, secret value or password hash leaves the server in any mode (canary-tested); secrets appear by name only. `scrubSecrets` now strips any `libsql://`, `file:` or Turso https address, and run, sync and overview errors are scrubbed with the store's own address.
- **Health:** a `SELECT 1` probe with a 5-second limit per store; a failed, slow or missing-file store is never reachable or healthy. The overview runs at most 10 stores at once with a ~15-second overall deadline; a store not done in time is unreachable, never zero revenue. `?health=` takes at most 50 valid ids.
- **"Needs attention"** uses control-plane facts only (Shopify uninstalled, onboarding problem, open incident, lapsed subscription); live health reasons aren't stored.
- **Money:** fleet revenue and MRR are shown in INR (plan prices are paise); mixed currencies aren't handled.
- **Old console:** moved unchanged to `/platform/legacy` (nav "Old console", before Operations) until line 7.
- **Also fixed:** flag history breaks same-millisecond ties by insertion order (it flaked under load).
- **Decided by:** Claude
- **Slice:** Phase 3 line 1

## 2026-11-25 Operator flags and incidents on the new UI (on the owner's behalf)

- **Schema:** none; the existing `incidents` and `feature_flags` tables.
- **Permissions and data:** every route uses `requireOperator`, and every write is audited with `operatorActor`. An incident's internal note never reaches an audit row, a merchant notice, the merchant Audit log or an error (canary-tested); a note edit is recorded as `incident.update` with `{note_edited: true}`. Merchants (support included) see only the public title and message, for their own store or platform-wide. Incident rows use `incident.open|update|resolve` with the store as `tenant_id`; flag rows use `flags.*`.
- **Integrity:** a flag edit keeps the stored per-store overrides; each override is one `json_set`/`json_remove` UPDATE. Resolve and update only change an open incident (409 otherwise, one audit row for the winner). Create on an existing key is 409. A flag body without `create` still upserts (operator-only, audited; the old panel and CLIs rely on it).
- **Kill switches:** a key in `FLAG_FALLBACKS` (`ff_checkout`, `ff_self-signup`) can't be given an expiry (422 in plain words), so checkout can never switch itself off. Deleting a flag falls back to the code's default, which the delete dialog names.
- **Known gap (until Phase 3 line 7):** in the old console's flags panel, editing an existing flag's cohort field no longer changes its overrides though it reports ok; use `/platform/flags`.
- **Decided by:** Claude
- **Slice:** Phase 3 line 4

## 2026-11-25 Operator operations on the new UI (on the owner's behalf)

- **Schema:** none. A discarded dead job gets a new `discarded` status (a dead webhook goes to the existing `ignored`). Only an explicit retry revives it (`makeJobDue(id, { revive: true })` from the founder's or operator's Try again / Resume, or `runNow`); polls, status reads and the tick never do. Discarded jobs are pruned on the dead-letter schedule.
- **Permissions and data:** every route uses `requireOperator`, and every write is audited with `operatorActor`. Privacy and provisioning answers use allowlisted fields: no shopper email, phone, customer id or shop domain, no run settings or database address. Run errors are scrubbed of the store's database address. A resumed run's console password is shown once. Erasure refuses a request with no store (so it never runs against the default database), and the operator types the store's name to confirm; it is audited as `privacy.redact` with counts only.
- **Case studies:** Archive takes a study off `/customers` and keeps it as a draft. Delete stays (control-plane rows, not CMS documents), behind a confirmation, and is audited with what was removed.
- **Decided by:** Claude
- **Slice:** Phase 3 line 6

## 2026-11-25 Old merchant console screens removed (on the owner's behalf)

- **Scope:** the 18 old `components/admin/*` screens, `lib/admin/new-ui-routes.js` and `AdminShell`'s legacy branch, and the merchant-only console parts (`PageHeader`, `Tabs`, `charts`) are deleted. `components/console/*` and the `data-legacy` CSS stay for the operator console until Phase 3 line 7. `Toast` moved to `components/kit/toast.js`. `test:no-legacy-ui` follows every merchant route's imports and fails on an old part or a `data-legacy` wrapper; its four operator rows say "removed by Phase 3 line 7".
- **Sign-in:** login, reset and accept-invite use the operator sign-in's lockup and card (`components/admin/auth/AuthFrame.js`), with every request and check unchanged; `/signup` keeps its 640px column. Error fallbacks are plain sentences without status codes.
- **Kept, not migrated:** `fields/parts.js` (built on `components/ui`, ~100 call sites); migrate it later if it gets in the way.
- **Tests:** suites that only drove deleted screens were removed; their rules are covered by the new screens' suites. "Keep these rates" got a rendered test, with staff and support never getting a live button.
- **Decided by:** Claude
- **Slice:** Phase 2 line 11

## 2026-11-25 Operator guard, route harness, shell and sign-in (on the owner's behalf)

- **Permissions:** `requireOperator` (`lib/platform/require-operator.js`) gates all 18 operator routes, with the origin check before auth on every write; exempt are login and logout (origin-checked), the billing webhook (signature) and the export link GET (its signed token). Bootstrap ends when one active operator exists and denies on a failed lookup. `scripts/test-platform-permissions.js` calls 58 rows as 10 callers and searches every denied answer for store ids, names, `db_url` and the operator's email; a route with no row fails it.
- **Fail closed:** export links throw without `PLATFORM_SECRET` (no `"dev-only"` fallback); the open GET answers 503.
- **Audit:** every operator write records the real operator through `operatorActor()`, so a setup-password caller is recorded as `bootstrap`; `plan_version`, job and inbox replays and the queue tick now write audit rows.
- **Sign-in:** "Not configured" shows only when there is no setup password and no active operator; the drill types a real authenticator code. The old `/platform` console sits inside the new shell until line 1.
- **Decided by:** Claude
- **Slice:** Phase 3 line 0

## 2026-11-25 Faster build: fewer repeated checks (owner decision)

- Builders run only their own unit suite (and lint), no browser drills; the session's one `steelthread-verify` before merge is the proof.
- Each merge runs the full unit suite, the fresh-database migrations, the build and only that slice's own browser drill. `drill:shell` and the other shared drills move to the once-per-phase full browser suite, unless the slice changes the shell or a shared drill helper.
- Kept on every slice: the design pass, the reviewer, the unit suite and the build. One branch per merge check.
- **Decided by:** owner

## 2026-11-25 Phase 3 shape: operator console on shadcn (on the owner's behalf)

- **Schema:** two additive platform migrations: `0016_subscription_changes.sql` (line 3, one live subscription per store; renumbered from the plan when line 3 needed it first) and `0017_support_sessions.sql` (line 5, `sessions.grant_id` and its index). Tenant migrations stay at 0029.
- **Permissions:** no operator roles; every operator (and bootstrap while none exists) may take every operator action; a read-only operator role goes under Later. The least-trusted callers are the signed-out visitor and a merchant session. One guard, `requireOperator`, on every operator route with the origin check on every write (fixes `billing`, `costs` and `flags`, which skipped it); audit rows name the real operator, not `"operator"`. `GET /api/platform/tenants` stops sending `db_url` to the browser.
- **Support access:** entry across hosts uses a single-use 60-second entry token and a host-only `_support` session tied to the grant; bootstrap cannot enter. Owners and admins can end it (`team.manage`) and read its history (`audit.read`); the banner names the operator.
- **Scope:** secret rotation covers only keys Storeasy holds (order-link key, store console password). Incidents keep history in `audit_log` (`incident.*`), never the internal note's text. Costs move into Billing. Two new lines: 6 (queues, provisioning, privacy, themes, case studies) and 7 (remove the old operator console and `components/console/`); the old console lives at `/platform/legacy` until line 7. Billing cancels a paid Razorpay subscription at cycle end by default.
- **Order:** line 0 (guard, platform route harness, operator shell, sign-in with a real TOTP drill) → lines 1, 3, 4, 6 side by side → 2 and 5 → 7. Plan: `docs/plans/phase-3.md`.
- **Decided by:** Claude
- **Slice:** Phase 3 plan

## 2026-11-25 The editor and Publishing on the new UI (on the owner's behalf)

- **Permissions:** support's editor store is read-only: every write op (saveDraft and its keepalive, discard, restore, undo, take offline, publish, publishSet, archive, create, keep-live/keep-earlier, backups) returns `READ_ONLY` in the browser, and `DocumentEditor`'s direct calls go through one read-only guard; the server's 403s stay the real gate. Staff and support see the publish reason, never a publish/undo/take-offline button; support gets no Restore. The first-store generator runs only with `can.write`. `READ_POSTS` rows may list allowed body `ops` (document reads only); the shared matcher lives in `scripts/support/read-post-match.js` and is tested on real bodies: a body rule (Test, not Revoke) and ops both hold, and a server-log line counts as a read only on a 2xx.
- **Templates:** "Insert into a page" reads the target draft and saves on its revision; sections over a kind's per-page limit or outside its allowed place are left out with words (the server refuses a second hero with 422); a revision conflict offers a reload.
- **UI:** one editor route, full-bleed; panes rebalanced so the preview is useful at 1280 (a tablet frame wider than the pane is scaled to fit, with the scale shown); the publish panel opens over the panes; Take offline confirms in place. `fields/parts.js` keeps the old part names on `components/ui` for ~100 call sites (line 11 decides whether it stays). `rounded-card` is the console's card radius (the test no longer bans it).
- **Decided by:** Claude
- **Slice:** Phase 2 line 6

## 2026-11-25 Settings, integrations and billing on the new UI (on the owner's behalf)

- **Permissions:** no new actions. Staff and support get only a no-access page on every settings tab, integrations and billing, with no settings data (`test-support-reads` S2, Team included). The support-access banner is shown only to signed-in members. Secrets are write-only: only `has_*` flags reach pages, answers or audit; an empty secret field keeps the stored one. The integrations Test is the only non-GET read, matched on its body (`action: "test"`), so Revoke never passes.
- **Integrity:** `patchTenant` writes each config key (and each `site` key) on its own with `json_set`, and secrets only if unchanged since read (retried otherwise), so two tabs saving at once both stick; Details sends only changed fields. The audit route returns only redacted `changes` (no raw `diff`), with filters and a tie-safe cursor; who-did-it labels come from one batched read. Founder-facing words never name env vars.
- **UI:** settings are sub-pages from `lib/admin/settings-sections.js`, each saving only its own section; old `#hash` links redirect. `components/ui/alert.js` was hand-written to the README's rules.
- **Decided by:** Claude
- **Slice:** Phase 2 line 7

## 2026-11-25 Quizzes on the new UI (on the owner's behalf)

- **Permissions:** every quiz write needs `storefront.write`; turning a quiz on, or saving or deleting one that is on, also needs `storefront.publish` (checked before validation, and enforced in the write itself: without publish a save or delete only changes a quiz that is still off). New quizzes start off, and `upsertQuiz` defaults to off. An off quiz, or another store's slug, is 404 to shoppers.
- **Integrity:** delete is one guarded statement that refuses while a published page or an unarchived draft links `/quiz/<slug>` (409 `QUIZ_IN_USE` with page names); the slug is locked after create. Known limit: an Undo or restore of an older page version can bring back a link to a deleted quiz, since usage reads only the live version and current draft.
- **Shared rules:** `validateQuiz` and `scoreQuiz` live in `lib/quiz-rules.js` (Edge-safe), used by the editor, the API and the store. The catalog page's quiz tray is gone.
- **Decided by:** Claude
- **Slice:** Phase 2 line 10

## 2026-11-25 Analytics, experiments, insights and automations on the new UI (on the owner's behalf)

- **Permissions:** starting or resuming an experiment needs `storefront.publish` (staff lose this; drafting, pausing and completing stay `storefront.write`); a start that changes nothing isn't audited again. Automations are owner/admin only; retries, the kill switch and insights dismiss/restore now write audit rows; a dry run with automations off stores nothing. Support's analytics carry aggregates only.
- **Integrity:** CSV exports neutralise cells that start with `=`, `+`, `-`, `@`, tab or carriage return (shopper-typed search terms could run as spreadsheet formulas). Experiment weights summing to 100 is enforced in the form, not the server, so older experiments aren't rejected; a running experiment hides per-variant rates. Insights never call an AI provider without a key (Generate answers 503 and stores nothing).
- **Left as found:** `lib/ai/insights.js` hard-codes its model id; recorded under Later.
- **Decided by:** Claude
- **Slice:** Phase 2 line 9

## 2026-11-25 Team on the new UI and the ownership fixes (on the owner's behalf)

- **Permissions (bugs fixed):** a role change, removal or transfer on someone who isn't a member answers 404 and writes nothing (before, a role change added any platform user to the store). The last-owner guard and "an admin can't touch an owner" are part of the same statement that writes (`setMemberRole`, `removeMembership`), so concurrent changes can't leave a store with no owner or let an admin demote someone who just became owner. Creating or revoking an owner invite needs `team.owner`. Nobody can remove themselves.
- **Transfer (owner only):** one batch makes the target owner, the caller admin, and expires both people's pending invites; the server checks the typed store name (case and spaces folded; a store with no name asks for its id). The invite rules from the Phase 1 audit are unchanged.
- **Mail:** invite emails go through `sendPlatformMail` only when mail is set up; otherwise the screen says nothing was sent and shows the one-time link. No log line or mail row carries the token.
- **Decided by:** Claude
- **Slice:** Phase 2 line 8

## 2026-11-25 Shell drill: what counts as support writing (on the owner's behalf)

- **Decision:** a support pass counts writes until a new document loads (an init script marks each document's first request), so a `pushState` round trip or a write still in flight is caught; a Next `<Link>` soft navigation hands later writes to the destination page. The pass waits until nothing is pending and the server log stops growing, and must find its own `GET` line in the Next log (the drill refuses to start without `DRILL_LOG_DIR`); `sendBeacon` and keepalive-on-`pagehide`, which Playwright never sees, are caught from that log. `READ_POSTS` rows need a reason, a non-GET method and a path other than the page, and `page` may be a route pattern. Known limit: a raw `pushState` that stays on another path is treated like a soft navigation; a mark moved within one file keeps its count.
- **Decided by:** Claude
- **Slice:** fix outside the feature list (Phase 2)

## 2026-11-25 Editor: archive stays terminal; saved templates stay read-only (on the owner's behalf)

- **Decision:** the editor rebuild (Phase 2 line 6) does not add "bring back an archived page" or "rename/delete a saved template", though the line 6 plan listed them. Archive is terminal by design (no code sets `documents.archived_at` back to NULL, a grep test guards it, and the publish and slug rules rely on it); archived pages are listed read-only, and "make a new page from this one" is the way back. Saved templates live in the retired `cms_templates` table, which only read-only helpers may name; the new templates screen lists them and inserts their sections into a page through `saveDraft`. Both are recorded under Later for a line with its own design.
- **Why:** the plan item contradicted two earlier decisions; reversing either needs its own plan (slug release, publish state, a new templates store).
- **Decided by:** Claude
- **Slice:** Phase 2 line 6

## 2026-11-25 Catalog on the new UI (on the owner's behalf)

- **Permissions:** browse, sheets and collections are `storefront.read`; "Sync from Shopify" is `RoleGate`d on `sync.run` (and disabled for everyone on a store not linked to Shopify); support gets "View content" (the editor's read-only path) and no editor-list link; another store's gid answers 404 with nothing about it. The quiz tray stays an old-screen tray for writers only, allowed by the shell drill only on `/admin/catalog`, only for `storefront.write`, exactly one.
- **Reads:** `listProductContent` gained `available`, `withTotal`, an `edited` filter (still refused by the editor's API) and `pageFacts` (one query for a page's price, stock, type and content state); the editor's answer and the old `GET /api/admin/catalog` are unchanged. A new `?view=product&id=` serves the sheet.
- **Bundles:** they left the catalog; `BUNDLES_HREF` is `/admin/bundles` and the editor's bundle words point there; `drill:p5` works on the bundles pages.
- **Decided by:** Claude
- **Slice:** Phase 2 line 3

## 2026-11-25 Orders on the new UI (on the owner's behalf)

- **Schema:** tenant 0029 adds two orders indexes only. The list cursor is `(created_at, id)` (base64url); a plain ISO `before` still works and an unreadable one returns the first page. New order ids carry 64 random bits (`PREFIX-` + 16 hex, 20 characters, inside Shopify's tag limit); old ids stay valid.
- **Permissions:** push, reconcile and cancel are `RoleGate`d (`orders.push`, `orders.cancel`), so staff and support no longer see them; staff still decide returns. An unknown order (another store's included) answers 404 for GET, push, reconcile and cancel with no audit row; a non-database failure answers 502 in plain words with the raw error only in the server log. Cancelling a captured payment needs a Razorpay refund id of the form `rfnd_…`, checked on the server.
- **Search:** "Shopify order number" matches the numeric Shopify order id the console shows; the `#1001` name is not stored and no column was added. Times show in the store's timezone.
- **Decided by:** Claude
- **Slice:** Phase 2 line 2

## 2026-11-25 Phase 2 lines 6–11: shape of the rest (on the owner's behalf)

- **Schema:** no migrations in lines 6–11 (next free numbers stay tenant 0030, platform 0016).
- **Permissions:** team hardening in line 8 — the last-owner guard becomes one conditional statement, `role` on a non-member is a 404 (today it adds any platform user to the store), ownership `transfer` is owner-only and one batch, revoking an owner invite needs `team.owner`. Going live needs `storefront.publish`: starting an experiment, and turning a quiz on (or editing or deleting one that is on); staff can still draft, pause and complete. The support-access banner is shown only to signed-in members (line 7). `READ_POSTS` rows may list allowed body `ops`, so the editor's document reads are exempt but `saveDraft` never is.
- **Scope:** routes no line named are assigned — integrations and billing to line 7, insights to line 9, editor templates and the Publishing page to line 6, sign-in and invite pages to line 11. Settings become sub-pages saving only their own section; old `#hash` links redirect. Quizzes get their own pages under Catalog with a locked slug, and delete is refused while a page uses one. New shadcn parts `toggle-group`, `scroll-area`, `collapsible`, `alert` on the existing `radix-ui`.
- **Why:** Phase 2 plan, lines 6–11 (`docs/plans/phase-2.md`).
- **Decided by:** Claude
- **Slice:** Phase 2

## 2026-11-25 Media library on the new UI (on the owner's behalf)

- **Permissions and integrity:** no schema change; the library is a GET view mode. Support's write controls are hidden (non-button sections by `roleAllows`, buttons by `RoleGate`); "Where it's used" (`PUT /api/admin/media`, `storefront.read`, writes nothing, tested) is the media `READ_POSTS` row. A delete or alt edit on an id the store doesn't have (another store's included) answers 404 `MEDIA_NOT_FOUND` with no log line or audit row; before, a delete of nothing reported success and wrote a false audit row. There is no force delete in the new UI.
- **UI:** type and sort are native selects (no Radix portal or focus guards); uploads go one at a time so a duplicate inside one batch is caught as "reused"; Copy URL confirms in a line of text, not a toast (the toast's Dismiss counted as a stray support control).
- **Decided by:** Claude
- **Slice:** Phase 2 line 5

## 2026-11-25 Offers and bundles on the new UI (on the owner's behalf)

- **Permissions:** no new actions; support gets the four pages read-only (`canWrite:false`), and opening `offers/new` or `bundles/new` as support goes back to the list. "Try it" (`POST /api/admin/offers/simulate`, `offers.read`, writes nothing, tested) is the one non-GET read, listed in `READ_POSTS`; its page key `/admin/offers/[id]` doesn't match real URLs yet, so the shell-drill follow-up adds pattern matching. A bundle's own offer has no switch for any role.
- **Data rules:** schedules use the store timezone; an invalid saved zone falls back to Asia/Kolkata and Settings refuses unknown zones; a time skipped by DST moves forward, a repeated one takes the earlier instant. Gift and code offers say "counts the whole cart". The picker ignores Enter while results are stale.
- **UI:** bundles live at `/admin/bundles` under Growth; new shared parts `ConfirmAction` (confirm dialog and unsaved-changes guard) and `BundleCheck`.
- **Decided by:** Claude
- **Slice:** Phase 2 line 4

## 2026-11-25 Dashboard details and the shell drill's role (on the owner's behalf)

- **Permissions:** the dashboard shows the shop domain only with `settings.read`; "Run again" is `RoleGate`d on `sync.run` (staff and support see it disabled with the reason); "Reconnect Shopify" needs `settings.write`. Queue counts are real `COUNT`s, never a capped list; a part the server can't read says "Couldn't check".
- **Shell drill:** it counts every non-GET request in the browser context (pages, workers, popups) while support is on a page, with the harness's own request log as a second check; Next's `/__nextjs_*` dev posts are skipped only when the HMR socket is open; Radix's empty focus guards are not controls. Three rarer escapes (a `pushState` round trip, a request still in flight when the window closes, `sendBeacon`/keepalive on `pagehide`) and a guard against `READ_POSTS` rows naming the page itself go to a follow-up, not a merge blocker: the drill is a second line behind server-side permissions, which `test:permissions` proves for every route and role.
- **Decided by:** Claude
- **Slice:** Phase 2 line 1

## 2026-11-25 Self-hosted fonts (on the owner's behalf)

- **Decision:** the storefront and consoles load Geist, Geist Mono and Fraunces from `app/fonts/` via `next/font/local` (latin, preloaded) plus `fonts.css` for the other subsets and Google's fallback metrics; the files are the exact ones `next/font/google` served. `test:fonts` bans `next/font/google` and Google Fonts URLs; `pnpm build` runs `check-built-fonts.js`, which fails if a built `--font-*` family isn't declared or has no face covering ₹. The CSP no longer allows Google Fonts hosts. Accepted change: the mono family is named `GeistMono` (Turbopack names a local family after its binding); same file and glyphs. The drill runner's font retry is gone.
- **Why:** Turbopack's `next/font/google` failed a build now and then under load, at boot and on later route compiles, making every page 500.
- **Owner follow-up:** add the OFL texts before hosting.
- **Decided by:** Claude
- **Slice:** fix outside the feature list

## 2026-11-25 Phase 2 merchant console: shape of the rebuild (on the owner's behalf)

- **Schema:** tenant 0029 adds two orders indexes (`created_at, id` and `status, created_at, id`), nothing destructive; the orders cursor becomes `(created_at, id)` (old `before=<iso>` still accepted). New order ids carry 64 random bits (`PREFIX-` + 16 hex); old ids are never rewritten.
- **Permissions:** no new actions or routes in lines 1–5 (lines 3 and 5 add GET query modes, old answers unchanged). Push and reconcile buttons need `orders.push`, cancel needs `orders.cancel` (staff and support no longer see them); push or reconcile on an unknown order answers 404 and the harness's `allowStatus` exception goes. On new-UI pages support may use only controls marked `data-read-control` on the element itself (outside `components/kit/` each needs a reasoned row in `scripts/support/read-controls.js`) or ones `RoleGate` disabled; `drill:shell` clicks, presses Enter/Space and opens menus as support and fails on any non-GET request.
- **UI:** the shell decides new-UI regions from `lib/admin/new-ui-routes.js` (one prefix per rebuilt area). Our own console parts live in `components/kit/` (PageHeader, StatusBadge, EmptyState, MoneyCell with no default currency, RoleGate, a server-driven DataTable without TanStack); Card, Tabs, Select, Switch, Checkbox, Popover come from shadcn 4.23.0 on the existing `radix-ui` (no new dependency). Success uses the existing `useToast`; errors show inline. Bundles get their own page `/admin/bundles` under Growth with `offers.*`; quizzes stay in an old-screen tray on the catalog page until the new quizzes line. Old components stay until Phase 2's last line, each named in the dead-code allowlist.
- **Why:** Phase 2 plan (`docs/plans/phase-2.md`), Line 0 review rounds.
- **Decided by:** Claude
- **Slice:** Phase 2

## 2026-11-25 Phase 1 audit: invites only add or raise; owner invites go to the signup email (on the owner's behalf)

- **Decision (permission):** accepting an invite can only add a member or raise their role, in one SQL statement (`addInviteMembership`); an invite to someone already at that role or higher answers 409 `ALREADY_MEMBER` and spends the token. Changing or removing a member in the team route expires their pending invites to that store. An operator's owner invite goes only to the signup's email; the `support_email` fallback is gone (an admin could set it and become owner), so a store with no signup gets "no email on file".
- **Accepted, not gaps:** the address check says when a store address is taken (addresses are public); Shopify connect tells an admin another store holds a shop without naming it; the invite page tells the link holder whether that email has an account.
- **Why:** Phase 1 least-trusted audit (`docs/cms-reviews/PHASE-1-AUDIT.md`, gaps P1-A and P1-B).
- **Decided by:** Claude
- **Slice:** Phase 1 end audit

## 2026-11-25 Drill harness: reboot a broken Turbopack font build, serialize installs (on the owner's behalf)

- **Decision:** every harness boot a drill starts first loads `/` and `/admin/login`; only Turbopack's `next/font/google` "Can't resolve ... internal/font/google/font" build error stops and reboots it (up to 3 times, then a plain failure); any other 500 still reaches the drill. Fonts are not mocked, since that would change how pages render. `pnpm install` in drill worktrees runs one at a time under a machine-wide lock folder (dead owner taken over, live owner waited for, never killed) rather than a shared `node_modules`. Each drill keeps its Next and sqld logs in `.drill-results/<stamp>/<drill>/server.log`.
- **Why:** concurrent full checks showed one boot in ~20 getting a broken font build that served 500 on every page until restarted; the install race (`ERR_MODULE_NOT_FOUND @libsql/client`) was suspected but not reproduced.
- **Decided by:** Claude
- **Slice:** Phase 1, drill flake under load

## 2026-11-25 Removing legacy code (on the owner's behalf; scope by the owner)

- **Decision:** no migration and no table changes; the 11 legacy tables stay, and only a short list of read-only helpers may name them (enforced by `test:no-dead-code`). `documents` is the only content mode: any other stored value is a 5xx `STORE_MODE_INVALID`, never a fallback. A media delete whose usage read fails is refused (no legacy scan). The 12 legacy redirect pages plus `/admin/start` and `/admin/setup` are deleted, not moved to config redirects (nothing is hosted, so no outside links exist; supersedes keeping start/setup as redirects). `lib/cms/*` and `lib/registry/legacy.js` keep their names (live code). A manual tool stays only if `package.json` names it (`scripts/real-checks/**` is the one allowlisted owner root). Superseded docs are deleted once their still-true parts move to `docs/operations.md` (`CMS_*.md`, `cms-reviews/**`, `plans/**` stay). Code only tests reach counts as dead. The `publish_release` job handler goes.
- **Package A calls:** a media delete whose usage read fails is refused, including a store without migration `0023`; with no legacy usage rows left, MediaAdmin's "Delete anyway" and the `force` flag are removed. Provision's content-mode step only reads the mode (reports `fresh` or `already`, stops in plain words on a stale mode). A closed store with a stale mode goes to onboarding from `/admin`, where its brand step shows "couldn't check" instead of a 5xx so the operator sweep keeps working.
- **Package B details (on the owner's behalf):** `upsells.read`/`upsells.write` stay in `lib/platform/authz.js` though no route checks them now (removing an action is a permission change for a later line). The guard `test:no-dead-code` counts a quoted path as an import only where code could load it; file reads (`readFileSync`, `existsSync` …) are text reads; `lib/` must be reachable from production or a non-test tool, so code only tests reach fails. Every legacy-name exemption has a reason and fails once stale (`test-sections-render.js`, `test-design-doc.js` keep theirs as proofs). The spike's `orderCreate` boundary exception is gone with the spike. `ConsolePageFrame` and the editor-route shell branch are removed (`isEditorRoute` only matched a redirect). Allowlist: the two folder `README.md`s and `lib/types/`.
- **Open owner question:** single-store env mode (`ADMIN_PASSWORD`, the env database and the commands using it) stays until the owner says where the BeastLife data lives.
- **Why:** owner: "whatever older code or remnants we have remove them, everything should be based on new architecture".
- **Decided by:** owner (scope), Claude (details)
- **Slice:** Phase 1, legacy code removal

## 2026-11-25 An operator creates a store for a founder (on the owner's behalf)

- **Decision (schema and permissions first):** operator-created stores reuse `signups` with `source='operator'` (platform migration `0015`: seven columns, a partial unique index on the live shop domain); the Shopify client secret is held encrypted on that row only until the job finishes; same `provision_store` job, steps and retries as signup. The page and routes are operator-only; the old `POST /api/platform/tenants` "New tenant" form and its one-time password reveal are removed (owner: remove legacy remnants); answers never carry a token or link. Accepting any invite with an existing account now needs that account's password, checked before the invite is spent; new accounts from an invite count as email-verified. A Shopify store already on any store (active or suspended) is refused. The first invite is automatic; resends use line 8's throttled action. Progress is a page with the signup id in the address so a reload keeps it. Custom domains, adopting a database and the legacy editor stay CLI or domains-panel only.
- **Builder's calls:** done operator rows are never pruned (the "Created by Storeasy" badge stays); the optional founder name is stored as `''`; client id and secret share one field-error key `app` (no answer key contains "secret"); a new account's password is checked before the token is spent (the 8-character rule moved into `acceptInvite`); a resend for an operator-made store uses the operator invite wording; a re-run job never sends a second invite; if the automatic invite throws, the store is still done with "Invite not sent"; the client secret is scrubbed from provision step errors.
- **Review fixes and accepted risk:** accepting an invite with an existing account counts against the same lockout as sign-in and refuses turned-off accounts; operators can cancel a Storeasy-created setup that isn't running (frees the address and shop, deletes the stored secret, audited); someone holding a live invite can reset their password from that store. Accepted: the accept-invite page tells whoever holds the invite link whether that email already has an account (only the invitee and the inviting admin hold it).
- **Why:** owner: one onboarding for every way a store starts; operators help without seeing credentials.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 1, operator creates a store

## 2026-11-24 Phase 1 lines 4–8: decisions taken from the plans (on the owner's behalf)

Schema and permission decisions first; full detail in `docs/plans/phase-1.md` lines 4–8.

- **Line 5 (schema):** tenant migration `0028` adds `collections_total`, `skipped_count` and `skipped` (JSON, at most 50) to `sync_runs`; no stage or error-kind column (stage is `phase`; the failure kind is worked out from the error). A product or collection that can't be mapped is skipped and listed, not fatal; a run with skips is complete; a skipped product already in the store keeps its last good copy. Sync code still works on stores without 0028.
- **Line 8 (schema):** platform migration `0014` adds `onboarding_progress` (an operator-only cache refreshed by a 10-minute sweep and on opening a store; the founder page stays live), append-only `operator_notes`, and `released_at`/`released_by` on `signups` (status `released` frees a lapsed address; the app checks the database is gone but never deletes one).
- **Line 4 (schema/permissions):** no migration; new keys in the encrypted tenant JSON for expiring Shopify tokens (`shopify_refresh_token`, expiry times, `reauth_needed_at`, `connected_by`). Authorization code grant with expiring offline tokens and refresh (Shopify requires them for apps from 2026-12-01). Founder routes under `app/api/admin/shopify/` need `settings.write`; state is HMAC-signed and bound to the store, the session and a nonce cookie. A shop another active store already holds can't be connected. One Shopify app per store; the domain locks once the app is set up. The test stand-in is loopback-only via `SHOPIFY_API_ORIGIN`, refused in production.
- **Line 4 builder's calls:** the domain also locks once `shopify_connected_at` is set; operator OAuth states are now `op|tenant|nonce|exp` (old unmarked states refused); state expiry is checked before session and nonce (a late return reads "expired"); once Shopify asks for a reconnect, no fallback to the client-credentials token; if the link breaks but products are in, step 1 stays Done with the problem and a reconnect; revoking the Shopify integration also clears the refresh token and expiry keys.
- **Line 8 (permissions):** operator-only screen; audit rows carry the real operator id (`platformOperator()`); help goes by email to addresses on file only — operators never see a token or link, and the old handoff route that showed invite links is removed. At most 5 help emails per store per hour.
- **Line 8 builder's calls:** migration 0014 also adds `onboarding_progress.step_since_exact` (so a stuck time can say "at least"); `onboarding_sweep` is a long job run only by budgeted callers; "Needs attention" = a failed, not-lapsed signup (any age), a signup setting up past the stuck threshold, or an active closed store with a problem or past the threshold (the stuck filter applies only to this view); a pending signup past expiry shows as expired; owner invites go to the latest signup's email and refuse with none on file; help mails go through `platform_mail` (in local runs the reset link sits in the stored mock body); the old bootstrap-password rotate action went with the removed handoff route; Badge gained five status tones.
- **Line 7:** step 4 drives the editor's own publish flow (one publish path, no new route); cash on delivery turns on through the existing settings call; Razorpay keys are only entered in Settings (with a "Back to onboarding" link); inline policy reader with "I've read it" after the text; inline contact form only while both support fields are empty.
- **Line 7 builder's calls:** `FIX_HREFS` lives in `lib/onboarding/open-step.js` (re-exported by `opening.js`); new action `policy_view` (`storefront.read`) is the only step-4 action support has; when anything blocks, Open is not allowed with "Fix the items marked “Needed” first." (role reasons first); step 4 lists the home line first, then every opening item including the fine ones; a store with no design draft gets one more confirm (the editor's existing behaviour).
- **Line 6:** the live preview is the existing preview session plus an overlay message to the frame (ids only, frame computes the CSS, logo must be a library URL, plain-text description; accepted only from a working same-origin preview); no autosave — Save and Skip as today, unsaved choices in `sessionStorage`; step 3 alone gets a wider layout; FirstRun and BrandStep retire.
- **Line 5 review fix:** migration 0028 gains a fourth column, `sync_runs.no_prune`: when Shopify sends a node with no usable id, that run skips the prune (logged `sync_prune_held`) and the next clean run prunes; a store without 0028 fails that page as before rather than risk deleting a product.
- **Line 5 builder's calls:** a skipped product already in the store keeps its last copy, except when the cause is a shared web address; onboarding now offers Try again on a finished import whose refresh failed (before, a failed refresh couldn't be retried from onboarding); failure text is built on the server, the browser adds the local "next try at" time; the test fixture gains a `0027` stage that `test-schema-compat` checks.
- **Line 6 review fix:** one preview frame is moved between the side column and a hand-built, non-modal bottom sheet by CSS (Esc and a close button close it; no focus trap since the page stays usable), so crossing 1024px never mints a second preview session; the shadcn Sheet is not used for it.
- **Line 6 builder's calls:** the frame message gains `logo: false` (no picture, show the store name; `null` still means "as rendered"); store name and address reach the panel via a `store` prop on `Onboarding`; read-only roles now see Save, Skip and logo buttons disabled with the reason (the old screen hid them); `SheetContent` passes `forceMount` through and the phone preview sheet is non-modal so it can stay mounted; "Change colours and logo" is a button that scrolls to the form; the footer logo gets the same preview slots as the header.
- **Line 5 (UI):** new `ImportStep` on the new UI; time left is a rough estimate shown only under strict conditions; the old `SyncProgress` stays for the dashboard and Settings until Phase 2.
- **New `components/ui` copies** (Progress, Dialog, RadioGroup, Label, Table, Badge, Textarea, AlertDialog) come from the installed `radix-ui`; no new dependency.
- **Decided by:** Claude, on the owner's behalf

## 2026-11-24 Remove legacy remnants; shared Shopify app later

- **Decision:** everything runs on the new architecture. A Phase 1 line removes every legacy remnant the new code no longer uses (retired modules, routes, screens, components, drills, scripts, docs), including the old operator handoff route that shows invite links to operators, with a test that fails on any unreferenced file. Legacy database tables stay untouched (dropping them would delete data and can't be undone). Old console screens are removed by Phase 2's last line as each is rebuilt. The shared Storeasy Shopify app is a later item; line 4 builds one app per store.
- **Why:** owner: "whatever older code or remnants we have remove them, everything should be based on new architecture"; "shared app later".
- **Decided by:** owner (tables kept and scheduling on the owner's behalf)
- **Slice:** Phase 1 cleanup line; Phase 2 last line

## 2026-11-24 Parallel slices and three heavy-job slots

- **Decision:** up to five slices are built at once, each in its own worktree under `../storeasy26-wt/`, merged into `main` one at a time by the session. Heavy commands (full suites, builds, browser drills) run through `~/.claude/bin/heavy`, which allows three at once on this Mac (15 cores, 24 GB) instead of one. The main checkout stays on `main` so the owner's own server always runs finished code.
- **Why:** owner: "too slow"; the single slot made parallel builders queue for hours.
- **Instead of:** one heavy job at a time (the earlier rule); five at once (risks memory pressure with five browser drills).
- **Decided by:** owner (3 slots); worktree layout on the owner's behalf
- **Slice:** build process

## 2026-11-24 Browser drills run without Turbopack's saved dev cache (on the owner's behalf)

- **Decision:** every drill sets `STOREASY_TURBOPACK_DEV_CACHE=off`, which turns off Next's `turbopackFileSystemCacheForDev` for that run only (`next.config.mjs`). The owner's own `pnpm dev:design` keeps the cache.
- **Why:** when a harness restarted from the saved cache, the new dev server sometimes came up with most of its routes missing (sign-in, dashboard, signup, health all 404) for its whole life: the "sign-in page didn't show" flake, about 4 stages in 45. With the cache off, 54 stages in a row passed, at the same drill time. It was a timing race inside Turbopack's cache restore, not a corrupt file.
- **Instead of:** retrying the sign-in; deleting `.next` before every start.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 1 tooling (drill reliability)

## 2026-11-24 The four-step onboarding page (on the owner's behalf)

- **Decision:**
  - No migration and nothing stored: each step's state is worked out from the store's real state every time (connection, sync runs, home page and brand, opening checks, live release); the page opens on the first step not done, or on `?step=`. A check that fails to read leaves the step not done rather than guessing.
  - Four states: done, in progress, to do, blocked (a failure shows as a problem on a "to do" step), since a step ready to start fits none of the line's three words.
  - Opening is not gated on steps 1–3: only today's opening checks block it, so no new rule appears.
  - "Onboarding" replaces both "Setup" and "Logo and colours" in the nav, for every role, with an `n/4` badge only while the store is closed (logo and colours stay in step 3 afterwards).
  - The Shopify shop domain shows only to roles with settings access. `/api/admin/setup` becomes `/api/admin/onboarding` (the test-order mark moves there; the "preview" and "launch" check-offs retire, old values left in place). `/admin/start` and `/admin/setup` redirect to the new page, and `/admin` sends a closed store to onboarding, so signup, operator-created and existing closed stores all land on the same page.
  - The current starter-store and brand panels are reused inside the old-look wrapper until line 6 rebuilds them.
  - Builder's calls (UI): a disabled control shows its reason as visible text under it (tooltips don't show on disabled buttons); each finished step ends with one "Next: <step>" button; the Open step sends the founder to Publish in the editor until line 7; opening a closed store's onboarding makes the starter store automatically once Brand is the current step; p6 gains seed stage `h` (a support member and saved policy pages); `test-copy.js` skips `lib/onboarding` like `lib/admin` (founder-facing console wording, not shopper copy).
- **Why:** owner: onboarding was chaotic across several screens; one page, from real state, can't drift.
- **Instead of:** a stored step pointer; a new rule that blocks opening until steps 1–3 are done.
- **Decided by:** Claude, on the owner's behalf (one onboarding page by the owner)
- **Slice:** Phase 1, onboarding page

## 2026-11-24 Signup creates the store's Turso database in a job (on the owner's behalf)

- **Decision (schema first):**
  - Migration `platform/0012` adds job, try-count, failure-kind and handoff columns to `signups` (nothing destructive). One `provision_store` job per signup.
  - Verify queues the job and returns at once; the waiting page polls a status route (a POST, same-origin, bound to the signup cookie) that also runs the founder's own job when it's due, so the founder never waits on the one-minute scheduler. The scheduled tick stays as the backstop.
  - Retries are short and counted by the handler (5 s, 15 s, 45 s, 2 min, 5 min; 5 tries) for timeouts, 5xx and 429; auth, payment, quota and bad-request answers stop at once as "needs an operator" with an alert. Try again resumes the same run and never creates a second database.
  - A database name that already exists is adopted only if this run asked to create it; otherwise an operator looks. Schema work uses 1-hour tokens; one never-expiring token is stored encrypted. Turso's "invalidate tokens" call is not used (outside AWS it may reach other databases' tokens).
  - The handoff token is made when a poll first sees the store is ready (at most one live), not inside the job.
  - Signup uses Turso's HTTP API when configured, a local file database outside production otherwise, and is unavailable in production without it. `TURSO_API_URL` must be the real address in production and a loopback address anywhere else.
  - Tests and drills use a local fake of Turso's API (one local database server per store, so the new store's storefront renders locally). The only path to real Turso is `pnpm check:turso-real`, which refuses unless the owner sets an explicit confirmation and flag; nobody runs it but the owner.
- **Why:** owner: onboarding must be simple and reliable; real databases cost money, so nothing creates one without the owner.
- **Instead of:** provisioning inline in the verify request; the queue's 60-second backoff; the `turso` CLI.
- **Accepted risk:** a crash between minting the long token and saving the store leaves one unused token on that database.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 1, Turso provisioning

## 2026-11-24 Self-serve signup (on the owner's behalf)

- **Decision (schema first):**
  - A new `signups` table holds pending signups; the user and the store are created only after the email is verified. A new `platform_mail` table records platform emails (signup codes); the email body is kept only when mail is mocked locally, so codes are never stored in production. `users.email_verified_at` is added (existing users stay empty). Migration `platform/0011`, nothing destructive.
  - Signup is anonymous, on the Storeasy marketing host only (`/signup`); verification is a 6-digit emailed code (15 minutes, 5 tries, resend once a minute up to 5 times) entered in the same tab, bound to a browser cookie so nobody can guess or burn someone else's signup.
  - An email that already has an account gets an identical response and a "sign in instead" email (no enumeration); adding a second store to an existing account comes later.
  - After verification a single-use, 2-minute handoff token (in the URL fragment, never in logs) signs the founder into their new store's console at `/admin/onboarding`, the page line 3 grows into the four steps.
  - Stores live at `<slug>.<SIGNUP_STORE_DOMAIN>`; the slug becomes the store id. The database is created behind `lib/platform/provisioner.js` with a `file` driver (refused in production) that line 2 swaps for Turso; existing provisioning keeps using Turso.
  - Signup is off until an operator turns on the flag `ff_self-signup` (the flag-key rule allows no underscore after `ff_`).
- **Why:** the owner wants onboarding simple; verify-before-create keeps fake signups from making stores.
- **Instead of:** creating an unverified user and store at once; a verification link (can open in another browser); a shared parent-domain cookie (breaks custom domains).
- **Builder's calls (WP-B):** the console shell gains an onboarding mode (no sidebar, one 640px column, top bar and Sign out kept) for `/admin/onboarding`; the support-reads leak sweep allows a member's own email on their own page (the Welcome page shows it) and still fails on anyone else's; after an operator turns the flag on, `/signup` and pricing can show "closed" for up to 30 seconds (each page caches flags).
- **Accepted risk:** an attacker could send their own handoff link and sign someone into the attacker's empty new store; the token lasts 2 minutes and works once.
- **Decided by:** Claude, on the owner's behalf (scope by the owner)
- **Slice:** Phase 1, self-serve signup

## 2026-11-24 Phase 0 audit: job secret and health details (on the owner's behalf)

- **Decision:** the job secret (`CRON_SECRET`) fails closed in production: without it, `/api/jobs/*`, `/api/health?all=1` and `/api/connect/shopify/start` refuse everyone (local development stays open). Signed-out `/api/health` answers only `{status, at}` with the same status code; pending orders, error counts, configured integrations and dependency errors need the job secret.
- **Why:** the Phase 0 least-trusted audit found any visitor could read a store's order backlog and error counts from `/api/health`, and that every job route ran for anyone when the secret was unset, even in production.
- **Instead of:** leaving the details public for uptime monitors (they only need the status code).
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 0 end audit (`docs/cms-reviews/PHASE-0-AUDIT.md`)

## 2026-11-24 The new console shell (on the owner's behalf)

- **Decision:**
  - No schema changes. The shell reads only the caller's own name and email and their own store memberships, on the server; the full user row never reaches the browser.
  - The nav has one source of truth, `lib/admin/nav.js`: one read action per item, filtered on the server by role. A section the role can't open is hidden, not shown disabled. Setup stays admin-only in the nav (it needs settings access), as today. Owner and admin see 16 sections; staff and support see 11.
  - For this line, "support sees no write actions" covers the shell itself (sidebar, top bar, switcher, account menu) and the nav. The write buttons inside each existing screen become read-only for support with that screen's Phase 2 line; the shell drill lists which ones support can still see.
  - Old screens keep their exact look inside the new frame through a temporary `data-legacy` wrapper that restores their colours, instead of renaming tokens across about 60 files; Phase 2 removes it. One deliberate change: the editor preview sits lower so it clears the new sticky top bar.
  - The store switcher is a dropdown built on the server (shared with `/api/admin/stores`), always shown, and switching opens the other store's own address. Notice banners move into the shell's content area; the sidebar's open/closed state is a cookie read on the server.
  - The console's own page frame (`<body>` on every console page, including the sign-in pages) now uses the console colours: the page background turns from white to the warm paper of `docs/UI.md`. Old screen content keeps its look; the storefront is untouched. So the storefront comparison treats `/admin/login`'s `<body>` as console frame, not storefront.
  - Builder's calls: the `data-legacy` wrapper also restores the old line height and text colour; the base border rule uses plain descendant selectors (a pseudo-element inside `:is()` makes browsers drop the rule); the style capture looks through the wrapper; the switcher keeps the port from a store's own address on local harnesses; the drill-only "Roles Annex" store lives on the roles harness's third database.
  - The old-screen comparison (`drill:console-styles`) ignores these computed values inside `[data-legacy]`, because the content column is wider in the new frame and each is a resolved px value that follows that width or the frame's geometry, not the old screens' styles: `width`, `height`, `inline-size`, `block-size`, `top`, `right`, `bottom`, `left`, the logical `inset-block-start`/`-end` and `inset-inline-start`/`-end`, `transform-origin`, `perspective-origin`, `grid-template-columns`, `grid-template-rows` (fr and auto tracks resolve to px), and `margin-left`, `margin-right`, `margin-inline-start`, `margin-inline-end` (mx-auto resolves to px). Box sizes are reported, not failed. Because `top` is ignored, a targeted check (`topShiftCheck`) on the owner's editor at 1280 proves the one intended move: the sticky preview's `top` goes from 16px to 72px, and no other sticky, fixed or absolute element's `top` changes.
  - The store switcher always ticks the store you are in: when your store list does not mark it, it is added as the ticked row rather than ticking the first store. The local-harness check for console links matches only `localhost`, `127.0.0.1` and `*.localhost` hostnames, so a public host such as `shop-localhost.com` gets https and no borrowed port.
  - The old `cmsMode` prop goes (documents is the only mode). New drills: `drill:shell` joins `pnpm drill:all`; `drill:console-styles` is a comparison tool outside it; the switcher test uses a drill-only second store.
- **Why:** one frame for every screen now, so Phase 2 can rebuild screens one by one without changing how they look before their turn.
- **Instead of:** disabled nav items with reasons; renaming the old tokens; rebuilding screens in this line.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 0, console shell

## 2026-11-24 How shadcn/ui is set up for the consoles (on the owner's behalf)

- **Decision:**
  - One Tailwind pipeline: all shadcn console CSS goes in `app/console.css` (already imported by `globals.css`); every new rule is scoped to `.console`, the theme only adds names the storefront never uses, and there are no unscoped base rules. `--color-primary`/`--color-ring` go through `--primary`/`--ring`, with `[data-console]` keeping the legacy console's values.
  - `.console` goes on the console `<body>` (so menus and sheets rendered outside the page tree get the tokens); line 8 applies it. Dark mode is class-based (`.console.dark`) and storefront files may not use `dark:`.
  - No shadcn radius scale: 6px controls are `rounded-md`, 10px surfaces `rounded-card`.
  - The shadcn CLI runs only in a scratch project (`pnpm dlx shadcn@4.23.0`), because it writes global `:root` variables; components are copied in as plain `.js`, restyled, with `components.json` committed as the record. Radix primitives (`radix-ui`), `cn` in `components/ui/utils.js`.
  - Only what this line and the console shell need is installed now, pinned exactly: `radix-ui` 1.8.1, `class-variance-authority` 0.7.1, `clsx` 2.1.1, `tailwind-merge` 3.7.0, `tw-animate-css` 1.4.0. Sonner, react-hook-form, zod, `@hookform/resolvers` and `cmdk` come with their lines. The store switcher uses a dropdown menu; the ⌘K command menu comes later.
  - `tailwind-merge` is pinned to 3.7.0, not 3.7.1 (3.7.1 was too new). shadcn 4.23's own `cn` package and `shadcn/tailwind.css` variants are not used; components use our `cn` and plain `data-[state=open]:` forms.
  - "Storefront unchanged" means: zero changes to any element's computed style or size, and no existing CSS variable changes value. New variable names (from `tw-animate-css` and the console theme) are allowed and listed. Production storefront CSS grew about 6 KB compressed (15.3 → 21.7 KB), measured 2026-11-24. Screenshots are reported but never fail the comparison (two baseline runs already differ by one screenshot). The comparison does not cover hover or focus states, dark colour scheme, animation and transition settings (frozen for stable captures), or the checkout, account and search pages; the unit test guards the animation side by refusing tw-animate and Tailwind animation utilities in storefront files.
  - The proof that the storefront is unchanged is a before/after capture of every element's computed styles and size on storefront pages at three widths (screenshots as a second signal), with a repeatability check and a check that a deliberate change is caught.
- **Why:** shadcn's default setup writes global variables and base styles that would change the storefront, which must keep each store's own brand design.
- **Instead of:** a separate console stylesheet now (possible later if the storefront CSS grows too much); running the shadcn CLI in the repo; installing every component up front.
- **Decided by:** Claude, on the owner's behalf (shadcn itself by the owner)
- **Slice:** Phase 0, shadcn setup

## 2026-11-24 Browser drills run only in a throwaway copy of the code (on the owner's behalf)

- **Decision:**
  - Every browser drill runs in a temporary git worktree of the last commit, with its own data folders, ports (from 6100/7100, never 3017/3018 or their database ports) and no `.env.local`. A guard refuses to run a drill in the main checkout, the runner refuses if there are uncommitted code changes, and it checks the owner's seed files are byte-identical afterwards. Busy ports are skipped, never freed.
  - Drills that tested the retired legacy CMS, the cutover and the agency programme are deleted (p1, p1c, p2, p3 and p4 except their shared libraries, `harness-edge.js`, the legacy stages of p5 and p6); git history keeps them. The kept suite is smoke, p5, p6 and agency-gone (`pnpm drill:all`).
  - A closed store never answers an `/api/*` request with its "Opening soon" page: an unknown API path answers 404 in JSON whatever the store's state, and real API routes keep their own behaviour (found because the agency-gone drill saw 200 everywhere on a closed store).
  - Drill results go to a gitignored `.drill-results/`; the old review packets in `docs/cms-reviews/drills/` stay as they are.
- **Why:** the drill seeds wipe `.design-data/`, and Next 16.2 refuses a second dev server in the same folder, so a separate data folder alone doesn't work.
- **Instead of:** a data-folder option only; a custom Next build folder (it rewrites `tsconfig.json`); keeping the legacy drills unrun.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 0, browser drills

## 2026-11-24 The all-roles seed is its own local store (on the owner's behalf)

- **Decision:**
  - `pnpm seed:roles` builds a separate local store, `roles.localhost` on port 3018, with its own data folder (`.design-data-roles/`) and database servers. It never touches `.design-data/`, and refuses if a roles store already exists; `--reset` deletes only its own folder and needs the owner's OK.
  - The operator is pre-enrolled for the authenticator; passwords (new random ones each seed), the authenticator secret and link go only into a private file (`.design-data-roles/roles-seed.json`, owner-only permissions, gitignored), never to the screen.
  - The store stays closed: the seed publishes nothing (drafts only, legal text never auto-published). The shopper's order goes through the real order code with totals computed on the server; the shopper is `shopper@roles.test`, not the real test-order address.
  - `pnpm roles:code` prints the shopper's latest sign-in code from the local database, since there is no mail provider locally.
  - The seed writes one audit row with actor kind `cli`.
- **Why:** `pnpm seed:design` wipes `.design-data/`, so a store kept there would be lost; separate host and port keep console cookies apart.
- **Instead of:** adding roles to the existing design store (changes the owner's data); reusing the test fixtures, which mint sessions directly and delete files.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 0, all-roles seed

## 2026-11-24 How the agency programme is removed (on the owner's behalf)

- **Decision:**
  - The agency tables stay, unused, with no migration (`0010_agency.sql` also creates `case_studies`, and migrations never drop anything).
  - Existing agency sessions, invites and rows are left in place, not revoked or deleted; nothing reads them any more, and tests prove they can't sign in or act.
  - Case studies (the marketing `/customers` pages) stay; their editor moves out of the Partners panel to an operator "Case studies" tab with its own route and suite, and saving or deleting one is now audited (only publishing was).
  - Editing a published case study takes it back to draft, so it must pass the consent and measurement checks again before it is live; deleting a case study stays a permanent delete (it is operator-owned marketing content, not a CMS document) and is audited.
  - The `agency` route class leaves the guard tables; the registry's `agency_kit` hero fixture is renamed `full_hero`; the retired p1/p4 drills are left as they are and allowlisted.
- **Why:** owner's instruction to drop agencies; case studies are marketing, not agency features.
- **Instead of:** a drop migration or a data cleanup script (destructive); removing case studies with the Partners panel.
- **Decided by:** Claude, on the owner's behalf (scope by the owner)
- **Slice:** Phase 0, agency removal

## 2026-11-24 Shopper reads: own data only (on the owner's behalf)

- **Decision:**
  - A checkout retry with the same idempotency key returns the earlier order only to the cart (cookie) that placed it; any other caller gets 409 with no order details. No cart cookie, no retry lookup.
  - Order links and shopper hashes fail closed in production when the store has no secret of its own (no shared `dev-only-secret` fallback outside local development). The Razorpay key secret stays as a fallback for now.
  - Signed-out `GET /api/account` keeps answering 200 `{authenticated:false}`.
  - Asking for too many sign-in codes answers the same "sent" message as normal and sends nothing.
  - Checkout errors to shoppers use plain words, never the raw error.
  - Orders still attach to whoever verifies the email typed at checkout (as designed in S45); the risk is accepted and recorded here.
  - Shoppers get no permission module: their identity comes only from the shopper session cookie and the cart cookie, and every non-admin route and storefront page must be classified in the test or it fails.
- **Why:** the shopper-reads audit found that knowing a checkout's idempotency key was enough to get another shopper's order and a link showing their address and phone.
- **Instead of:** keeping key-only retry lookup; keeping the public fallback secret.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 0, shopper reads

## 2026-11-24 What support and staff may see in admin reads (on the owner's behalf)

- **Decision:**
  - Team members appear by name only, never by email; a member with no name shows as "Someone on your team" (for every role).
  - Support searches orders by order id only (no email/phone matching), and the orders page redacts customer details the same way the API does.
  - `cart_id` and `idempotency_key` never leave the server in admin order reads, for any role.
  - The Settings, Integrations and Automations pages load nothing unless the role has `settings.read`; staff lose them too, as the matrix says.
  - Values already public on the storefront (Shopify store domain, Razorpay key id, support email, shipping rates) and yes/no flags derived from settings are fine for support.
  - Support may create and use its own preview links, never act on anyone else's; acting on someone else's link answers 404 (not 410), so it doesn't reveal that the link exists.
  - For roles that don't see customer details, order reads also drop `customer_id`; support keeps the Razorpay order and payment ids and the coupon code, which support work needs.
- **Why:** the support-reads audit found customer details on the orders page, settings data on three pages, member emails in edit history, an email/phone search oracle, and the cart cookie value in order reads.
- **Instead of:** hiding fields only in the UI.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 0, support reads

## 2026-11-24 How support reads are tested (on the owner's behalf)

- **Decision:** a separate suite `test:support-reads`; leaks found by searching raw responses for seeded canary strings, with owner positive controls; callers are every role without `settings.read`; each readable route lists its allowed top-level keys; console pages are checked by compiling them with prop-recording stubs, not a browser.
- **Why:** `test:permissions` is near the per-suite time limit; canaries catch leaks under any field name.
- **Instead of:** extending `test:permissions`; per-field assertions only.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 0, support reads

## 2026-11-24 Changing or removing an owner needs team.owner (on the owner's behalf)

- **Decision:** in `/api/admin/team`, changing the role of, or removing, a member who is currently an owner requires `team.owner`; `team.manage` covers everyone else.
- **Why:** an admin could demote or remove an owner as long as another owner remained; the matrix says granting or transferring ownership is owner-only.
- **Instead of:** keeping `team.manage` plus the last-owner guard.
- **Decided by:** Claude, on the owner's behalf (architect finding F1)
- **Slice:** Phase 0, permission harness

## 2026-11-24 Same-origin check on every non-GET request (on the owner's behalf)

- **Decision:** `requireAdmin` checks the Origin on every request whose method is not GET/HEAD, read actions included. A request object with no method keeps today's behaviour.
- **Why:** preview-session create/revoke, release preview and the integration test call run under `.read` actions and so skipped the CSRF check.
- **Instead of:** moving those operations to new `.write` actions, which would stop support from previewing.
- **Decided by:** Claude, on the owner's behalf (architect finding F2)
- **Slice:** Phase 0, permission harness

## 2026-11-24 How the permission harness is built (on the owner's behalf)

- **Decision:** a hand-declared route table (`scripts/support/admin-routes.js`) with expected results derived from `roleAllows`; `ACTIONS` exported from `authz.js`; the guard walks the filesystem so untracked routes fail too; "allowed" means not 401/403 (response bodies are line 2's job); auth pages (login, logout, accept-invite, reset, recover, maintenance-pass) are exempt with their own tested rules; support members keep a maintenance curtain pass; a new suite `test:permissions`. Staff and support cannot open Help (it needs `settings.read`) — recorded, not changed.
- **Why:** body-selected actions and handlers in `lib/admin/*` cannot be found by parsing route files alone.
- **Instead of:** deriving actions from source only; git-only guard; growing `test-authz.js`.
- **Decided by:** Claude, on the owner's behalf
- **Slice:** Phase 0, permission harness

## 2026-11-24 Remove the agency partner programme

- **Decision:** drop agencies entirely: routes, screens, links and the suite go; the tables stay unused (migrations are additive).
- **Why:** owner's instruction.
- **Instead of:** keeping it dormant behind a flag, which would be better if agencies might return within a year.
- **Decided by:** owner
- **Slice:** Phase 0, "The agency partner programme is gone"

## 2026-11-24 One onboarding for every way a store starts

- **Decision:** self-serve signup, operator-created stores and the first run all lead into one four-step onboarding page (Connect Shopify, Import products, Brand, Open your store) that replaces `/admin/start` and the setup checklist.
- **Why:** owner: onboarding is "too chaotic" across merchant first run, operator provisioning and signup.
- **Instead of:** polishing each of today's screens separately.
- **Decided by:** owner (scope); the four-step shape on the owner's behalf
- **Slice:** Phase 1

## 2026-11-24 shadcn/ui for the consoles only, built before the roadmap

- **Decision:** rebuild the merchant and operator consoles on shadcn/ui (copied into `components/ui/`, Radix primitives, restyled with `docs/UI.md` tokens), screen by screen on the existing backend. The storefront keeps its brand-token design. New dependencies this brings: `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`, `sonner`, `react-hook-form`, `zod` (all needed by the shadcn components themselves).
- **Why:** owner asked for shadcn and a better UI; the storefront shows each store's brand, not Storeasy's.
- **Instead of:** a fresh rewrite (loses 80 passing suites as a safety net) or shadcn on the storefront too.
- **Decided by:** owner
- **Slice:** Phase 0 shadcn line; Phases 2–3

## 2026-11-24 Console sidebar: per-console cookie, shortcut skips typing

- **Decision:** the shadcn sidebar's `sidebar_state` cookie is `path=/admin; SameSite=Lax` by default; `SidebarProvider` takes `cookiePath` (the operator console passes `/platform`). Cmd/Ctrl+B is ignored when the key event's target is an input, textarea, select or contenteditable (`isSidebarShortcut`).
- **Why:** shadcn's `path=/` sent the cookie with every storefront request and shared one state between the two consoles; its global Cmd+B stole bold from the rich text editor.
- **Instead of:** dropping the shortcut, or one cookie for both consoles.
- **Decided by:** reviewer finding, fixed by the builder
- **Slice:** Phase 0 shadcn line

## 2026-11-24 Antigravity roadmap (Phases 2A–6) after the UI and onboarding

- **Decision:** the roadmap in `docs/CLAUDE_CODE_HANDOFF_PHASES_2_TO_6.md` becomes Phases 4–9 here, in its own order, written as end-to-end slices.
- **Why:** owner's choice; the plugin and theme engines build on a stable console.
- **Instead of:** its original order (plugin SDK first, console overhaul in its Phase 3).
- **Decided by:** owner
- **Slice:** Phases 4–9

## 2026-11-24 Least-trusted roles: support and the anonymous shopper

- **Decision:** `support` (read-only member) is the least-trusted console role; the signed-out shopper is the least-trusted storefront role. Each gets a test on every new read.
- **Why:** they are the lowest rungs of the existing role table (`lib/platform/authz.js`).
- **Instead of:** —
- **Decided by:** owner confirmed the role list
- **Slice:** Phase 0

## Recorded after the fact (choices already in the code, 2026-11-24)

- **One database per store plus a control-plane database (libSQL/Turso, Kysely, numbered SQL migrations).** Store isolation by database, store chosen by request host. Decided before adoption.
- **Next.js App Router with Edge storefront routes; JavaScript with incremental TypeScript, pinned to TypeScript 5.9.x.** Next 16.2.9 build workers crash on TS 7.
- **Own auth:** member sessions with a role per store, operator sessions with TOTP, shopper email OTP; permissions as `<area>.<verb>` strings in `lib/platform/authz.js`.
- **Documents CMS is the only content engine** (legacy CMS retired in 0026); drafts, versions, releases, publish and undo; generators and AI write drafts only.
- **Shopify is read-only for content;** only allowlisted order calls go to Shopify.
- **Tests are Node scripts run by `scripts/run-tests.js`; browser drills use playwright-core on a local harness.** No test framework dependency.
- **Drill runner warm-up for the next/font/google build error (2026-11-24).** In the throwaway worktree every harness shares one `.next`, and Next 16.2.9 keeps the Turbopack dev build in `.next/cache` across restarts (`turbopackFileSystemCacheForDev` defaults on). When a boot hits "Can't resolve '@vercel/turbopack-next/internal/font/google/font'", every later harness on that `.next` serves 500s. `run-isolated.mjs` now boots the worktree's design harness before each drill (and after a failed one), loads `/` and `/admin/login`, and on that error stops its own harness, deletes `.next` and boots again (up to 2 times), then stops the run with "Google Fonts could not be fetched; check the network"; a drill that failed on such a build reruns once. Chosen over `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`: it is an undocumented test hook needing exact URL keys, and it would change what the drills render. No app change.
- **Signup UI polish (2026-11-24, ui-designer).** The signup handoff page moves from `admin/(auth)/` to its own `admin/(handoff)/` route group (same `/admin/handoff` path) with a non-legacy layout: it is new UI, and inside the old sign-in pages' `data-legacy` region its shadcn Button drew in the old black. Its frame is the signup's centred 640px column with the store's name; it shows no console notices (the Welcome page a moment later does). The signup form is one column in two groups (About you, Your store) rather than two columns, the password rules show up front and tick as they are met, and the store address has its own preview panel with the availability check; the code stays one numeric field (paste keeps only digits) rather than six boxes, so autofill and paste work everywhere. After an empty or invalid submit, focus moves to the first field to fix and the summary banner is dropped (each field says what to fix).
  - **Decided by:** ui-designer, on the owner's "too chaotic" note
  - **Slice:** Phase 1 line 1
- **Signup review fixes (2026-11-24).** (1) `existing` holds its address like `pending` (code list and migration 0011's partial unique index, edited in place: 0011 is not on main), so an address answers the same whichever email is behind it. (3) A daily cap of 10 failed code tries per email across all its signups, counted in `login_limits` (key `signup-codefail:<email>`, read without counting); past it, start, resend and verify give the normal answers (start still makes the row and cookie) but no code is stored and nothing is sent. (4) In production, `lib/mail.js` never mocks: an unconfigured send fails and prints only the subject; `signupClosedAnswer` closes signups when `NODE_ENV=production` and mail is not configured; `platform_mail.body` is written only after the send comes back as a mock. Side effect: invitations and password resets in an unconfigured production now fail instead of logging their links. (5) Pruning deletes only `done`/`expired`/`superseded` rows older than 7 days; `failed`/`verified`/`provisioning` rows stay for operators. The file driver refuses an existing database file unless the resuming run passes the `file:` URL it recorded in its refs (`createStoreDatabase(slug, driver, { resumeUrl })`); a crash after a file was written but before the run saved its refs fails closed. (6) A `failed`/`verified`/`provisioning` signup keeps its password hash until 24 hours past `expires_at` (Try again needs it to make the user); after that the hash is cleared on the next signup start and Try again answers "This signup has lapsed. Start again." (7) Addresses refuse `--` anywhere (so `xn--`), and login, billing, support, security, account(s), checkout, cdn, assets, static, docs, blog, shop, store(s) are reserved. (8) Availability is one query (tenant id, the `domains` registry, `json_each` over `tenants.domains`) instead of reading every tenant into Node; new indexes on `signups(created_at)` and `signups(status, expires_at)`.
  - **Decided by:** feature-builder, on the Line 1 review
  - **Slice:** Phase 1 line 1
- **Signup waiting page and drill (2026-11-24, line 2 WP-B).** The waiting page polls `/api/signup/status` one request at a time: every 1.5 s, every 15 s while the tab is hidden, and at once when it is shown again; a lost connection, 429 or 5xx keeps polling with "We lost touch with Storeasy for a moment. Still checking…" (the store keeps being made on our side). The four steps are a plain list with the step being worked on and the retry note in one `aria-live="polite"` area. A failed signup shows the server's words; needs-operator gets the heading "Your store is waiting on us", the others "We couldn't finish setting up your store"; both keep the step list with the stopped step marked. `done` follows `redirect`, else `loginUrl`; done with neither polls again. The operator panel shows a "Self-serve signup" badge and the failure kind in words. The drill runs the main founder through two 503s on create (retry note, then done) instead of a separate clean signup, so one founder covers the happy path and the retry; a second founder covers 402 → Try again.
  - **Decided by:** feature-builder
  - **Slice:** Phase 1 line 2
- **Signup provisioning review fixes (2026-11-24, line 2).** (1) `refs.dbCreateRequestedAt` now marks a create ask whose outcome is unknown: it is saved before each ask and kept only after a timeout, a network error or a 5xx; a clear 4xx (409 and 429 included) restores the earlier value. A 409 is adopted only when an earlier ask's outcome was unknown, so someone else's database stays "needs us" on every Try again. (2) On a loopback API address `dbUrlFor` returns only the fake's loopback `localUrl` and throws otherwise (no `libsql://` fallback); on the real address a reply without `Hostname` throws. (3) The real check's body moved to `scripts/support/turso-real-check-run.js` (the gates stay in the script) so the suite runs it against the fake; the database counts as asked for before the create call, and after any failure it is deleted, even with `--keep` (a 404 on delete is fine). (4) Schema: migration 0013 adds `signups.alerted_kinds` (",kind," entries); the needs-us alert goes once per signup per kind, never again on Try again. (5) Leases: `renewJobLease(job)` in `lib/platform/jobs.js` renews only while `lease_until` is still the value the runner holds; `runProvision({ holdLease })` asks it before each step, before a step's outcome or refs are saved, and before a failure is written, and stops writing when the lease is lost; the worker passes `job` in the handler's ctx and leaves a lost-lease job untouched. Every write the job makes to its signup (run id, retry, failed, done) is `WHERE status = 'provisioning'` and the signup's `job_id`.
  - **Decided by:** feature-builder, on the Line 2 review
  - **Slice:** Phase 1 line 2
- **Onboarding review fixes (2026-11-24, line 3).** (1) The page re-reads every 10 s only while the Import step is in progress with its sync running or retrying (`pollsWhile` in `lib/onboarding/steps.js`); a connect or brand step in progress waits on a person, so it is read on focus and after saves only. (2) The nav badge and the dashboard nudge use `onboardingProgress()` (`lib/onboarding/service.js`): the same facts without `openingReport()`, so the Open step counts as not done unless a live release exists; the onboarding page keeps the full model. (3) The model carries `openKnown` (false when `release_state` could not be read); the badge and the nudge show only when it is true. (4) A store whose `cms_state` says `legacy` (nothing sets it since tenant migration 0026; only an old export or a hand edit could) is `supported: false` with `reason: "legacy"` and the words "This store uses the old editor … Contact Storeasy support"; `/admin` sends it to the dashboard, never to onboarding. `migrating` keeps its "being updated" block. (6) `/admin` reads `live_release_id` through `liveOpen()` instead of `getLiveReleaseState()`.
  - **Decided by:** feature-builder, on the Line 3 review
  - **Slice:** Phase 1 line 3
- **Theme package contract details (2026-11-25, Phase 5 step 0).** (1) `role:<id>` compiles to `var(--sf-<id>)` (the role variables `app/globals.css` and `roleCssLines` write). (2) A style rule's contrast check runs in `validateStyles` only when both `color` and `background-color` are hex; role colours are measured against the store's brand by line 1's package check. (3) `compileStyles` rebuilds every value from an anchored match, skips any rule with an issue whole, writes at most 60 rules, and returns "" for a theme id outside `/^[a-z0-9-]{1,40}$/`. (4) `box-shadow` presets are fixed strings in `SHADOWS`. (5) `scripts/drills/themes/` reuses drill:apps' helpers through a one-line `lib.mjs`; the runner fails when no stage file exists (an unrun stage is unverified). `themes` is not in `ALL` until the phase end. (6) `lib/themes/styles.js` and `scripts/fixtures/themes/` are on the dead-code allowlist until line 2 imports the compiler.
  - **Decided by:** feature-builder, on the step 0 brief
  - **Slice:** Phase 5 step 0
- **Checkout split and config shapes (2026-11-26, Phase 8 step 0).** (1) `CheckoutFlow.js` keeps all state (step, cart, rates, form, method, error, placing), `placeOrder` and the Review step; `AddressStep`, `PaymentStep` and `OrderSummary` are stateless and take props. The form changes only through `applyAddress(form, patch, source)` in `components/checkout/checkoutModel.js`; `source` is one of `typed`, `pincode`, `saved` and an unknown one throws; only the eight form keys are taken, as strings. (2) `validateShippingConfig` adds `dispatchDays` (whole days 0–90) and `deliveryDays {min,max}` after the existing keys, and per zone `deliveryDays` and `cod` (a boolean only); blank or missing stays absent, so a stored config without them validates to the same JSON. (3) `validatePaymentConfig` returns `{ prepaid?: {kind, value, max?}, cod?: {otp, maxTotal?, otpAbove?, otpChannel?} }`: a blank or zero prepaid amount means no nudge; percent at most 20; `otpAbove` required for `above`; `otpChannel` defaults to `email` and is stored only when the OTP is on. It is not yet wired into `buildSettingsPatch` (line 2 does that with the SMS-in-production refusal). (4) `scripts/test-copy.js`'s `mount` renders stateless child components in place, and `test-rates` reads the button labels from `PaymentStep.js`. (5) `drill:checkout` is not in `drill:all` yet (drill:mobile-cart isn't either); the phase-end run decides.
  - **Decided by:** feature-builder, on the step 0 brief
  - **Slice:** Phase 8 step 0
- **Plugin plumbing details (2026-11-26, Phase 9 step 0).** (1) `lib/plugins/sweeps.js` follows `handlers.js`: a frozen `BUILT_IN` map (`"<id>": fn`, one `// p9: <id>` anchor per line) plus `registerSweep(pluginId, fn) → undo` as the seam; a plugin has one sweep. The tick module only sees `BUILT_IN`, so lines add their sweep there. (2) A sweep is called with `{ install: { id, pluginId, settings }, now, secrets(), fetch, log }`, the same narrow context as an event handler (fetch bound to the manifest's egress list), so no line reaches the network around the egress guard. (3) `plugin_sweep` is a long job (budgeted callers only), one attempt per 10-minute window; `queuePluginSweep()` queues nothing while no plugin has a sweep, so step 0 adds no job rows. (4) The walk covers active stores only (re-read fresh), enabled installs whose kill flag is on (`isKilled`, as deliveries do); a throw is logged and counted, never retried inside the window. (5) `estimateFor` is async (line 4 will ask the courier); the routes replace the estimate in place, so the JSON keeps its key order and an absent estimate stays absent. (6) `order.delivery_updated` needs `orders.read` and is not in `SUBSCRIBABLE`, so `checkManifests` still refuses it; line 3 decides how its manifest subscribes.
  - **Decided by:** feature-builder, on the step 0 brief
  - **Slice:** Phase 9 step 0
- **Marketing site rebrand and motion (2026-11-26, ui-designer).** The marketing site takes the "storeasy by mediaStic" logo's colours (navy `#0B0656` to violet `#5B2BE0` as the signature gradient, electric blue `#2F7BFF` as the accent, white and near-white space) in place of zinc and lime. (1) The scheme is scoped to a `.mk` class on the marketing `<body>` only, in a new `app/marketing.css` imported by `app/globals.css`; it sets no store brand token and styles no root element, and `test:marketing` holds that. (2) The other marketing pages are re-themed by remapping Tailwind's `zinc-*` and `lime-*` variables inside `.mk`, not by editing each page: one place to change, and no page can drift. (3) No animation library and no new dependency: motion is CSS keyframes, one scroll-driven CSS animation, and a 100-line client island (`components/site/MotionRoot.js`) for reveals, parallax, magnetic buttons and the pointer light; `test:marketing` refuses framer-motion, gsap and the like. (4) No new font: Fraunces (already self-hosted for the Glow kit) is the marketing display face with Geist for text, so nothing was downloaded and `test:fonts` is unchanged. (5) The header and footer stay light because the logo exists only as a navy wordmark on transparent; a dark header needs a white version of the logo from the owner. (6) `SiteFooter` is a named export of `components/site/SiteNav.js` rather than its own file, so the storefront layout gains no import (four suites load that layout with a fixed stub list). (7) The lime mark in the console shell and `app/icon.svg` are unchanged: the brief covered the marketing site only.
  - **Decided by:** ui-designer, on the owner's "looks cheap and old" note
  - **Slice:** marketing landing redesign (no FEATURES line)
- **Landing v3: GSAP and Lenis for the marketing home only (2026-11-26, ui-designer).** The owner found the landing page "not modern at all" and asked for studio-grade, scroll-driven motion. Two dependencies were added, each checked against its installed docs first: **`gsap` 3.15.1** (core, ScrollTrigger and SplitText; GSAP's standard no-charge licence, which has covered every plugin since 3.13) because scrubbed timelines, masked split lines and a single clock for many scroll scenes are not something to hand-roll, and **`lenis` 1.3.x** (MIT) for inertial scrolling that ScrollTrigger can follow. (1) Both are fetched with `import()` inside `components/site/MotionRoot.js`, after the page is up and only when `prefers-reduced-motion` is not set, so no store page, no console page and no other marketing page carries them; `pnpm test:marketing` fails if any other file under `app/`, `components/` or `lib/` names either package, or if MotionRoot imports them at the top. (2) Pinning is `position: sticky` frames with ScrollTrigger reading progress only (never `pin: true`, which rewraps React's nodes). (3) The stylesheet draws the finished page and the script rewinds it, so reduced motion, no script and a failed fetch all leave every word visible; the suite holds `landing.css` to hiding nothing at rest. (4) `app/marketing.css` (in `globals.css`, so on every page) now holds only the `.mk` tokens and the header and footer rules, 142 lines from 574; the landing page's surfaces are in `components/site/landing.css`, imported by `MarketingHome.js`. (5) The page's story was reordered on the owner's note: the bill, a storefront that's yours, sell more, checkout for India, speed, control, the calculator, start. `GROUPS` became `YOURS` and `SELL`; every claim kept its source. (6) The old test line "no animation library came in" now allows `gsap` and `lenis` and still refuses `framer-motion`, `motion`, `lottie-web`, `animejs` and `three`. The reference site's techniques and what was left out (WebGL, loader, page covers, marquee) are in `docs/cms-reviews/landing/motion-notes.md`.
  - **Decided by:** ui-designer, on the owner's "not modern at all" note and the session's brief (GSAP and Lenis allowed)
  - **Slice:** marketing landing v3 (no FEATURES line)
- **1.2.3: shopper sign-in codes never readable by the store's team (2026-12-16, feature-builder).** (1) The `customer_otp` subject is `Your <store> sign-in code` (as COD's). (2) Code-bearing types (`customer_otp`, `cod_otp`) are listed once in `lib/notification-codes.js` (no imports, Edge-safe). `deliverNotification` replaces a code row's body with fixed words in the same write that marks it sent; a row past the code's 10-minute life is redacted by `redactShopperCodes` (run on every code request and by a new `customer_otp_redact` job, one per store per window), and delivery of a redacted row sends nothing. Failed rows keep the body until expiry so job retries still deliver. (3) Readers: `listNotifications` (Integrations) masks digit runs in the subject of code rows; the store export masks the subject and replaces the body of code rows (even queued ones); the WhatsApp route selects no subject; no copilot or app API reads the table. (4) Like `platform_mail`, a dev-mock send (`r.mock`, never in production: `lib/mail.js` refuses to mock there, and the keep is also gated on `NODE_ENV`) keeps the body until the code expires, because the roles harness delivers within milliseconds and drills read the code from the row; a real provider send redacts in the same write. Suites test the redaction through a stubbed real provider; `scripts/support/shopper-code.js` and `latestShopperCode` read the body, never the subject.
  - **Decided by:** feature-builder, on the 1.2.3 brief
  - **Slice:** fix 1.2.3 (no FEATURES line)
- **1.2.3: a manual push revives a dead-lettered order (2026-12-16, feature-builder).** `pushOrderToShopify(id, { manual: true })` resets `sync_attempts` to 0 through an update guarded on the count just read and a pushable status, then goes through the unchanged `beginShopifySync` CAS and `findExisting` adoption, so a double-click creates one Shopify order. Passed by the console push (`orders.push`, audit diff `revived: true, previousAttempts`), the operator's `POST /api/jobs/sync-shopify` single-order push and `pnpm push:shopify <id>` (both audited only when they revive). The jobs, `enqueueShopifyPush` and the sweep never pass it.
  - **Decided by:** feature-builder, on the 1.2.3 brief
  - **Slice:** fix 1.2.3 (no FEATURES line)
