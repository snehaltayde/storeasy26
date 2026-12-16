*** Storeasy Changelog ***

Format (as WooCommerce does): newest version first. Each line starts with one tag:
Add (new feature), Fix (bug fix), Tweak (change to existing behaviour), Update (pricing, content, dependencies), Dev (developer or ops change), Security.
Versions: MAJOR.MINOR.PATCH. A release with an Add is a MINOR bump; fixes and tweaks alone are a PATCH bump.

= 1.2.3 - 2026-12-16 =

* Security - A shopper's sign-in code can no longer be read by the store's team. The email's subject now says "Your <store> sign-in code" without the code, the stored copy of the email loses the code as soon as it is sent (or once the code expires, if it never went out), and the Integrations page, the store export and every other read mask any code an older message still holds.
* Fix - An order that failed to reach Shopify five times can be pushed again. A team member's Push to Shopify (or an operator's single-order push) now starts a fresh set of attempts, recorded in the audit log; automatic retries still stop after five, and the order page says so.

= 1.2.2 - 2026-12-16 =

* Dev - Feature Atlas, part 1: every platform (operator) console feature traced end to end in docs/atlas/platform.md (who can use it, what it does, backend, effect on store admin and storefront, tests, gaps), with a ranked list of enterprise gaps and possible defects. docs/atlas/coverage.mjs checks no platform page or route is missed.
* Dev - Feature Atlas, part 2: every store admin feature in docs/atlas/admin.md (242 records across content and design, catalog and selling, orders and customers, access and settings, apps and AI), with the permission matrix, the order state machine, every section kind, offer type, plugin and shopper notification. The coverage check now covers the admin too (104 pages and routes).
* Dev - Feature Atlas, part 3: every storefront feature in docs/atlas/storefront.md (164 records across browse and discover, cart and checkout, account and after the sale), with every cart and checkout error code, the order of checkout checks and every message a shopper receives. The coverage check now spans all 212 pages and routes.
* Dev - docs/atlas/UX-AUDIT-BRIEF.md: the brief for the UX gap study.
* Dev - docs/atlas/BACKLOG.md: one ranked backlog from the atlas: 109 possible defects (money and privacy first) and 120 improvement items in 14 themes, with a suggested phase order (Phase 11 to 18).

= 1.2.1 - 2026-11-30 =

* Security - Removed the old single-store (BeastLife-era) Shopify admin token, Razorpay keys and console password from Storeasy's production settings. No store used them (each store uses only its own keys), and the site address now points at storeasy.in.
* Dev - `pnpm deploy:prod` deploys to production and immediately warms the key pages, so no visitor waits the ~25 s Vercel takes to start a new deployment.

= 1.2.0 - 2026-11-30 =

