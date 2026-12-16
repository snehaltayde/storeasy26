# Storeasy backlog (from the Feature Atlas)

Built on 2026-12-16 from [platform.md](platform.md), [admin.md](admin.md) and [storefront.md](storefront.md).

## How to read this

1. Every item comes from reading the code (the three atlas files); nothing here was checked on the running app unless it says "confirmed".
2. "Fix first" lists things that look broken today; "Build next" lists what an enterprise buyer would expect and does not find. Sizes: S = under a day, M = a few days, L = a week or more.
3. Antigravity's UX findings (`UX-AUDIT-BRIEF.md`) will be merged into this list later.

Key for the Where column: `Plat` = platform.md, `Adm` = admin.md, `SF` = storefront.md. A record is written `Adm C9`; a defect from a section's "possible defects" list is written `Adm C-D7` (section C, defect D7) or `Adm B-12` (section B, defect 12).

---

## 1. Fix first: defects

### Already being fixed in release 1.2.3 (not ranked)

| # | Defect | Surface | Risk class | Who is hurt | State | Where |
|---|---|---|---|---|---|---|
| — | Shopper sign-in codes can be read on the store console's Integrations page, so an admin could sign in as any shopper. | Admin, Storefront | Privacy/security | Shoppers | In progress: 1.2.3 | SF C1, C-D1; `lib/customers.js:106-108`; `IntegrationsList.js:202` |
| — | An order that failed its Shopify push five times can never be pushed again, though the page says "push again". | Admin | Money | Founder, shopper | In progress: 1.2.3 | Adm C9, C-D1; `lib/shopify-push.js:223-224`; `orders/[id]/page.js:90` |

### Ranked defects

Sorted by risk class (money, privacy/security, data loss, broken promise, dead end, cosmetic), then by how likely each is to happen on a live store.

