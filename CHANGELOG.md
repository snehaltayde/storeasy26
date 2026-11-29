*** Storeasy Changelog ***

Format (as WooCommerce does): newest version first. Each line starts with one tag:
Add (new feature), Fix (bug fix), Tweak (change to existing behaviour), Update (pricing, content, dependencies), Dev (developer or ops change), Security.
Versions: MAJOR.MINOR.PATCH. A release with an Add is a MINOR bump; fixes and tweaks alone are a PATCH bump.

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