* Add - Store console: publish where you edit. Pages, the home page, legal pages, the store design, product content and collection content each have Publish, Publish later (schedule), Cancel schedule, Undo last publish and Take offline in their own editor, with one status label everywhere (Live, Changes not published, Not published yet, Offline, Scheduled for…).
* Add - Store console: a History tab on every page, product, collection and the design, like WordPress revisions: every published version and automatic save with who and when, publish events, a plain-words compare with your draft or the live version, and Restore as draft (nothing changes for shoppers until you publish). Support can read history; staff can restore drafts.
* Add - Dashboard: a Publishing card listing what's waiting to publish, what's scheduled (with "Needs you" for schedules that didn't go live) and what was recently published, each linking into its own editor.
* Tweak - The separate Publishing area is gone from the menu; /admin/releases now opens the Dashboard's Publishing card. The publish badge moved to Studio.
* Tweak - Staff see "Ask an admin to publish." instead of publish buttons; support sees statuses and history with no buttons.
* Dev - Store migration 0045 adds document_schedules. A scheduled publish never publishes a draft that changed after scheduling, re-checks that the scheduler can still publish, and recovers safely from a crash or an unconfirmed publish.

= 1.1.1 - 2026-11-30 =

* Security - Cart: the cart no longer lists the store's coupon codes. Since 1.1.0 every enabled coupon (including private staff or influencer codes) was shown to every shopper as a one-click chip. Shoppers now see only the code they type.
* Fix - Product page: "Frequently bought together" now adds the size or variant the shopper chose in the buy box, never the product's first variant, and only offers paired products that have a single variant.

= 1.1.0 - 2026-11-30 =

Storeasy UI Kit integration: 20 signature style archetypes, 11 reusable high-converting sections, 2 multi-layout section upgrades, and full storefront conversion UX upgrades.

* Add - Style Systems (Category 00): Added all 20 Storeasy UI Kit signature style archetypes (`cloud-canvas` through `archival-folio`, light & dark modes) in Edge-safe `lib/themes/ui-kit-styles.js`, wired into `lib/themes/packages.js`, `/admin/themes`, `/api/admin/themes/[id]`, and `components/admin/themes/UiKitStyleGallery.js` with Light/Dark filtering and 1-click draft application.
* Add - Storefront Sections (Categories 02, 03, 06, 07a–07d): Registered and built 11 reusable section kinds in `lib/registry/sections.js`, `lib/registry/token-usage.js`, and `components/sections/`: `promo_bar` (marquee/static/countdown), `hero_slider` (autoplay carousel + controls), `trust_strip` (cards/minimal/ticker), `product_tabs` (lazy-bound category tabs + Quick Add), `editorial_bento`, `routine_steps`, `comparison_table`, `hotspot_showcase` (interactive pinned lookbook), `newsletter` (inline/card/banner wired to `/api/contact`), `press_quotes`, and `ugc_gallery` (lightbox preview). Added `.sf-marquee` with reduced-motion support in `app/globals.css`, `getProductsByHandles` in `lib/repo.js`, and lazy `collections_products` + `products_by_handles` sources in `lib/registry/sources.js` & `lib/cms/section-data.js`.
* Add - Section Layout Variants (Category 02, 06): Upgraded `hero` (`default`, `split`, `spotlight`, `editorial`) and `collections` (`grid`, `bento`, `split`, `avatars`, `rail`, `editorial_index`, `triptych`, `masonry`) with optional `layout` choices while keeping default renders unchanged.
* Add - Conversion Storefront UX (Categories 01, 04, 05, 07e, 08, 09, 10, 11, 11a, 11b):
  - Header & Footer Chrome (`components/Header.js`, `components/Footer.js`, `components/HeaderMobileDrawer.js`, `TEMPLATE_CHOICES`): added `floating_pill` and `utility_dock` headers + `wordmark` and `split` footers while keeping `standard`/`centered` and `columns`/`minimal` byte-identical.
  - Product Quick Add (`components/ProductCard.js`, `components/ProductCardQuickAdd.js`, `CartContext`, `/api/cart` `add_handle`, `lib/catalog/effective.js` `defaultVariantForHandle`): added opt-in 1-click card Quick Add with automatic multi-variant fallback.
  - Predictive Search (`components/SearchBox.js`): added empty-focus quick discovery pills and zero-result recovery actions.
  - PDP Conversion (`components/pdp/PdpTabs.js`, `FrequentlyBoughtTogether.js`, `PdpLayouts.js`, `ProductPurchase.js`): added accessible ARIA PDP tabs, Frequently Bought Together bundle builder with multi-add checkout, and selected swatch check/ring feedback.
  - Reviews Histogram (`components/reviews/ReviewsHistogram.js`, `ReviewList.js`, `reviews/page.js`, `lib/reviews/store.js`): added interactive `?star=1..5` rating filter breakdown links.
  - Cart One-Click Coupons (`lib/cart.js`, `components/cart/CartDrawer.js`): surfaced safe active coupon chips in the cart drawer with 1-click apply and enlarged mobile tap steppers.
  - Collections & Pagination (`components/Pagination.js`, `lib/catalog/facets.js`, `collections/[handle]/page.js`): added `collectionHandle` multi-facet filtering (type, brand, price presets, stock) and reusable URL-backed pagination (`numbered`, `load_more_progress`, `editorial_counter`).
* Dev - Added `scripts/test-ui-kit-sections.js` (`pnpm test:ui-kit-sections`) covering the 20 UI Kit style packages, all 11 new sections, hero/collections layout variants, lazy data sources, and SSR conversion components.

**Not Yet Upgraded / Deferred (Operator Action Required Post-Release)**
* Data - Full India Post PIN code dataset (`data/in-pincodes.json` built by `scripts/build-pincodes.js`): still requires manual CSV download from data.gov.in by the repository owner and running `node scripts/build-pincodes.js` locally before committing the full JSON lookup index (PIN delivery estimation continues using the existing metro/tier fallback dataset in the interim).
* Ops - Live Cloud Rollout: push local `main` commits (`1.0.3` and `1.1.0`) to trigger Vercel deployment, run tenant migrations `0037`–`0043` across existing Turso store databases (`pnpm tenant:migrate`), and run optional Typesense catalog reindex (`pnpm sync:search`) if `TYPESENSE_HOST` is configured.

= 1.0.3 - 2026-11-30 =

Production security, database compatibility, service worker, AI provider, and checkout hardening hotfixes.

* Security - Preview signing in `lib/releases.js` and `lib/preview-sessions.js` now fails closed in production when store signing secrets are absent, minting tokens before writing `preview_sessions` rows.
* Security - Expanded `NO_PIXELS` in `lib/track/no-pixels.js` so GA4 and Meta pixels never load on `/orders/*` or `/checkout/confirmation/*` URLs carrying `?t=` order tokens.
* Security - Hardened `sameOrigin` CSRF checks (`lib/origin-check.js`) using forwarded host/protocol headers and Fetch Metadata (`sec-fetch-site`), enforced on `/api/account`, `/api/account/subscriptions`, `/api/cart`, `/api/checkout`, `/api/quiz/[slug]`, and `/api/track`. Added `secure` cookie flag on customer sessions in production.
* Security - Added quiz honeypot + 24-hour recipient dedup, server-side order ownership verification for `purchase` tracking events, constant-time token/hash comparison in admin/platform/cron auth, production restriction on `?secret=` cron query fallback, and dummy `scrypt` verification on unknown/disabled login accounts.
* Fix - Migration baseline compatibility (`lib/platform/migrate.js`) now accepts both historical `0001_baseline` checksums so existing tenant DBs migrate cleanly while rejecting modified baselines.
* Fix - Added `notMigratedYet` schema-lag fallbacks in `lib/addresses.js` and `lib/messaging/consent.js` for pre-0037 and pre-0042 databases.
* Fix - Synchronized search facet sanitization (`lib/catalog/facet-clean.js`, `lib/catalog/search-doc.js`, `lib/catalog/facets.js`) across URL params, Typesense docs, and SQLite facet queries.
* Fix - Expanded CSP `connect-src` and added `HSTS` in `next.config.mjs`; fixed `public/sw.js` (`v4`) opaque response caching, guarded precaching, and safe offline fallback; bypassed Next image optimizer for arbitrary external URLs in `components/StoreImage.js`.
* Fix - Fixed Gemini `responseSchema` sanitization and OpenAI refusal handling in `lib/ai/provider.js`, and recorded actual resolved model IDs in `lib/ai/insights.js`.
* Fix - Checkout quote endpoint and `useQuote` now pass PIN-aware delivery estimates inside `quote.estimate`; replaced `Math.random()` idempotency fallback with `crypto.getRandomValues` and derived Razorpay theme color from `--accent-500`.
* Fix - Added marketing-site sitemap support in `app/sitemap.js`, host gating in `app/(console)/platform/layout.js`, proxy-safe `requestOrigin` in Shopify OAuth connect routes, full theme styling on the maintenance curtain, complete non-secret tenant export tables in `lib/platform/export.js`, SIL OFL 1.1 font licenses (`docs/FONT-LICENSES.txt`), and synced TypeScript contracts, `.env.example`, and `docs/ARCHITECTURE.md`.
* Update - Bumped default Shopify API version to `2026-07` across Shopify clients, provisioning, and seed scripts.

= 1.0.2 - 2026-11-27 =

* Fix - Storefront: product photos are now resized by Shopify's own image CDN instead of Vercel's on-the-fly image resizer, which re-processed the full original on every cache miss (1–4 s on a collection page). This also stops spending Vercel image-optimisation quota.
* Fix - Storefront: the first product photos on a page (marked priority) show as soon as they load, instead of staying invisible until the page's JavaScript started.
* Dev - Removed the retired Typesense search settings from production (search uses the built-in database search).

= 1.0.1 - 2026-11-27 =

* Fix - Storefront: product images sometimes failed to load. The offline helper (service worker) was blocked from fetching Shopify CDN images, and crashed when it had no saved copy.
* Fix - Store console: the Brand step preview and the editor failed because production still pointed at a retired search server. Search now uses the built-in database search until a new search server is set.
* Fix - Operator sign-in and every console page were slow: server code ran in the US while the databases are in Mumbai. Server code now runs in Mumbai (bom1).
* Dev - SOP for setting up a new store with its own Shopify custom app (docs/SOP-NEW-STORE.md).

= 1.0.0 - 2026-11-27 =

First production release on https://storeasy.in.

* Add - Marketing site: new landing page with a floating navigation bar, animated artwork for every section, a hero comparing a typical app bill with Storeasy, and a sourced estimate of what twelve common Shopify apps cost each month.
* Add - Plans: Launch ₹9,999, Growth ₹24,999 and Scale ₹60,000 a month, plus Enterprise ("Talk to us").
* Add - Everything built in Phases 0–9: multi-store platform with one database per store; merchant console with the document CMS, themes, offers, bundles and search; checkout with Razorpay, COD and OTP-confirmed COD; saved addresses; markets and currencies; reviews, subscriptions, WhatsApp, Shiprocket tracking and the AI copilot as first-party plugins; and the operator console with billing, flags, support access and incidents.
* Dev - Production on Vercel (storeasy.in, www.storeasy.in and *.storeasy.in for stores) with a fresh Turso control-plane database; each new store gets its own Turso database.
* Dev - Platform job runner scheduled every minute.
* Dev - Platform migration 0020 moves the old ₹999 / ₹2,999 plan prices to the new tiers; stores already subscribed keep the version they bought.