| # | Defect | Surface | Risk class | Who is hurt | Size | Where |
|---|---|---|---|---|---|---|
| F1 | A shopper can pay and the order is never marked paid, pushed or shipped, if the store's Razorpay webhook secret is missing or one Razorpay account serves two stores. Nothing checks Razorpay later. | Storefront | Money | Shopper, founder | M | SF B33-B37, B-D1; `lib/admin/settings.js:305-311`; `webhook/route.js:33-34,74-80`; `lib/payment-settle.js:115-119` |
| F2 | Sold-out items can be bought and charged; nothing checks stock in the cart or at checkout, and they still count towards gifts and coupon minimums. | Storefront | Money | Shopper, founder | M | SF B-D4; `lib/cart.js:278-292,407-437`; `lib/orders.js:153-346` |
| F3 | Shopify re-prices the order when it is pushed: a price changed since the last sync creates a paid Shopify order at a different total, and the console has no way to correct it. | Storefront, Admin | Money | Founder | M | SF B-D3; Adm C9, C-D2; `lib/shopify-push.js:98-110,247-264` |
| F4 | Cash-on-delivery money is not tracked: COD orders count as sales when placed, returned COD parcels are never taken off, and "paid" in Shopify never comes back. | Admin | Money | Founder | M | Adm C-D9; `lib/orders.js:51`; `lib/platform/shopify-webhooks.js:82-96` |
| F5 | Staff, who cannot publish a page, can switch on a live offer (say 90% off everything) or a live bundle with no review. | Admin | Money | Founder | S | Adm B16, B38, B-25; `authz.js:11-15`; `BundleForm.js:204` |
| F6 | Closing the payment window can lead to two orders and two charges (a late UPI approval or a second tab still pays the first one). | Storefront | Money | Shopper | M | SF B-D2; `placeOrder.js:83-86,152`; compare `lib/subscriptions/renewal.js:65-90` |
| F7 | Unpaid orders never expire: a payment days later still pays an old order, and the "Pending payment" tab only grows. | Admin, Storefront | Money | Founder, shopper | S | Adm C15, C16, C-D17 |
| F8 | Tax is left to Shopify: a shop with tax added on top makes Shopify's paid total higher than what the shopper was charged. | Storefront | Money | Founder | M | SF B46, B-D5 |
| F9 | Cancelling a paid order accepts any well-formed refund id without checking it with Razorpay, the amount, or reuse; the refunded amount is not recorded. | Admin | Money | Founder | S | Adm C12, C-D7; `order-view.js:111`; `lib/order-cancel.js:29,67-75` |
| F10 | Refunds made only in the Razorpay dashboard never show in Storeasy. | Admin | Money | Founder | S | Adm C-D19; `app/api/razorpay/webhook/route.js:52` |
| F11 | A free gift has no stock or catalog check: a removed or sold-out gift is promised, then breaks the Shopify push after the shopper paid. | Storefront, Admin | Money | Shopper, founder | S | Adm B19, B-4; SF B-D7; `effective.js:459-474`; `lib/offers/validate.js:46-47`; `lib/cart.js:359` |
| F12 | Two coupons can share one code (AI ideas are not checked either), and which one applies is left to chance. | Admin | Money | Founder | S | Adm B20, B28, B-2; `OfferEditor.js:97-100`; `store.js:83-87`; `lib/ai/copilot.js:426` |
| F13 | Coupon codes can be guessed: the cart tells a real code under its minimum apart from a wrong one, codes can be 3 letters, and there is no lockout. | Storefront | Money | Founder | S | Adm B coupon note; `engine.js:148-155` |
| F14 | The cart accepts 1.5 units or huge quantities; a crafted order can be charged or placed as COD, then fails at Shopify after money is taken. | Storefront | Money | Founder | S | SF B-D6; `lib/cart.js:408,499` |
| F15 | When the paid amount or currency does not match, the money stays captured, the order stays unpaid, and nobody is told. | Storefront | Money | Shopper | S | SF B-D8; `webhook/route.js:90-96` |
| F16 | Moving between two paid Storeasy plans can bill the founder twice (no proration). Waiting: paid plans are not live yet. | Platform | Money | Founder | M | Plat 4.3, gap 4; `billing.js:334` |
| F17 | Billing says "Razorpay set up" without the webhook secret, so every plan payment notice would be refused. Waiting: paid plans are not live yet. | Platform | Money | Operator, founder | S | Plat 4.1, defect 2; `lib/platform/razorpay-billing.js:10-11,73-74` |
| F18 | The old demo offers (BEAST10, FLAT200, SOLO25) are created switched on if the legacy migrate script is pointed at a live database. | Admin | Money | Founder | S | Adm B-7; `scripts/migrate.js:70-80`; `engine.js:9,131` |
| F19 | Saving an offer from a script without "on/off" switches it on, and without dates clears its schedule. | Admin | Money | Founder | S | Adm B22, B-3; `offers/[id]/route.js:51-53` |
| F20 | Two offers of the same kind of priority apply in random order; the founder cannot rank them. | Admin | Money | Founder | S | Adm B29, B-5; `offerFormModel.js:23`; `store.js:83-87` |
| F21 | Insights can spend past its AI budget when clicked twice quickly, and ignores the Copilot off switch. | Admin | Money | Operator | S | Adm E-D5; `lib/ai/insights.js:211-242` |
| F22 | The duplicate-order check rounds to 2 decimals, which is wrong for currencies with 0 or 3. | Storefront | Money | Founder | S | SF B-D10; `lib/orders.js:98` |
| F23 | The support entry path may accept the shared setup password's cookie and record the wrong person as the one who acted. Check first. | Platform, Admin | Privacy/security | Founder, operator | S | Plat 7.2, defect 1; `lib/admin-auth.js:120-124`; `lib/platform/support.js:268-270` |
| F24 | A store that has never opened may still give its catalog (names, prices, photos) to direct requests and search. | Storefront | Privacy/security | Founder | S | SF A6, A-D1; `quiz/[slug]/page.js:12-26` |
| F25 | Erasing a shopper's data leaves pieces behind: privacy request rows, contact messages, return reasons, copies sent to the store, old sign-in codes. | Admin, Storefront | Privacy/security | Shopper | M | Adm C37, C-D12; SF C32, C-D2, C-D21; `lib/privacy.js:29-54,76-195` |
| F26 | The cookie banner ticks analytics and marketing for the shopper by default. | Storefront | Privacy/security | Shopper | S | SF A5, A-D22; `ConsentBanner.js:16-17` |
| F27 | Marketing emails go out based on the cookie banner's ads choice, not consent to email, and carry no unsubscribe link. | Storefront, Admin | Privacy/security | Shopper | S | SF C33, C-D5; Adm B-23; `lib/automations.js:215-219` |
| F28 | Abuse limits (sign-in, coupons, contact, reviews, search, COD orders) are counted per server, so the real limits are much looser; no bot control. | Storefront, Admin | Privacy/security | Founder | S | SF A-D21, B-D9, C-D18; Adm D-13, E-D11; `lib/rate-limit.js:54-110` |
| F29 | Anyone can lock a team member or a shopper out by repeating sign-in or code requests for their email; the shopper is still told "Code sent". | Admin, Storefront | Privacy/security | Founder, shopper | M | Adm D-5; SF C-D7; `login/route.js:45`; `lib/customers.js:88-91` |
| F30 | The audit trail has holes and noise: settings rows hold no values, failed sign-ins and sign-outs go unrecorded, writes can be lost, and one row per autosave buries real changes. | Platform, Admin | Privacy/security | Founder, operator | M | Plat facts; Adm A-D4, A-D5, C-D20, D-10, D-11, D-17; `audit.js:64-67`; `settings/route.js:61-71`; `documents-api.js:531` |
| F31 | The read-only support role, and operators under a support grant, see every coupon code in full. | Admin | Privacy/security | Founder | S | Adm B15, coupon note; `authz.js:19` |
| F32 | The "Setup sign-in password" card says other sessions were signed out; they were not, and the value is unused once a store has members. | Admin | Privacy/security | Founder | S | Adm D29, D-3; `SaveBar.js:49`; `login/route.js:77-80` |
| F33 | The quiz can send a store-branded email to any address a visitor types, with no captcha or confirmation. | Storefront | Privacy/security | Founder | S | Adm B45, B-15; `app/api/quiz/[slug]/route.js:18-61` |
| F34 | WhatsApp sign-up trusts any typed number, so someone can sign another person up for order messages. | Storefront | Privacy/security | Shopper | S | Adm E-D14; SF C-D4; `consent.js:109`; `app/api/account/messaging/route.js:42` |
| F35 | A forwarded order confirmation link shows name, email and address; order links fall back to the Razorpay secret when the store has no link secret. | Storefront | Privacy/security | Shopper | S | SF C14, C-D6, B-D14; `lib/orders.js:533` |
| F36 | WhatsApp consent boxes appear on stores with no WhatsApp app, and the account "offers and cart reminders" switch feeds nothing. | Storefront | Privacy/security | Shopper | S | SF C19, C21, C-D17 |
| F37 | A store admin can send invite emails to any address with no hourly cap. | Admin | Privacy/security | Storeasy (sender reputation) | S | Adm D41, D-14; `team/route.js:113-134` |
| F38 | Password reset allows weaker passwords than invites; old reset links stay valid and work on any store's address. | Admin | Privacy/security | Founder | S | Adm D-4, D-13; `reset/route.js:22`; `recover/route.js:44` |
| F39 | Signing out can fail quietly and leave the session alive on the server. | Admin | Privacy/security | Founder | S | Adm D7, D-15 |
| F40 | The public search loads a search key that can also change and delete the index. | Storefront | Privacy/security | Founder | S | SF A44, A-D17; `typesense-search.js:39,89` |
| F41 | Shoppers can find products by the founder's internal Shopify tags. | Storefront | Privacy/security | Founder | S | SF A-D18; `facets.js:15-17` |
| F42 | Review-request emails are sent as order mail, so they skip the marketing-consent rule. | Admin | Privacy/security | Shopper | S | Adm C-D18; `reviews/sweep.js:76` |
| F43 | Raw internal error text is shown on the Shopify connect fail page and returned by payment checks. | Platform, Storefront | Privacy/security | Operator | S | Plat 2.14, defect 7; `connect/shopify/callback/route.js:137-139`; SF B-D13; `lib/payment-settle.js:106` |
| F44 | Deleting a photo leaves the file in storage; staff can delete files. | Admin | Privacy/security | Founder | S | Adm A34, A-D7, A-D11; `lib/media.js:386`; `media/route.js:124` |
| F45 | An order placed with a mistyped email becomes visible to whoever owns that address (items and totals, not address). By design. | Storefront | Privacy/security | Shopper | S | SF C2, C-D8 |
| F46 | Tracking links from Shopify go onto order pages unchecked. | Storefront | Privacy/security | Shopper | S | SF C-D20; `lib/order-projection.js:91` |
| F47 | Staff can end or pause an A/B test that only an admin may start. | Admin | Privacy/security | Founder | S | Adm B-20, B-26 |
| F48 | Catalog sync deletes products Shopify stops sending, with no preview and no list of what went. | Admin | Data loss | Founder | M | Adm B7, B-12; `lib/sync.js:914-946` |
| F49 | Offers, bundles, quizzes and automations are deleted for good (the rule says archive); deleting a bundle does not check live pages. | Admin | Data loss | Founder | M | Adm B26, B36, B42, B-6; `store.js:303` |
| F50 | Refund and shipment copies from Shopify are rewritten one row at a time; a crash or two updates at once can drop refunds. | Admin | Data loss | Founder | S | Adm C-D6; `lib/order-projection.js:102-105` |
| F51 | Two staff can approve and reject the same return, and one order can get two open return requests. | Admin, Storefront | Data loss | Founder | S | Adm C-D4; SF C-D12; `lib/returns.js:36-44,114-123` |
| F52 | "Resend invite" removes the old invite before the new one exists; a failure loses it. | Admin | Data loss | Founder | S | Adm D42, D-15 |
| F53 | The editors offer sections that never appear on the live store (ten kinds on pages, campaigns and journal posts; most on layouts; all on the collection layout). | Admin, Storefront | Broken promise | Founder | M | Adm A2, A40, A-D1, A-D2; SF A36; `lib/content/documents-reader.js:348-416`; `resolve.js:526` |
| F54 | Made-up claims publish as fact: sample press quotes, social handles, "Pan-India dispatch", theme home copy, and privacy promises with nothing behind them. | Admin, Storefront | Broken promise | Founder, shopper | M | Adm A38, A-D3, A-D6; `lib/content/templates.js:155-165`; `flagships.js:34-40`; `ui-kit-styles.js:239-250` |
| F55 | The confirmation page says "A confirmation was sent to your email"; Storeasy sends none. | Storefront | Broken promise | Shopper | S | SF B UI, C34, C-D9; `checkout/confirmation/[orderId]/page.js:70` |
| F56 | The newsletter says "You are on the list" but only files a contact message; there is no list, and sign-ups use up the contact form's limit. | Storefront | Broken promise | Founder, shopper | M | Adm A-D10; SF A31, A-D19, C31, C-D3, C-D10; `NewsletterClient.js:20-30` |
| F57 | Return decisions, store-side cancels and subscription pauses tell the shopper nothing, though the dialog says the shopper is told. | Admin, Storefront | Broken promise | Shopper | M | Adm C-D5; SF C-D13; `ReturnsList.js:42-44`; `lib/returns.js:112-126` |
| F58 | The product page "Shipping & exchanges" tab promises returns on every store, whatever its policy says. | Storefront | Broken promise | Founder, shopper | S | SF A49, A-D16; `PdpTabs.js:67-72` |
| F59 | Confirmation and status pages leave out the prepaid discount, so the lines do not add up to the total. | Storefront | Broken promise | Shopper | S | SF B-D11; `checkout/confirmation/[orderId]/page.js:95-122` |
| F60 | The Terms and Pricing pages say founders can cancel; the console has no cancel button. | Platform, Admin | Broken promise | Founder | S | Plat 4.5, 4.11, gap 3; Adm D47 |
| F61 | The promo bar countdown restarts on every page load (false urgency), and "dismiss" is forgotten. | Storefront | Broken promise | Shopper | S | Adm A-D9; SF A16, A-D8; `PromoBarClient.js:16-23` |
| F62 | Adding a brand or price filter on a collection drops the founder's pinned order, sale badges and "from" prices. | Storefront | Broken promise | Founder | M | SF A38, A-D2; `collections/[handle]/page.js:74-117` |
| F63 | A WhatsApp message Meta refuses is never retried but shows "Delivered"; the cart reminder is marked done. | Admin, Storefront | Broken promise | Shopper, founder | S | Adm E-D1; `lib/messaging/whatsapp.js:187-194,249` |
| F64 | An automation with no support email set is recorded as "Sent" and counts against the daily cap. | Admin | Broken promise | Founder | S | Adm B-21; `automations.js:259` |
| F65 | The staff-seat meter shows a limit that is never counted; a sixth invite on a two-seat plan goes through. | Admin | Broken promise | Storeasy | S | Adm D46, D-2; `billing-view.js:56` |
| F66 | Report numbers can be wrong without saying so: refunds outside the window, silent sampling, top products ignore refunds, tests count orders not people and count cancelled COD. | Admin | Broken promise | Founder | M | Adm B-18, C-D8, C-D14; `lib/reporting.js:28,57-65,282-325` |
| F67 | Hidden collections still show in the automatic menu, the footer, the sitemap and by link. | Storefront | Broken promise | Founder | S | SF A37, A-D10; `layout.js:90-96` |
| F68 | Overseas shoppers see rupee prices in some places (wishlist, bundle page, shop the look, paired items, price filter bands). | Storefront | Broken promise | Shopper | S | SF A-D3, A-D4, A-D5, A-D6, C-D14; `WishlistPage.js:12`; `bundles/[slug]/page.js:50` |
| F69 | The returns window counts from the order date and allows a return before delivery; the founder cannot set it. | Storefront, Admin | Broken promise | Shopper, founder | S | SF C24, C-D11; `lib/returns.js:23` |
| F70 | Replying "CANCEL" on WhatsApp quietly unsubscribes the shopper instead of cancelling anything. | Storefront | Broken promise | Shopper | S | SF C-D16; `lib/messaging/whatsapp.js:259` |
| F71 | A live bundle stays on when one of its items sells out, and the founder is not told. | Admin | Broken promise | Founder, shopper | S | Adm B34, B-8 |
| F72 | Nothing ever marks a store "Offboarded", and Resume is still offered on a store that was offboarded. | Platform | Broken promise | Operator | S | Plat 2.11, defect 6; `LifecycleCard.js:321`; `storesWords.js:10` |
| F73 | Renaming a store changes only one of its two names; the switcher, invites and platform show the old one. | Admin | Broken promise | Founder | S | Adm D28, D-7; `settings/route.js:55` |
| F74 | WhatsApp "Connected" and Shiprocket settings are judged by filled-in fields, not a real test. | Admin | Broken promise | Founder | S | Adm E31, E38, E-D13; `whatsapp.js:167-170` |
| F75 | The Trust page hard-codes "406 checks", and the Integrations page makes fixed claims. | Platform | Broken promise | Storeasy | S | Plat 9, defect 8, gap 26; `app/(storefront)/trust/page.js` |
| F76 | The Meta pixel counts a page view only on the first page, which can skew ad data. | Storefront | Broken promise | Founder | S | SF A69, A-D20; `Pixels.js:32` |
| F77 | Apps: uninstall says settings are cleared (they are kept); Reviews and Subscriptions screens keep working after uninstall; app blocks can be edited while the app is off. | Admin | Broken promise | Founder | S | Adm E-D7, E-D8, E-D10 |
| F78 | The "Primary" domain badge does nothing; there is no redirect to it. | Admin | Broken promise | Founder | S | Adm D34, D-8; `domains.js:131-141` |
| F79 | The Free-plan confirm says "from the next cycle" but usually switches at once. | Admin | Broken promise | Founder | S | Adm D47, D-12; `billing.js:290-302` |
| F80 | App sending is throttled so tightly that a busy sale delays order WhatsApp messages and webhooks by hours. | Admin | Broken promise | Shopper, founder | S | Adm E-D4; `lib/platform/worker.js:70-74` |
| F81 | Smaller misleading words: 5 slides but 3 images; "Track it" without tracking; fixed "card / UPI / netbanking"; quiz leads "seen in console"; "clone it" with no clone; 2FA code "shown once" too early. | Admin, Storefront, Platform | Broken promise | Founder, shopper | S | Adm A-D12, A-D16, A-D17, B UI, B-16; SF B UI, C UI; Plat 1.2, defect 12 |
| F82 | Disconnecting Shopify strands the store: every screen says "reconnect from step 1", and step 1 has nothing to press. | Admin | Dead end | Founder | S | Adm D18, D50, D-1; `steps.js:125`; `ConnectPanel.js` (about line 110) |
| F83 | Phone visitors get no menu on two of the four header styles. | Storefront | Dead end | Shopper | S | SF A3, A-D7; `Header.js:153,198` |
| F84 | Guest order links stop working after 30 days and there is no order lookup. | Storefront | Dead end | Shopper | S | SF C14, C15, B-D15; `lib/orders.js:526` |
| F85 | Lists stop silently: returns at 50 (badge undercounts), reviews 50, subscriptions 100, privacy 50, shopper orders 25, platform job queue 50. | Admin, Storefront, Platform | Dead end | Founder, shopper, operator | M | Adm C-D3, C-D11; SF C-D15; Plat 6.1, defect 13 |
| F86 | When a product or collection link name changes in Shopify, the old address shows "not found". | Storefront | Dead end | Shopper, founder (search traffic) | M | SF A64, A-D12 |
| F87 | "Confirming your payment" never refreshes or offers a retry; a pending order has no "pay now". | Storefront | Dead end | Shopper | S | SF B UI |
| F88 | Checkout errors (bad PIN code, country not served, store closed) all show one vague sentence. | Storefront | Dead end | Shopper | S | SF B-D12; `lib/shopper-errors.js:21-27` |
| F89 | A subscription paused by the store has no end date and no way for the store to resume it. | Admin | Dead end | Founder, shopper | S | Adm C20, C-D10; `lib/subscriptions/actions.js:146` |
| F90 | AI budget: a cut-off call holds the day's budget and shows "Running" forever; the error says "ask Storeasy", who have no control to raise it. | Admin, Platform | Dead end | Founder | S | Adm E-D2, E-D3; `lib/ai/provider.js:83-96`; `budget.js:94` |
| F91 | Screens slow down as a store grows (media picker, page list, offers, bundles, quiz, erase, subscriptions, setup counts, Copilot's 200-product picker). | Admin, Storefront | Dead end | Founder | L | Adm A-D8, A-D14, B-9, B-13, B-14, B-17, C-D13, C-D21, D-16, E-D6; SF A-D11 |
| F92 | Help links send founders to a storeasy.app email address; the live site is storeasy.in, and there is no ticket form. | Admin | Dead end | Founder | S | Adm D39, D-9; `HelpPanel.js:45` |
| F93 | The default hero's second button jumps to a section that may not exist. | Storefront | Dead end | Shopper | S | SF A14, A-D23 |
| F94 | Accessibility gaps: no skip link, pop-ups that lose keyboard focus, carousels with no pause, tabs without arrow keys. | Storefront | Dead end | Shopper | M | SF A-D25 |
| F95 | Operator dead ends: old panel names, a 404 at /platform/stores, a runbook command that does not exist, a Costs page that can crash, signup buttons when signup is closed, pages that wait 50 s. | Platform | Dead end | Operator | S | Plat defects 3, 5, 9, 11; Plat "UI with no working backend" |
| F96 | Signing in drops the page you were trying to open. | Admin | Dead end | Founder | S | Adm D-18; `LoginForm.js:38` |
| F97 | The founder's first-screen link can be used up by an error, then says "expired". | Admin | Dead end | Founder | S | Adm D-6; `handoff/route.js:36` |
| F98 | The quiz can hang on "Matching…" after a network blip. | Storefront | Dead end | Shopper | S | SF A59, A-D11; `QuizRunner.js:30-44` |
| F99 | During a database hiccup, a signed-in shopper is shown the sign-in form. | Storefront | Dead end | Shopper | S | SF C-D19; `lib/customers.js:178` |
| F100 | A stuck automation run cannot be retried; the returns-rule test run uses an order instead of a return. | Admin | Dead end | Founder | S | Adm B-22, B-24 |
| F101 | "Edit address" on an app webhook cannot change which events it gets. | Admin | Dead end | Founder | S | Adm E11, E-D12 |
| F102 | The Reviews screen stays empty forever when the Reviews app is not installed. | Admin | Dead end | Founder | S | Adm C UI list |
| F103 | The editorial product layout hides the 6th photo onwards. | Storefront | Dead end | Shopper | S | SF A-D15 |
| F104 | Every store shows the Storeasy lime bolt as its browser icon and app icon. | Storefront | Cosmetic | Founder | S | SF A11, A-D24 |
| F105 | Sitemaps miss marketing, legal and bundle pages, and include empty collections and search. | Platform, Storefront | Cosmetic | Founder, Storeasy (search) | S | Plat defect 10; SF A67, A-D9; `app/sitemap.js` |
| F106 | After a rebrand, the offline page and install name stay old. | Storefront | Cosmetic | Founder | S | SF A10, A-D13 |
| F107 | The product breadcrumb differs from what search engines are told. | Storefront | Cosmetic | Founder | S | SF A-D14 |
| F108 | "Warning" alerts look like critical ones. | Platform | Cosmetic | Operator | S | Plat 8.4, defect 4; `jobs.js:196`; `lib/alerts.js:12,25` |
| F109 | Small console slips: unreachable saved-templates page, stale alt text, odd order search, rolling dashboard window, a late-payment flag that never clears, a hard-coded "verified buyer", stale app versions. | Admin, Storefront | Cosmetic | Founder | S | Adm A-D13, A-D15, C-D15, C-D16, C-D22, E-D9, E-D15, E-D16; SF C-D22 |

Not ranked as defects: test-coverage holes (Adm B-19, B-27, B-28, D-19) and stale docs (Adm C-D23). They belong to the verification work, not the product.

---

## 2. Build next: themes

### T1. Operator console: roles, audit, health and alerts

Today anyone with console access can erase data, move money or switch off checkout, and problems reach founders before they reach Storeasy.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T1.1 | Operator roles (for example support, billing, admin), checked on every risky action. | Platform | High | L | — | Plat facts, 1.5, gap 1 |
| T1.2 | Manage operators in the console: list, invite, disable, reset password or 2FA. | Platform | High | M | T1.1 | Plat 1.5, gap 1 |
| T1.3 | A platform audit screen that answers "who did what", including platform-wide actions. | Platform | High | M | F30 | Plat 8.1, gap 8 |
| T1.4 | Health dashboard, error viewer and alert inbox; alerts routed and switched on in production. | Platform | High | L | — | Plat 8.2-8.4, gap 14 |
| T1.5 | Job tools: detail, filters, bulk retry and force run, so a stuck order push or sync can be fixed from the console. | Platform | High | M | — | Plat 6.1, 6.2, gap 9 |
| T1.6 | Support access the merchant approves, with a record of what support looked at. | Platform, Admin | Medium | M | T1.3 | Plat 7.1-7.3, gap 16; Adm D45 |
| T1.7 | Operator sign-in extras: SSO, passkeys, recovery codes, session list, "sign out everywhere". | Platform | Medium | M | T1.2 | Plat 1.1-1.4, gap 15 |
| T1.8 | A list of every feature switch and kill switch, so nobody has to remember keys in an incident. | Platform | Medium | S | — | Plat 5.1, gap 10 |
| T1.9 | Public status page and incident email to merchants. | Platform | Medium | M | T1.4 | Plat 5.2, gap 11 |
| T1.10 | Founder-visible health of sync and app deliveries: last run, errors, a notice even when the page is closed. | Admin | Medium | M | T1.4 | Adm B7, B12, E gap 3 |
| T1.11 | A button for operators to connect a store's Shopify, with an audit row. | Platform | Medium | S | — | Plat 2.14, gap 21 |
| T1.12 | A leads screen for sales enquiries from the marketing site. | Platform | Medium | S | — | Plat 9.1, gap 7 |
| T1.13 | Gradual rollouts for switches (percentage or segment) and restore after an emergency off. | Platform | Low | M | T1.8 | Plat 5.1, gap 24 |

### T2. Billing that enforces plans

Plans differ only in price today and paid plans cannot be bought, so Storeasy cannot earn or upsell.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T2.1 | Switch on paid plans in production, with one real end-to-end payment proved. | Platform | High | S | F17 | Plat facts (env), 4.3, 4.9; Adm D47 |
| T2.2 | Enforce plan limits (orders, seats, usage), with operator overrides that really apply. | Platform, Admin | High | M | — | Plat 4.8, 4.11, gap 2; Adm D46, D gap 11; Adm B gap 10 |
| T2.3 | Invoices and receipts with GST for Storeasy's own charges, and emails when a payment fails. | Platform, Admin | High | L | T2.1 | Plat 4.3, 4.7, 4.9, gap 12; Adm D48, D gap 5 |
| T2.4 | Founder self-serve plan changes: cancel, pause, choose a downgrade date, annual billing. | Admin | High | M | T2.1, F60 | Adm D47; Plat 4.5 |
| T2.5 | Trials, coupons, private enterprise plans and per-store pricing that do not show on /pricing. | Platform | Medium | M | T2.1 | Plat 4.6, gap 13 |
| T2.6 | Keep the plan chosen on /pricing through signup. | Platform | Medium | S | — | Plat 9, gap 20 |
| T2.7 | A business view: annual revenue, churn, failed payments, margin per store, CSV export. | Platform | Medium | M | T2.1 | Plat 4.1, 4.2, 4.10, gap 22 |
| T2.8 | Billing contact and payment-method update for the founder. | Admin | Low | S | T2.1 | Adm D gap 5 |

### T3. Domains and store lifecycle

Custom domains are a core promise, and a cancelled store's data is kept forever with no clean end.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T3.1 | A domain screen for operators with one checked way to add a domain, automatic hookup to hosting, and certificate status. | Platform | High | L | — | Plat 2.8, 2.15, gap 6 |
| T3.2 | Founders add and connect their own domain, and the primary domain redirects. | Admin | High | M | T3.1 | Adm D34, D gap 10; F78 |
| T3.3 | A proper offboarded state: final deletion after a retention period, owner notice, payment plan cancelled. | Platform | High | M | F72 | Plat 2.11, gap 5 |
| T3.4 | Store export that runs in the background, keeps a history, and includes CSV and media. | Platform | Medium | M | — | Plat 2.10, gap 17 |
| T3.5 | Bulk actions and CSV export on platform lists. | Platform | Medium | M | — | Plat gap 19 |
| T3.6 | Fleet pages that stay fast as stores are added (no opening every store's database on each load). | Platform | Medium | M | — | Plat 2.2, 4.10, 6.4, gap 18 |
| T3.7 | Founder setup without an operator: connect Shopify without an operator-prepared app. | Admin | Medium | L | — | Adm D18, D gap 10 |
| T3.8 | Scheduled maintenance and suspend windows, fleet-wide maintenance, owner notice. | Platform | Low | S | — | Plat 2.5, 2.6, gap 25 |
| T3.9 | New store: pick a plan and a domain at creation; failures name the step that failed. | Platform | Low | S | T2.1, T3.1 | Plat 2.12, 2.13 |
| T3.10 | Secret rotation with a grace window and a "last rotated" record. | Platform | Low | S | — | Plat 2.7 |

### T4. Order emails, newsletter and consent

Shoppers get no email after they buy, and the newsletter collects addresses nobody can mail.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T4.1 | Order emails: confirmation, shipped, delivered, cancelled, refunded, return decision. | Storefront, Admin | High | M | — | SF C34, C25, gap 1; Adm C34, C gap 4 |
| T4.2 | Store-branded email templates the founder can edit, an email log per order, and a resend button. | Admin | High | M | T4.1 | Adm C34 |
| T4.3 | "New order" alert to the founder, and settings for who gets which email. | Admin | High | S | T4.1 | Adm C gap 4, D gap 8, D14, D51 |
| T4.4 | A real newsletter list: consent record, double opt-in, unsubscribe, export. | Storefront, Admin | High | M | F56 | SF C31, C33, gap 3 |
| T4.5 | Unsubscribe and preferences page for all marketing mail; handle bounces and complaints. | Storefront | High | M | T4.4 | SF C33, A77; Adm C34 |
| T4.6 | Abandoned cart and unpaid checkout reminders by email (not only WhatsApp). | Storefront | High | M | T4.1 | SF B checkout gaps; Adm B gap 8 |
| T4.7 | Automations: shipped, delivered, refund and review triggers, delays, merge fields, visible to staff. | Admin | Medium | M | T4.2 | Adm B54-B60, B gap 8 |
| T4.8 | A text-message provider for COD codes and order messages in production. | Storefront | Medium | M | — | SF B28; Adm C34 |

### T5. Refunds, returns and order management

Every refund is done by hand in Razorpay and Shopify today, and the console can only view, push and cancel.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T5.1 | Refund from the console: full, partial, cancel-and-refund, refund a return, through Razorpay. | Admin | High | L | F9, F10 | Adm C11, C12, C14, C gap 1 |
| T5.2 | Fix a total mismatch from the console (accept Shopify's total, cancel there, re-price) and alert the founder when a push fails. | Admin | High | M | F3 | Adm C9, C-D2, C gap 6 |
| T5.3 | Edit an order (items, address, shipping); notes, tags and a timeline of who did what. | Admin | High | M | — | Adm C4, C6, C gap 2, C gap 10 |
| T5.4 | Shipping work: create shipments, labels and packing slips; mark COD collected; a returned-to-origin state. | Admin | High | L | T13.3 | Adm C17, C gap 2 |
| T5.5 | Shopper self-service: cancel before dispatch, return single items, exchange, change address. | Storefront | High | L | T5.1 | SF C5, C24, C25, gap 2 |
| T5.6 | Order lookup for guests by email and order number. | Storefront | High | S | F84 | SF C14, C15, gap 5 |
| T5.7 | Resend a payment link for an unpaid order. | Admin | Medium | S | F7 | Adm C15, C16, C gap 6 |
| T5.8 | Subscriptions run by the store: resume, skip, change; recurring revenue and churn view. | Admin | Medium | M | F89 | Adm C20, C21, C gap 7 |
| T5.9 | Reviews: import, photos, edit and delete, auto-approve rules, paging. | Admin | Low | M | — | Adm C22-C25, C gap 8 |

### T6. Tax, GST, invoices and legal pages

Indian shoppers and B2B buyers expect GST on the bill and an invoice, and Storeasy computes no tax at all.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T6.1 | Tax in Storeasy: GST rates, tax lines at checkout that match what Shopify records. | Storefront, Admin | High | L | F8 | SF B46, B checkout gaps |
| T6.2 | GST invoices for shoppers: numbering, download from the account and the order email. | Storefront, Admin | High | M | T6.1, T4.1 | Adm C gap 2; SF C gap 2 |
| T6.3 | Store legal profile: legal name, GSTIN, PAN, registered address, grievance officer. | Admin | High | S | — | Adm D28, D gap 5 |
| T6.4 | Capture a buyer's GSTIN at checkout. | Storefront | Medium | S | T6.1 | SF B checkout gaps |
| T6.5 | More policy starters: shipping, terms of sale, cookies, grievance and contact, seller details. | Admin | Medium | S | T6.3 | Adm A38 |

### T7. Checkout and payments resilience

Checkout is where money is lost: no stock hold, no fraud checks, and only the basic Razorpay flow.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T7.1 | COD fraud checks: order speed limits, blocklists, a simple risk score. | Storefront | High | M | F28 | SF B checkout gaps, B49 |
| T7.2 | Hold stock while a shopper pays. | Storefront | Medium | M | F2 | SF B checkout gaps |
| T7.3 | Partial COD (pay an advance online). | Storefront | Medium | M | — | SF B checkout gaps |
| T7.4 | Delivery choices: more than one shipping rate, delivery date, order notes, gift message. | Storefront | Medium | M | — | SF B checkout gaps |
| T7.5 | Express checkout with a prefilled phone sign-in. | Storefront | Medium | L | T10.7 | SF B checkout gaps |
| T7.6 | Show only the payment methods the store has switched on. | Storefront | Low | S | — | SF B UI |
| T7.7 | Street address suggestions and checks. | Storefront | Low | M | — | SF B checkout gaps |

### T8. Catalog sync and stock

Sync is a manual all-or-nothing button with no daily safety net, so stock and prices drift from Shopify.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T8.1 | A daily full sync, a stock-change feed from Shopify, and a warning when the last full sync is old. | Admin | High | S | — | Adm B12, B13, B-10, B-11 |
| T8.2 | Shopify connection health: permissions granted, key health, re-register notices, disconnect and switch store. | Admin | High | M | F82 | Adm B11, B12 |
| T8.3 | Sync history, skipped items, a preview before products are removed, and a cancel button. | Admin | Medium | M | F48 | Adm B7, B gap 4 |
| T8.4 | Resync one product or collection; a "rebuild search" button and search health. | Admin | Medium | S | — | Adm B7, B10 |
| T8.5 | A richer catalog screen: sort, filters, images, CSV export, bulk actions. | Admin | Medium | M | — | Adm B1-B3, B gap 9 |
| T8.6 | Show where a product is used (offers, bundles, quizzes) and how it sells. | Admin | Medium | S | — | Adm B2 |
| T8.7 | Warn when a sync removes a tag a quiz uses or a collection an offer targets. | Admin | Medium | S | — | Adm B27, B44 |
| T8.8 | Sync settings (how often, what to import), and staff can see sync status. | Admin | Low | S | — | Adm B8 |
| T8.9 | Preview a collection's real order with pins, and warn on a sold-out pin. | Admin | Low | S | — | Adm B4, B5 |

### T9. Customers and reporting

The customer data exists but no screen shows it, and founders cannot answer "who buys, what sells, which offer worked".

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T9.1 | Customer list and profile: orders, spend, addresses, subscriptions, reviews, returns, notes, tags. | Admin | High | L | — | Adm C40, C gap 3 |
| T9.2 | Order and subscription list tools: date filters, saved views, bulk actions, CSV export. | Admin | High | M | — | Adm C1, C2, C gap 5 |
| T9.3 | Reports: any date range, comparisons, revenue by product, channel and payment, cash collected, scheduled reports. | Admin | High | M | F4, F66 | Adm C26, C30-C32, C gap 5 |
| T9.4 | Selling reports: uses, discount given and revenue per offer and code; bundle sales; quiz results and leads; test revenue. | Admin | High | M | T9.3 | Adm B gap 2 |
| T9.5 | Customer segments, lifetime value and repeat rate. | Admin | Medium | M | T9.1 | Adm C gap 3 |

### T10. Sign-in security, roles and data rights

These are the first questions in any enterprise security review, and India's data law gives shoppers rights with deadlines.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T10.1 | Two-step sign-in (authenticator app, passkeys, recovery codes) for store teams. | Admin | High | M | — | Adm D gap 1 |
| T10.2 | Session list, "sign out everywhere", idle timeout, change password, profile, new-device alert. | Admin | High | M | F39 | Adm D gap 2 |
| T10.3 | Finer roles and approvals for risky changes, including a split between editing an offer and putting it live. | Admin | High | M | F5 | Adm D40, D gap 3; Adm B gap 1 |
| T10.4 | Data-rights tools: founder-started erase and export, deadline marker, shopper "download my data" and "delete my account". | Admin, Storefront, Platform | High | M | F25 | Plat 6.3, gap 23; Adm C36-C38, C gap 9; SF C32, gap 4 |
| T10.5 | Audit log export, retention setting and full before-and-after values. | Admin | Medium | M | F30 | Adm D gap 4 |
| T10.6 | Single sign-on (SAML, OIDC), joining by company email domain, user provisioning. | Admin | Medium | L | T10.1 | Adm D gap 1 |
| T10.7 | More shopper sign-in options: phone code, passkey; device list. | Storefront | Medium | M | — | SF C1-C3, gap 4 |
| T10.8 | Founder export of store data (settings, team, orders, audit). | Admin | Medium | M | T3.4 | Adm D gap 7 |

### T11. Publishing and content tools

Founders and agencies expect review, shareable previews and content that scales past a few pages.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T11.1 | Approval workflow: request a review, comment, approve, notify on publish. | Admin | High | L | T10.3 | Adm A6, A14, A gap 2 |
| T11.2 | A preview link for people without a login, plus phone preview by QR code. | Admin | High | M | — | Adm A19, A gap 3 |
| T11.3 | Publish checks for sample copy, broken images and accessibility. | Admin | High | S | F54 | Adm A14 |
| T11.4 | SEO fields per page (title tag, share image, hide from search, canonical) and a store favicon and share image. | Admin, Storefront | High | M | — | Adm A4, A10, A gap 6; F104 |
| T11.5 | Content at scale: paged lists, folders, tags, bulk actions, duplicate page, page templates. | Admin | Medium | M | F91 | Adm A9, A20, A30, A35, A gap 4 |
| T11.6 | Store-wide restore point and timeline, scheduled take-offline, undo for product content. | Admin | Medium | M | — | Adm A8, A15, A16, A gap 7 |
| T11.7 | Proper row editors for slides, badges and table rows; click to place "shop the look" pins. | Admin | Medium | M | — | Adm A3 |
| T11.8 | Media library: folders, tags, bulk actions, used/unused filter, replace in place, crop, video and PDF. | Admin | Medium | M | — | Adm A30, A31 |
| T11.9 | Journal images, categories and authors; collection descriptions and banners. | Admin, Storefront | Low | M | — | Adm A10, A12; SF gap 9 |
| T11.10 | Footer social and payment icons; editable product shipping tab. | Storefront | Low | S | F58 | SF gap 9 |
| T11.11 | Side-by-side visual diff in the publish review. | Admin | Low | M | — | Adm A17 |

### T12. Offers, bundles and selling tools

Offers move money live on save with no guard rails, and coupons lack the limits every Indian D2C brand uses.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T12.1 | Offer review: draft, approve, then live. | Admin | High | M | T10.3 | Adm B16, B gap 1 |
| T12.2 | Coupon limits: total and per-customer caps, first order only, minimum quantity, product or collection scope, exclusions, free-shipping codes. | Admin | High | M | — | Adm B16, B20, B gap 1 |
| T12.3 | Single-use and bulk codes; influencer attribution. | Admin | Medium | M | T12.2 | Adm B20 |
| T12.4 | Rank offers and control stacking; several targets and variant picks per offer. | Admin | Medium | M | F20 | Adm B27, B29, B gap 5 |
| T12.5 | Archive, duplicate, import and export for offers, bundles, quizzes and automations. | Admin | Medium | M | F49 | Adm B gap 3 |
| T12.6 | Bundles: mix and match, percent off, stock limit. | Admin | Medium | M | F71 | Adm B33, B34 |
| T12.7 | Free gift choices and per-customer limits on "buy X get Y". | Admin | Low | S | F11 | Adm B17, B19 |
| T12.8 | Cart nudges the founder can switch off and reword. | Admin | Low | S | — | Adm B30 |
| T12.9 | Quizzes with branching, result copy, images, a schedule and visible leads. | Admin | Low | M | — | Adm B39-B45, B gap 7 |
| T12.10 | A/B tests beyond the home hero: more targets, revenue metric, traffic split, clone. | Admin | Low | L | T9.4 | Adm B46-B53, B gap 6 |

### T13. Apps, messaging and AI controls

Enterprise buyers ask what the AI and the apps can touch and cost, and WhatsApp and courier links are unproven end to end.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T13.1 | AI controls: per-store budget set by operators, spend in rupees, alerts, a record of prompts and what was written, Insights under the off switch. | Admin, Platform | High | M | F21, F90 | Adm E gap 1 |
| T13.2 | WhatsApp: connection test, template sync and status from Meta, delivery receipts. | Admin | High | M | F63, F74 | Adm E31, E32, E gap 5 |
| T13.3 | Shiprocket: connection test, create shipments and labels, failed-delivery and return handling. | Admin | Medium | L | F74 | Adm E38, E gap 5 |
| T13.4 | App delivery log: search, export, responses, health, higher sending rate. | Admin | Medium | M | F80 | Adm E gap 3 |
| T13.5 | App permission review: write permissions, install dialog that lists events and data, install approval for lower roles. | Admin | Medium | M | — | Adm E gap 4 |
| T13.6 | Founder API keys and webhook endpoints with permissions, and more event types. | Admin | Medium | M | T13.5 | Adm D gap 6, E gap 6 |
| T13.7 | Uninstall choices (export or delete the app's data) and settings history. | Admin | Low | S | F77 | Adm E gap 6 |
| T13.8 | Per-store AI model choice or bring-your-own AI key. | Admin | Low | M | T13.1 | Adm E gap 1 |

### T14. Storefront conversion, SEO and speed

These are the things shoppers and search engines notice first, and every page is built fresh from the database today.

| # | Item | Surface | Impact | Size | Depends on | Where |
|---|---|---|---|---|---|---|
| T14.1 | Ratings on product cards, collections and search; review photos, questions, sorting. | Storefront | High | M | — | SF A55, A56, gap 1 |
| T14.2 | Product page basics: back-in-stock alert, low-stock line, size guide, variant in the link, zoom, video, swatches, share. | Storefront | High | L | — | SF A45-A47, gap 2 |
| T14.3 | SEO: share cards on every page, organisation, FAQ, article and list data, fuller product data (SKU, barcode, shipping, returns). | Storefront | High | M | — | SF A65, A66, gap 3 |
| T14.4 | Speed: cache pages at the edge, resize library images, enforce a speed budget. | Storefront | High | L | — | SF perf summary, gap 4 |
| T14.5 | Collection browsing: size and colour filters, multi-select, price slider, infinite scroll. | Storefront | Medium | M | F62 | SF A38, gap 7 |
| T14.6 | Search: synonyms, "did you mean", collection and content results, popular searches, search report. | Storefront | Medium | M | — | SF A41-A44, gap 6 |
| T14.7 | Recently viewed and "recommended for you". | Storefront | Low | M | — | SF gap 8 |
| T14.8 | Wishlist: move to cart, count in the header, price-drop alerts. | Storefront | Low | S | — | SF A58 |
| T14.9 | "Frequently bought together" based on real orders. | Storefront | Low | M | — | SF A50 |

---

## 3. Suggested order

| Phase | Name | Contents | Why here |
|---|---|---|---|
| 11 | Stop money and privacy leaks | F23, F24, then F1-F15, F25-F31 | Money and shopper data are at risk on the live store today; the platform support-path check (F23) goes first. |
| 12 | Keep every promise to shoppers | T4.1-T4.5, F53-F62 | The store tells shoppers and founders things that do not happen; order emails close the biggest gap. |
| 13 | After the sale | T5, T7.1-T7.2, F82-F89 | A founder needs refunds, returns, order edits and working order links to run a store day to day. |
| 14 | Tax and stock you can trust | T6, T8, F48 | GST invoices and accurate stock are the next things an Indian D2C founder needs to trade daily. |
| 15 | Platform control room | T1, T2 (with F16, F17), T3, F72, F95 | Operator roles, audit, alerts and billing before more stores join; platform leads among equals. |
| 16 | Enterprise security and integrations | T10, T13, F32-F47 | What a security review and a larger brand ask for once the store runs well. |
| 17 | Content and publishing | T11, F63-F81 | Review, preview and scale for teams and agencies, plus the remaining wording fixes. |
| 18 | Growth | T9, T12, T14, T4.6-T4.8, T7.3-T7.7, F90-F109 | Reporting, selling tools and conversion once the basics are sound. |

---

## 4. Not recommended now

- **Multi-language content and a translated console** (SF gap 5, Adm D gap 9): one live store selling in English in India.
- **Public app marketplace and third-party sign-in for apps** (Adm E gap 2): no outside developers yet; first-party apps cover the need.
- **Theme marketplace and outside theme submissions** (Adm A24): five flagships and uploads are enough for one store.
- **Agency and multi-store organisation level, consolidated billing** (Adm D gap 12): one live store.
- **Live co-editing and "who is editing" presence** (Adm A18): small teams; last save wins is a recorded choice.
- **Gift cards, loyalty, referrals and store credit** (SF C gap 6, SF B checkout gaps): large builds with little value before order emails and refunds exist.
- **Automatic subscription charging** (Adm C gap 7): recorded as "by design" in Adm E gap 6 (see contradictions); needs recurring mandates.
- **A second payment provider and international duties** (SF B checkout gaps): Razorpay serves the Indian market; fix its gaps first.
- **App push messages, offline browsing and install prompts** (SF gap 10): low reach for the effort.
- **Dark mode and custom font upload for shoppers** (Adm A4): brand tokens already cover the need.

---

## 5. Counts

Defects are counted by their first listed surface. The two 1.2.3 items are not counted.

| | Platform | Admin | Storefront | Total |
|---|---|---|---|---|
| Defects (F) | 11 | 52 | 46 | 109 |
| Theme items (T) | 26 | 66 | 28 | 120 |

| Size | S | M | L | Total |
|---|---|---|---|---|
| Defects | 87 | 21 | 1 | 109 |
| Theme items | 28 | 75 | 17 | 120 |

Defects by risk class: money 22, privacy/security 25, data loss 5, broken promise 29, dead end 22, cosmetic 6.

---

## Contradictions to resolve

1. **Shared abuse limits in production.** SF A-D21 says the shared rate-limit store (Upstash) is "not set in production per the platform atlas", but platform.md never says so; it only says "if configured". Check the production settings (affects F28).
2. **Automatic subscription charging.** Adm C gap 7 lists it as a gap; Adm E gap 6 says Subscriptions "does not charge automatically by design".
3. **Can a founder cancel?** Plat gap 3 says merchants cannot cancel; Adm D47 offers "Switch to Free", which ends a paid plan. Decide whether that meets the Terms (F60).
4. **Order confirmation email.** SF B says the confirmation relies on Shopify's own email after a successful push; SF C34 and Adm C34 say no order confirmation email exists. Check whether Shopify's email is on for the live store (F55, T4.1).
