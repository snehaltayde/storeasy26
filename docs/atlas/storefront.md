# Feature Atlas: storefront (what shoppers see)

Every feature of the shopper storefront, traced from code on 2026-12-16 at commit `d6a58e9f` (1.2.2). The template and status words are in [README.md](README.md).

**How to read the statuses.** Every status here comes from reading the code and the tests that exist. Nothing in this file was clicked through on a running store, and no suite was re-run for it. "Verified: suite" or "drill" means a test is written to cover the behaviour, not that it was seen passing today. Razorpay, the SMS provider, Shopify, WhatsApp and Shiprocket are stubbed in every test.

**Callers.** The anonymous shopper is the least trusted caller. A shopper must never see another store's data, a draft, or another shopper's orders and addresses.

**Sections**

| Section | Area | Records |
|---|---|---|
| A | Browse and discover: shell, home and sections, collections, search, product page, quizzes, content pages, SEO, markets, consent | A1–A77 |
| B | Cart, checkout and payment: cart, offers at the cart, checkout, COD and its code, Razorpay, confirmation, the push to Shopify | B1–B50 |
| C | Account and after the sale: sign-in, account, order status, tracking, returns, reviews, forms, every message a shopper receives | C1–C37 |

The marketing-host pages (`/pricing`, `/signup`, `/contact` and the rest) are in [platform.md](platform.md) section 9.

Each section ends with its own lists: pages and routes, UI with no working backend, ranked gaps and possible defects. The merged, ranked backlog across all surfaces is in `BACKLOG.md`.

---

## A. Browse and discover

The shopper storefront's shell, home page and sections, collections, search, product page, quizzes, content pages, SEO, markets, tracking and images. Traced from code at `main` (`d6a58e9f`, version 1.2.2) by one read-only pass. Paths are relative to the repo root. **Nothing here was run.** Every "Verified" says how a status was reached: `code-read` (source only), `suite` (a named unit suite covers it; read, not run) or `drill` (a named browser drill covers it; read, not run).

Cart, checkout, account, orders and the marketing-host pages (`/pricing`, `/templates`, `/integrations`, `/trust`, `/customers*`, `/verticals/*`, `/legal/*`, `/signup`) are other sections of the atlas. They are listed under [Routes in this area](#routes-in-this-area) only so the inventory is complete.

Contents: [Facts](#a-facts-that-apply-everywhere) · [Routes](#routes-in-this-area) · [Shell A1-A12](#shell) · [Home and sections A13-A36](#home-page-and-sections) · [Collections A37-A40](#collections-and-cards) · [Search A41-A44](#search) · [Product page A45-A58](#product-page) · [Quiz and content A59-A66](#quiz-and-content-pages) · [SEO A65-A68](#seo) · [Pixels, themes, markets, tracking, images A69-A77](#markets-tracking-and-images) · [UI with no backend](#ui-with-no-working-backend) · [Possible defects](#possible-defects-to-verify) · [Performance and caching](#performance-and-caching-summary) · [Gaps ranked](#gaps-ranked)

---

## A. Facts that apply everywhere

- **Everything is rendered per request.** Every storefront page sets `export const dynamic = "force-dynamic"`. No page or route in the area sets `revalidate` or a `s-maxage` header, and catalog, release and content reads are never cached across requests. The one tagged cache (`lib/cache.js cachedTenantRead`, tags `tenant:<id>:<scope>`, 60 s) is used for two reads only: an uploaded theme package row (`lib/themes/live-package.js:52`) and a product's review statistics (`lib/reviews/stats.js:42`). The only cache headers in the area are `no-store` on `/offline` and `/api/pincode`, `public, max-age=300` on the manifest, `private, max-age=60` on `/api/upsell`, and `immutable` one-year on `/api/media/<id>`. A founder's publish therefore shows on the next request; the one cache is the store's own row (settings, brand, domains) at 30 s per instance (`lib/platform/control.js`, noted in `lib/tenant-request.js:22-29`).
- **Runtime.** The storefront layout is `export const runtime = "edge"` (`app/(storefront)/layout.js:42`). Pages that need `node:*` (customers, orders, reviews pages, `offline`, `manifest`, `pincode`, `track`, `quiz`, `contact`, `reviews`, `wishlist`, `upsell`, `errors`, `exp`, `preview`, `media`) set `nodejs`. `/api/search` and `/api/market` are edge.
- **Tenant scoping.** The store comes from the request host. Pages use `tfetch` from `lib/storefront-request.js` (it adds the maintenance gate on top of `lib/tenant-request.js`); APIs use `storefrontHandler` or `tenantHandler`. Unknown and suspended hosts answer not-found; a control-plane outage throws into the error boundary. Store A's rows are never read on store B's host because the database is chosen by host (`withTenant`).
- **What a shopper can see.** The catalog tables hold only what the Shopify sync wrote (a product no longer active is deleted by the sync, `lib/sync.js:308-333`). Founder content comes only from the published release; a draft is read only with a valid, signed preview-session cookie (`lib/content/resolve.js:109-135`). The `products` table has no status column, so "inactive product" is enforced by the sync deleting it, not by the read.
- **Three layers of "not open".** (1) Never published (`mode: "closed"`): "Opening soon", `A6`. (2) Maintenance on: branded curtain, `A7`; every `tfetch` also 404s so data does not ride the RSC payload. (3) Unknown or suspended host: bare neutral shell, `A8`.
- **Brand reaches the page as CSS variables** (`brandCssVars`) plus a `data-kit` and optional `data-theme` attribute on `<html>`. A flagship kit or an uploaded theme package restyles; the buy box is `data-protected` and not themeable.
- **Language and locale.** `<html lang="en">` is fixed; all shopper copy is English literals in the components. Money uses `en-IN` for INR and the currency's own locale otherwise (`lib/format.js`).
- **Footgun worth knowing.** A pure client component that formats money with `formatMoney` ignores the shopper's market; only components that call `useMoney()` convert. Several do not (see defects D4, D5, D6).
- **Admin controls (where "Where it is controlled from" points).** Studio (`/admin/studio`: home, pages, header, footer, announcement, product layout, collection layout, collections index, design); Themes (kits, uploaded packages); Catalog (product and collection content: titles, descriptions, gallery, SEO, badge, pins); Offers and Bundles; Apps (Reviews, Subscriptions, WhatsApp, Shiprocket, Trust badges); Settings (store details, shipping and PIN rules, markets, tracking ids, maintenance is operator-side). Studio edits are drafts; a shopper sees them only after Publish (or a scheduled publish). Catalog price, stock and options are never editable: they come from Shopify.

---

## Routes in this area

`page.js` (all `app/(storefront)/…`):

| Route | File | In this section |
|---|---|---|
| `/` | `page.js` | A13 |
| `/collections` | `collections/page.js` (+ `loading.js`) | A37 |
| `/collections/[handle]` | `collections/[handle]/page.js` (+ `loading.js`) | A38 |
| `/search` | `search/page.js` (+ `loading.js`) | A43 |
| `/products/[handle]` | `products/[handle]/page.js` (+ `loading.js`) | A45 |
| `/products/[handle]/reviews` | `products/[handle]/reviews/page.js` | A56 |
| `/reviews/write`, `/reviews/optout` | `reviews/write/page.js`, `reviews/optout/page.js` | A57 |
| `/m/stop` | `m/stop/page.js` | A77 |
| `/bundles/[slug]` | `bundles/[slug]/page.js` | A35 |
| `/quiz/[slug]` | `quiz/[slug]/page.js` | A59 |
| `/wishlist` | `wishlist/page.js` | A58 |
| `/about` | `about/page.js` | A60 |
| `/policies/[slug]` | `policies/[slug]/page.js` | A60 |
| `/contact` | `contact/page.js` | A61 |
| `/journal`, `/journal/[slug]` | `journal/page.js`, `journal/[slug]/page.js` | A62 |
| `/campaigns/[slug]` | `campaigns/[slug]/page.js` | A63 |
| any unmatched URL | `[...unmatched]/page.js` | A8 |
| not-found, error | `not-found.js`, `error.js` | A8, A9 |
| `/offline` | `offline/route.js` (route handler) | A10 |
| `/manifest.webmanifest` | `app/manifest.webmanifest/route.js` | A11 |
| `/sitemap.xml`, `/robots.txt` | `app/sitemap.js`, `app/robots.js` | A67, A68 |
| Other sections' pages | `cart/r/[token]/route.js`, `checkout/*`, `account/*`, `orders/[orderId]`, `account/orders/[orderId]` | not here |
| Marketing host only (answer not-found on a store host) | `pricing`, `templates`, `integrations`, `trust`, `customers`, `customers/[slug]`, `verticals/[vertical]`, `legal/[doc]` | not here |

`route.js` in my area: `app/api/search/route.js` (A42), `app/api/pincode/route.js` (A52), `app/api/market/route.js` (A71), `app/api/track/route.js` (A72), `app/api/quiz/[slug]/route.js` (A59), `app/api/contact/route.js` (A61), `app/api/reviews/route.js` (A57), `app/api/wishlist/route.js` (A58), `app/api/upsell/route.js` (cart upsell; not shopper-browse, listed for completeness), `app/api/exp/route.js` (A74), `app/api/errors/route.js` (A73), `app/api/media/[id]/route.js` (A76), `app/api/preview/route.js` (A12). No `app/api/{wishlist,quiz,contact}` route accepts a draft. `GET /api/cart?subscribe=` (A53) lives in the cart section's route.

---

## Shell

### A1. Storefront root layout and chrome resolution
- **Feature:** `app/(storefront)/layout.js` wraps every store page: metadata, brand CSS, kit and theme attributes, header, footer, cart provider and drawer, market provider, consent banner, pixels, error reporter, service-worker registration.
- **Who:** anonymous, signed-in shopper, team preview. A browser holding a console cookie also gets the founder's "Edit this page" link and the bridge (`layout.js:383`, `:439`).
- **What it does:** picks one of five shells per request: marketing host (own chrome, `:281`), gated host (bare shell, `:302`), never-published "Opening soon" (`:317`), maintenance curtain (`:332`), or the real store (`:377`). The real store loads the announcement, header and footer menus, brand, theme, logo, content-page list, header/footer variants and an optional uploaded theme package in one `Promise.all` (`chromeData`, `:99`). Brand colours become CSS variables in a hoisted `<style id="brand-vars">` (`:390`). If the chrome cannot be read the page shows a neutral chrome with empty menus (`:169-198`). Reads the shopper's cart (if a cookie) and market once for the provider.
- **Backend:** `resolvedAnnouncement/Nav/Brand/Theme/Logo/ContentPageList/SurfaceTemplates` in `lib/content/resolve.js`; `getAllCollections` (`lib/repo.js:61`) only when the store has no menus of its own (`:378`); `getCart` (`lib/cart.js`) when a cart cookie or market exists (`:256`); `storefrontMarket` (`lib/market-request.js`). Tables read: `collections`, `collection_products`, `carts`/`cart_items`, release and document tables, `theme_packages`. Runtime edge; no cache (see Facts).
- **Where it is controlled from:** Studio (header, footer, announcement, design), Themes, Settings (store name, tagline, logo text, support email and phone, tracking ids). Shows on Publish; the store row (name, tagline, ids) within 30 s.
- **States:** gated host, closed, maintenance, content unavailable (menus empty, page shows the error surface), chrome read failure (neutral chrome). No loading state: the layout awaits its reads.
- **Proof:** `test-maintenance` (curtain, gate, which files use it), `drill:maintenance-edge`, `test-preview-frame` (frame, bridge, preview bar), `test-theme-render`, `test-flagship-themes`, `test-ui-kit-sections` (variants), `drill:smoke` (edge header `x-edge-runtime`), `drill:sf-styles`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no skip-to-content link on the storefront (the marketing shell has one, `layout.js:285`; the storefront `<main>` has no id, `:418`); `<html lang>` fixed to `en`; `viewport.themeColor` is the constant `#0a0a0b` for every store (`:84-88`) while the manifest uses the brand's accent; no `<link rel="alternate" hreflang>`; no Organization or WebSite JSON-LD and no default Open Graph or Twitter card for the store (only the product page sets Open Graph, A65); metadata `title.template` is `%s · name` with no per-page override for the home (home uses the store's `site.title`).

### A2. Header and its four variants, plus announcement bar
- **Feature:** `components/Header.js`; variant chosen by `surface_templates.header`: `standard`, `centered`, `floating_pill`, `utility_dock` (`lib/cms/defaults.js:51`, `Header.js:146,178,213,238`).
- **Who:** anonymous, signed-in shopper, team preview (adds `data-doc="doc_header"` for click-to-select in the editor frame).
- **What it does:** sticky (`top-0 z-30`) bar with the store's wordmark or picture logo (`Wordmark`, `:66`; picture capped 32px on phones, 40px from `md`), an inline search box (`SearchBox`, A41), "Shop all", wishlist link, account link and the cart button. A one-level dropdown nav strip (native `<details>`, `:108`) lists the founder's header menu, or all collections that have products when the menu is "auto" (`:142-144`). `centered` puts the logo in the middle and search on its own row; `floating_pill` is a rounded bar with a text "Search" link to `/search` and up to six nav items (no inline search); `utility_dock` adds a top strip (All collections, Wishlist, Account) and a drawer. The announcement bar (one line, optional link) sits above every variant (`:34`).
- **Backend:** `chromeData()` (A1); the nav is `resolvedNav("header")`; collections fallback is `getAllCollections()`. No client fetch except the search box.
- **Where it is controlled from:** Studio → Header (menu, logo, variant) and Announcement; Studio → Design (colours). Shows on Publish.
- **States:** no menu items: the strip is omitted; no logo picture: text wordmark; announcement disabled: nothing. Cart count is the cart button's concern (cart section).
- **Proof:** `test-ui-kit-sections` (variants), `test-preview-frame`, `test-effective-read`, `drill:smoke`, `drill:sf-styles` (computed-style compare), `drill:themes`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the mobile drawer (A3) is wired into only two of the four variants, so on `standard` and `centered` a phone gets a horizontally scrolling strip and no menu (D7); no mega-menu, no menu images, no promo slots; no currency or country switch in the header (it lives in the footer); no per-page announcement targeting; no account name or cart total in the header; dropdown has no keyboard trap but also no `aria-haspopup` and closes only on a second click; wishlist and account icons have no count or sign-in state.

### A3. Mobile navigation drawer
- **Feature:** `components/HeaderMobileDrawer.js` ("Open menu" button, left sheet).
- **Who:** anonymous, signed-in shopper.
- **What it does:** a round button (hidden from `md`) opens a left sheet with "Shop all collections", every menu item with its children, and Search, Wishlist, Account buttons. Escape, the × button, a backdrop click or any link closes it.
- **Backend:** none; props come from the header.
- **Where it is controlled from:** the header menu in Studio; shows on Publish.
- **States:** empty menu: only the fixed links.
- **Proof:** `test-ui-kit-sections` (renders), `drill:smoke`. No drill opens it on a phone.
- **Status:** Partial (wired into `floating_pill` and `utility_dock` only, `Header.js:153,198`). Verified: code-read.
- **Gaps:** `aria-modal="true"` with no focus trap, no initial focus and no focus return; the page behind still scrolls; no swipe-to-close; no search field inside; no account or currency in the drawer; the other two variants have no phone menu at all.

### A4. Footer (four variants) and the "Ship to" picker
- **Feature:** `components/Footer.js`; variant `columns` (default), `minimal`, `wordmark`, `split`.
- **Who:** anonymous, signed-in shopper, team preview.
- **What it does:** logo or wordmark, the store's footer tagline, links (Shop menu or the first five collections, About only if an enabled `about` page exists, Contact, up to six enabled policy pages as `/policies/<slug>`), support email (`mailto:`) and phone (`tel:`), legal line ("Operated by …", year). When the store sells in more than one market it shows the "Ship to: India (₹)" form (A71). A plugin slot `storefront.footer.above` renders above it (`layout.js:419`).
- **Backend:** `chromeData()` footer pieces (`footerPages` built from `resolvedContentPageList()`, `layout.js:119-126`); `MarketPicker`.
- **Where it is controlled from:** Studio → Footer (menu, variant), Pages (enabled, order), Settings (support contacts, legal name, footer tagline). Publish.
- **States:** no pages: only Contact; no support details: that block is omitted.
- **Proof:** `test-ui-kit-sections`, `test-first-run` (menus from catalog), `test-preview-frame`, `drill:sf-styles`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no newsletter field, no social links, no payment-method or trust icons, no store address or GSTIN line, no language switch; a founder cannot add a free link row except through the menu document; policy links cap at six with no "more".

### A5. Cookie consent banner and "Privacy" chip
- **Feature:** `components/analytics/ConsentBanner.js` (bottom banner; later a small "Privacy" chip).
- **Who:** anonymous shopper. It writes the `_consent` cookie (1 year, `Lax`, `Secure` on https).
- **What it does:** first visit shows "We use analytics and advertising cookies…" with Settings, No thanks, Allow all. Settings expands two purposes: Analytics (Google Analytics) and Marketing (Meta ads); Essential is shown ticked and fixed. Saving a changed choice reloads the page so tags re-evaluate (`persist`, `:30`); a first choice does not reload and fires a `consent-granted` event that loads the tags at once (`Pixels.js:63-64`). After a choice the chip reopens the panel.
- **Backend:** none; cookie only. The server re-checks the cookie before storing events (A72). Consent is stored with each event as a snapshot.
- **Where it is controlled from:** nothing; wording and purposes are fixed. Whether tags exist depends on Settings → tracking ids.
- **States:** unknown (banner), known (chip), expanded (settings). Cookie unreadable: banner shows each load.
- **Proof:** `test-events` (consent gating), `test-audit-hotfixes`, `drill:smoke` (notes what a tap hits while the banner is up). No test of the banner's own behaviour found.
- **Status:** Working. Verified: code-read.
- **Gaps:** the two optional checkboxes start ticked (`useState(true)`, `ConsentBanner.js:16-17`), which is not freely-given consent under GDPR and weak for DPDP; banner is not a dialog (no `role`, focus not moved, no Escape); no Google Consent Mode v2 signals; no "reject all" parity beyond the equal-weight "No thanks"; no region logic; wording is not editable; cookie list or policy link missing; the banner covers the bottom of the page and the phone buy bar (z-50 over z-30).

### A6. "Opening soon" curtain (store never published)
- **Feature:** `components/StoreClosed.js`, chosen by `layout.js:317`.
- **Who:** anonymous. A founder's valid preview session sees the real draft store instead.
- **What it does:** a centred card: the store's name, "Opening soon", "We're getting the shop ready. Check back soon." No menu, no cart, no links. Metadata is `<name> · Opening soon`, description "Opening soon.", `noindex, nofollow` (`layout.js:61-66`). The sitemap lists only `/` (`app/sitemap.js:36`), the manifest says "Opening soon." (`manifest route:25`).
- **Backend:** `contentSource()` mode `closed` (`lib/content/resolve.js:163`); `siteName()`. The quiz and bundle pages repeat the check themselves (they carry founder copy); `POST /api/contact`, `/api/quiz`, `/api/checkout`, `/api/leads` refuse (`STORE_CLOSED`); `/api/pincode` reports store closed for COD.
- **Where it is controlled from:** the first Publish (Studio) opens it. Console cookies play no part.
- **States:** one.
- **Proof:** `test-maintenance`, `test-preview-frame` (closed store's quiz and bundle leak nothing, `:1309`), `test-open-checks`, `test-first-run`, `drill:sf-styles` (closed store page).
- **Status:** Partial. Verified: suite. The curtain itself works; catalog pages and APIs are not individually gated (D1).
- **Gaps:** no email capture or countdown; the colours are neutral default-kit, not the founder's brand (by design); no "notify me".

### A7. Maintenance curtain
- **Feature:** `layout.js:332-370`.
- **Who:** anonymous. Holders of a verified console or platform session, or a signed maintenance-pass cookie, see the real site; checkout stays closed for everyone.
- **What it does:** "Scheduled maintenance", "<store> will be right back." and the operator's message (or a default line). Brand background and text colours come from `curtainPalette` (every tone checked at 4.5:1). A small "Store team sign-in" link goes to `/api/admin/maintenance-pass`. All page data is also refused by `tfetch` (`notFound()`), so nothing rides the RSC payload.
- **Backend:** `storeCurtain()` (`lib/storefront-request.js:27`) from the operator's per-tenant `maintenance` config; `storefrontHandler` answers storefront APIs 503 `MAINTENANCE`.
- **Where it is controlled from:** the operator console (platform section), not the founder. Immediate on this server; other servers within 30 s.
- **States:** one.
- **Proof:** `test-maintenance`, `drill:maintenance-edge`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** founders cannot schedule their own maintenance or choose the wording; no countdown or status link; `Retry-After` on pages is not set (only on APIs).

### A8. Not-found surfaces and the catch-all route
- **Feature:** `app/(storefront)/not-found.js`, `app/(storefront)/[...unmatched]/page.js`.
- **Who:** anonymous.
- **What it does:** a store host shows "This page isn't on <store>'s shelves" with Back to home, Browse collections and Search products. A suspended store shows "<name> is temporarily unavailable". An unknown host shows "Store not found" with 404, no store data. `ReloadOnSoftNotFound` reloads once if a client navigation lands here, so a store that has just gone into maintenance shows the right curtain (`components/ReloadOnSoftNotFound.js`). Unmatched URLs call `notFound()` so they stay inside the storefront chrome. Pages that 404 on purpose: unknown product, collection, quiz, bundle, journal post, campaign outside its window, page past the last page.
- **Backend:** `requestResolution()`, `siteName()`.
- **Where it is controlled from:** not editable. The store name comes from Settings.
- **States:** suspended, unknown, store.
- **Proof:** `test-api-unmatched`, `test-maintenance`, `test-tenancy`.
- **Status:** Working. Verified: suite.
- **Gaps:** the 404 offers no popular products or search box; no redirect manager (only journal posts and pages 301 from an old slug, `resolvedSlugRedirect`); a renamed product or collection handle 404s (see D12); headings use fixed zinc colours, not the theme tokens.

### A9. Route error boundary
- **Feature:** `app/(storefront)/error.js`.
- **Who:** anonymous.
- **What it does:** "Something went wrong" with the server's digest as a "Ref", Try again (calls `reset()`), Back to home. Reports the error to `/api/errors` (A73).
- **Backend:** `reportClientError`.
- **States:** one.
- **Proof:** none for the surface itself.
- **Status:** Working. Verified: code-read.
- **Gaps:** no distinction between "store is down" and "this page failed"; no contact link; the digest is shown to shoppers.

### A10. Offline page and service worker
- **Feature:** `public/sw.js`, `components/ServiceWorkerRegister.js`, `app/(storefront)/offline/route.js`.
- **Who:** anonymous, in production only (`ServiceWorkerRegister.js:9-15`).
- **What it does:** registers `/sw.js` at scope `/`. At install it caches `/offline`, `/manifest.webmanifest` and the 192px icon. Page navigations go network-first and fall back to the cached `/offline` (a branded page: store name in the accent colour, "You're offline", "Check your connection — your cart is safe and waiting.", Try again). Static build assets (`/_next/static`), `/icons` and Shopify CDN images are stale-while-revalidate in `storeasy-runtime-v4`. Old caches are deleted on activate.
- **Backend:** `/offline` is a node route, `no-store`, built from `siteName()` and `resolvedBrand()`. No push, no background sync.
- **Where it is controlled from:** the brand (colours, name) in Studio → Design and Settings; but see the gap: it is refreshed only when the worker file changes.
- **States:** online, offline, offline page not yet cached (falls to a network error).
- **Proof:** none (`sw.js` and the offline route are named only in `test-copy`/`test-perf-docs` source scans).
- **Status:** Partial. Verified: code-read.
- **Gaps:** the offline page and manifest are cached only at install, and install re-runs only when the bytes of `sw.js` change, so a rebrand shows the old name and colours offline forever (D13); the runtime cache has no size cap or eviction and stores opaque (status 0) CDN responses, which count heavily against quota; no offline product browsing, cart or wishlist; a 5xx from the server is not caught (only a thrown network error is); no update prompt; no web push.

### A11. Web manifest, favicon and app icons
- **Feature:** `app/manifest.webmanifest/route.js`, `app/icon.svg`, `public/icons/*`, layout metadata `icons` and `appleWebApp`.
- **Who:** anonymous.
- **What it does:** a per-store JSON manifest: name, short name (first 12 characters), description (tagline, or "Opening soon." while closed), `display: standalone`, `orientation: portrait`, background from the brand, theme colour from the accent's darkest shade, three icons. Apple web-app tags (`black-translucent` status bar) are in the metadata.
- **Backend:** `tenantHandler`, `contentSource`, `resolveBrand`, `accentShades`; node, `force-dynamic`, `Cache-Control: public, max-age=300`.
- **Where it is controlled from:** Studio → Design (colours), Settings (name, tagline). Within five minutes of Publish.
- **States:** closed store (neutral description).
- **Proof:** `test-perf-docs` (one pointer read per manifest call), `test-first-run`, `test-audit-hotfixes`.
- **Status:** Partial. Verified: suite.
- **Gaps:** the favicon (`app/icon.svg`) and all PWA icons are one shared lime lightning bolt on black for every store (`public/icons/*`, `scripts/gen-icons.js`); no per-store favicon or app icon, no splash images, no `maskable` safe-zone variant (the maskable file is byte-identical in size to the 512 icon); no `shortcuts`, no screenshots, no install prompt UI; the viewport `themeColor` does not follow the brand (A1).

### A12. Team preview helpers (preview bar, bridge, "Edit this page")
- **Feature:** `components/PreviewBanner.js`, `components/preview/*`, `app/api/preview/route.js`; mounted in `layout.js:392-414,439`.
- **Who:** team preview only. A shopper never receives the bridge or the bar. A browser with a console cookie on a live store gets the bridge ("live") and an Edit this page link.
- **What it does:** a purple bar shows the preview, whether the design draft is shown, an Exit link and "Your preview has ended" when the token lapsed. In the Studio frame the bridge reports the page and lets a click pick a document or field (`data-doc`, `data-field`). `GET /api/preview?token=` sets an httpOnly preview cookie and redirects; `?exit=1` clears it; `POST design=on|off` toggles the design draft.
- **Backend:** `lib/preview-sessions.js`, `lib/releases.js readPreviewToken`; the resolved tenant row is read fresh while a preview cookie is present (`lib/tenant-request.js:44-49`).
- **Where it is controlled from:** Studio top bar (Preview). Immediate.
- **States:** valid, ended, refused (revoked or expired).
- **Proof:** `test-preview-frame`, `test-preview-overlay`, `test-logout-preview`, `drill:p5`/`drill:p6`.
- **Status:** Working. Verified: suite.
- **Gaps:** none for shoppers; preview is per browser, not a shareable review link for a non-team reviewer.

---

## Home page and sections

Sections are registry kinds (`lib/registry/sections.js`), drawn by one renderer map (`components/sections/index.js:69`, `SectionView :406`). One failing section renders as a founder-only note in a preview and is left out live (`logFailed` logs `section_render_failed`); a failure inside a child or client component still fails the page (`index.js:146-156`). A section that "shows" nothing (a rail with too few products) renders nothing for shoppers and a "why it is hidden" note in a documents preview. Which kinds a document may hold is `documentTypes` in the registry: `home` only for hero, hero slider, promo bar, bundles, product tabs, hotspot; content pages also take banner, rich text, image with text, product rail, text, FAQ, trust, bento, routine, comparison, newsletter, press, UGC.

### A13. Home page
- **Feature:** `/` → `app/(storefront)/page.js`.
- **Who:** anonymous, signed-in shopper, team preview (own hero, no variant, no ping).
- **What it does:** renders the hero (section 0) then every other home section in the founder's order, inside a `max-w-7xl` container. On a store with no products it shows the hero (words say "Coming soon") and an "New products are on the way" card instead of sections (`EmptyCatalog`). If the founder hides the hero and nothing else shows, shoppers get "There's nothing on this page yet" and a link to collections (`EmptyPageNote`). A running hero A/B experiment assigns a variant by a pure hash of the `_unit` cookie; `ExperimentPing` persists the cookie and reports exposure once per session.
- **Backend:** `resolvedHomePage()`, `getCatalogStats()` (one statement counting products and collections, `lib/repo.js:161`), `resolvedCollectionsIndex()`, `contentSource()`, `runningExperimentFor("hero")`, `resolveHomeSectionData` (per-instance bindings, batched, pins read in one statement for all rails; `lib/cms/section-data.js:103`). Tables: release documents, `products`, `collections`, `collection_products`, `product_content_live`, `collection_content_live`, `bundles`, `experiments`. Edge, `force-dynamic`.
- **Where it is controlled from:** Studio → Home (sections, order, hero), Experiments (Growth). Publish.
- **States:** empty catalog, no hero, no sections, section failure (hidden live), binding failure (hidden live; note in preview), experiment note (preview only).
- **Proof:** `test-sections-render` (144 asserts, real home page v1-v4), `test-ui-kit-sections`, `test-effective-read`, `test-preview-frame`, `test-perf-docs`, `drill:smoke`, `drill:sf-styles`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no recently-viewed or "continue where you left off" rail; no personalised or returning-visitor content; no best-sellers source (rails are by collection or newest only); no live social-proof strip (reviews count, orders); the home page has no `<h1>` when the hero is hidden (other sections use `h2`); no above-the-fold image preload except the hero's `priority`; every request re-reads the pointer and sections (no CDN or edge cache).

### A14. Hero section (four layouts)
- **Feature:** `components/sections/HeroSection.js`; layouts `default`, `split`, `spotlight`, `editorial`.
- **Who:** anonymous.
- **What it does:** badge pill (the founder's badge, or "N products · N collections", or "Coming soon" on an empty store), one `<h1>` with a highlighted phrase in the accent colour, subtitle, a primary and a secondary button. An optional image fills one side or sits below the title; no image shows a brand gradient. Hero buttons can point to a sold-out product, which then says it is sold out. The secondary button's default `#new` jumps to the first "Newest products" section; on an empty store that default button is hidden.
- **Backend:** none beyond A13 (props only). The image goes through `StoreImage` with `priority` (A76).
- **Where it is controlled from:** Studio → Home → Hero (title, highlight, subtitle, buttons, badge, image, layout). Publish.
- **States:** no image, empty store, unfinished (preview note), A/B variant (merged at settings level).
- **Proof:** `test-sections-render`, `test-ui-kit-sections`, `drill:sf-styles`, `test-preview-frame`.
- **Status:** Working. Verified: suite.
- **Gaps:** one image only, no video or background video, no mobile-specific crop or focal point, no overlay-strength control, no per-slide link (that is A15); no text alignment option; hero title cannot be a different tag.

### A15. Hero slider
- **Feature:** `HeroSliderSection.js` + `HeroSliderClient.js`.
- **Who:** anonymous.
- **What it does:** up to three slides (headline | subtitle | button label, one line each), three optional images, one shared button destination (`primary_link`), dots, Prev and Next, Arrow-key support, autoplay at 3-12 s that pauses while the pointer is over it.
- **Backend:** none. **Where controlled:** Studio → Home → Hero slider. Publish.
- **States:** one slide (no controls); missing image uses the first image found or "Slide N".
- **Proof:** `test-ui-kit-sections`. No drill.
- **Status:** Working. Verified: suite.
- **Gaps:** every slide's button goes to the same link; the first slide's image is not `priority` (no LCP preload); autoplay does not pause on keyboard focus, has no pause button and ignores `prefers-reduced-motion` (WCAG 2.2.2); the dots use `role="tab"` with no `tabpanel`; no swipe on touch; max three slides.

### A16. Promo bar
- **Feature:** `PromoBarSection.js` + `PromoBarClient.js`; modes `marquee`, `static`, `countdown`.
- **Who:** anonymous.
- **What it does:** a dark rounded strip of messages, optionally linked. Marquee scrolls two copies of the list; static shows the first message; countdown shows the first message and an hh:mm:ss timer. A × dismisses it for that page view.
- **Backend:** none. **Where controlled:** Studio → Home → Promo bar (messages, mode, link, hours, dismissible). Publish.
- **States:** no messages: not rendered.
- **Proof:** `test-ui-kit-sections`.
- **Status:** Partial (countdown is not a real deadline). Verified: code-read.
- **Gaps:** the countdown starts again from the full hours on every page load (`PromoBarClient.js:17`), so it never ends and can mislead shoppers (D8); the dismissal is not remembered; the marquee repeats messages with no `aria-hidden` on the copy (read twice); no start or end date; no link per message.

### A17. Collections grid section (seven layouts)
- **Feature:** `CollectionsSection.js`; layouts `grid`, `bento`, `split`, `avatars`, `rail`, `editorial_index`, `triptych`, and a masonry fallback.
- **Who:** anonymous.
- **What it does:** a titled set of collection cards (image, title, "N products") with "View all →" to `/collections`. Which collections: the founder's featured list from the collections index, else the six with the most products.
- **Backend:** `getCollectionsByHandles` (curated) or `getFeaturedCollections` (join, count, order by count). Tables `collections`, `collection_products`.
- **Where controlled from:** Studio → Home (title, count 1-24, layout); Studio → Collections index (featured). Publish.
- **States:** none to show: the section is hidden.
- **Proof:** `test-sections-render`, `test-ui-kit-sections`.
- **Status:** Working. Verified: suite.
- **Gaps:** collection image and description come from Shopify only (no founder override: `collection_content` carries pins and layout, not image, title or description); a collection with no image gets a gradient; no "shop the look" overlay on cards.

### A18. Newest products
- **Feature:** `NewProductsSection.js` (kind `new`).
- **Who:** anonymous.
- **What it does:** a grid of the newest products, in-stock first (`order: "newest"` sorts available desc then created desc, `lib/catalog/effective.js:254`), 1-24 shown. The first such section on the page carries `id="new"` for the hero's anchor.
- **Backend:** `getNewestProducts` → `cardRows`. **Where controlled:** Studio → Home. Publish.
- **States:** no products: hidden.
- **Proof:** `test-sections-render`, `test-effective-read`.
- **Status:** Working. Verified: suite.
- **Gaps:** "newest" is Shopify's `created_at`, not a founder-set "new" flag or date; no "New" badge on the card; no best-seller or trending source.

### A19. Product rail
- **Feature:** `ProductRailSection.js`.
- **Who:** anonymous.
- **What it does:** a titled grid of products from one collection (1-12), sold-out products last unless the founder hand-picked the order with pins; "View all →" to the collection. The rail hides unless it has the registry's minimum number of products.
- **Backend:** `getProductsInCollection(handle, { limit, pins, withTotal:false })`; pins from `livePinsByHandles` (published only). **Where controlled:** Studio → Home (collection, count); Catalog → Collection pins. Publish.
- **States:** too few products: hidden (a note in preview).
- **Proof:** `test-sections-render`, `test-effective-read`, `test-commerce-blocks`.
- **Status:** Working. Verified: suite.
- **Gaps:** no carousel or scroll arrows; no auto source (best sellers, recently viewed, recommended); no add-to-cart on the card.

### A20. Tabbed products
- **Feature:** `ProductTabsSection.js` + `ProductTabsClient.js` (home only).
- **Who:** anonymous.
- **What it does:** up to six collection tabs; each tab shows up to 12 products; a "View all →" link follows the active tab; an optional "+ Quick add" button on each card (`ProductCardQuickAdd`) adds the default variant, or sends the shopper to the product page when the product has several variants.
- **Backend:** per-instance binding `collection_products` for each collection plus `defaultVariantsByHandles`. **Where controlled:** Studio → Home. Publish.
- **States:** a tab with no products is dropped; none: hidden.
- **Proof:** `test-ui-kit-sections`.
- **Status:** Working. Verified: suite.
- **Gaps:** tablist has no arrow-key movement or `aria-controls`; quick add for multi-variant products navigates away instead of opening a variant picker; tab state is not in the URL.

### A21. Banner
- **Feature:** `BannerSection.js`. **Who:** anonymous.
- **What it does:** a rounded accent-soft band with a title, a line of text and one button.
- **Backend:** none. **Where controlled:** Studio → Home or Pages. Publish. **States:** empty fields are skipped.
- **Proof:** `test-sections-render`. **Status:** Working. Verified: suite.
- **Gaps:** no background image, no countdown, no schedule.

### A22. Image with text
- **Feature:** `ImageWithTextSection.js`. **Who:** anonymous.
- **What it does:** image on the left or right, title, text, optional button; on content pages it renders as a figure with a caption.
- **Backend:** none. **Where controlled:** Studio. Publish. **States:** no image: a brand-gradient block with the alt text as its label.
- **Proof:** `test-sections-render`. **Status:** Partial. Verified: code-read.
- **Gaps:** uses a plain `<img loading="lazy">` with no width, height or srcset (`:29`), so the file is served at full size and the layout shifts while it loads (A76); no focal point; no video.

### A23. Rich text
- **Feature:** `RichTextSection.js`. **Who:** anonymous.
- **What it does:** renders the founder's HTML (class `rte`) under an optional title. The HTML was sanitised when saved (`lib/registry/text.js:13-15`); it is not sanitised again at read.
- **Backend:** none. **Where controlled:** Studio. Publish. **States:** none.
- **Proof:** `test-rich-text`, `test-sections-render`. **Status:** Working. Verified: suite.
- **Gaps:** the sanitiser drops `iframe`, `video` and `svg`, so no embedded video; no table of contents or anchors.

### A24. Text
- **Feature:** `TextSection.js`. **Who:** anonymous. **What it does:** a title and paragraphs. **Backend:** none. **Controlled from:** Studio. Publish.
- **Proof:** `test-sections-render`. **Status:** Working. Verified: suite. **Gaps:** plain paragraphs only (no links or bold); rich text covers the rest.

### A25. FAQ
- **Feature:** `FaqListSection.js` + `components/FaqSection.js`. **Who:** anonymous.
- **What it does:** a list of questions as native `<details>`; each question has an anchor id (`q-…`) and a "copy link" pilcrow.
- **Backend:** none. **Where controlled:** Studio (questions up to 30). Publish. **States:** none.
- **Proof:** `test-sections-render`, `test-preview-frame`. **Status:** Working. Verified: suite.
- **Gaps:** no FAQPage JSON-LD (an easy SEO win); no search within the FAQ; no categories.

### A26. Trust badges strip
- **Feature:** `TrustStripSection.js`; styles `cards`, `minimal`, `ticker`. **Who:** anonymous.
- **What it does:** badge label and detail pairs with a rotating set of six text glyphs (✦ ◈ ✓ ★ ❖ •).
- **Backend:** none. **Where controlled:** Studio. (Separate from the Trust badges app, A54.) Publish.
- **Proof:** `test-ui-kit-sections`. **Status:** Working. Verified: suite.
- **Gaps:** no custom icons or images; the ticker repeats items with no `aria-hidden`.

### A27. Editorial bento
- **Feature:** `EditorialBentoSection.js`. **Who:** anonymous.
- **What it does:** one large lead tile (image, title, caption, button) and two smaller linked tiles.
- **Backend:** none. **Where controlled:** Studio. Publish. **States:** missing image: gradient.
- **Proof:** `test-ui-kit-sections`. **Status:** Working. Verified: suite.
- **Gaps:** fixed three tiles; tile links default to `/collections`; no alt text on tile images unless the founder gave it.

### A28. Routine steps
- **Feature:** `RoutineStepsSection.js`. **Who:** anonymous. **What it does:** an ordered list of numbered step cards and one button. **Backend:** none. **Controlled from:** Studio. Publish.
- **Proof:** `test-ui-kit-sections`. **Status:** Working. Verified: suite. **Gaps:** no step images or product links.

### A29. Comparison table
- **Feature:** `ComparisonTableSection.js`. **Who:** anonymous. **What it does:** a three-column table (feature, ours with a ✓, alternative) inside a horizontal scroller. **Backend:** none. **Controlled from:** Studio. Publish.
- **Proof:** `test-ui-kit-sections`. **Status:** Working. Verified: suite. **Gaps:** two columns only (no multi-product compare); the ✓ is added to every "ours" cell, so "No" cannot be written without a tick.

### A30. Shop the look (hotspot showcase)
- **Feature:** `HotspotShowcaseSection.js` + `HotspotShowcaseClient.js` (home only).
- **Who:** anonymous.
- **What it does:** a lookbook photo with up to four numbered pins at x%,y%; choosing a pin or a list row shows that product's image, type, price and a "View product" link.
- **Backend:** per-instance `product_list` binding (`cardRows` by id). **Where controlled:** Studio. Publish. **States:** no visible product: hidden.
- **Proof:** `test-ui-kit-sections`. **Status:** Partial. Verified: code-read.
- **Gaps:** the price is formatted with `formatMoney` and ignores the shopper's market (`HotspotShowcaseClient.js:100`, D4); no add-to-cart in the card; a sold-out pinned product is shown with "Sold out" but still selectable; pins are typed as "x,y" text, not placed on the image.

### A31. Newsletter signup
- **Feature:** `NewsletterSection.js` + `NewsletterClient.js`; layouts `inline`, `card`, `banner`.
- **Who:** anonymous.
- **What it does:** an email field and button. On submit it posts to `/api/contact` as a contact message "Storefront newsletter subscription request" with the name "Newsletter subscriber" (`NewsletterClient.js:20-24`).
- **Backend:** `POST /api/contact` (A61): stored in `contact_messages`, listed on Integrations (last 20) and emailed to the store's support address; rate-limited 5 per hour per IP, shared with the contact form; honeypot not sent. No list, no export, no email-marketing connection.
- **Where controlled from:** Studio (copy, layout). Messages are listed on Integrations (last 20) and emailed to the support address.
- **States:** busy, invalid email, error, success ("You are on the list…").
- **Proof:** `test-ui-kit-sections`. **Status:** Stub (UI works; there is no subscriber list behind it). Verified: code-read.
- **Gaps:** nothing is added to a mailing list, so "You are on the list" is not true; no consent text or double opt-in; no Klaviyo/Mailchimp/Shopify Customer sync; duplicate `id="sf-newsletter-email"` if two sections are placed (D19); no unsubscribe.

### A32. Press quotes
- **Feature:** `PressQuotesSection.js` + `PressQuotesClient.js`; layouts `tabs`, `grid`. **Who:** anonymous. **What it does:** publication and quote pairs, as tabs or a grid. **Backend:** none. **Controlled from:** Studio. Publish.
- **Proof:** `test-ui-kit-sections`. **Status:** Working. Verified: suite. **Gaps:** no logos or links to the source; tab arrow keys not handled.

### A33. Community gallery
- **Feature:** `UgcGallerySection.js` + `UgcGalleryClient.js`. **Who:** anonymous.
- **What it does:** up to four photos with a handle and caption each, as a grid; a click opens a small modal with the larger photo and caption.
- **Backend:** none. **Where controlled:** Studio (four images and captions are typed in by the founder). Publish.
- **States:** missing image: gradient.
- **Proof:** `test-ui-kit-sections`. **Status:** Partial. Verified: code-read.
- **Gaps:** these are founder-uploaded pictures, not real shopper content: no Instagram or social feed, no moderation queue, no photo reviews, no "shop this" link per photo; the modal has `aria-modal` with no focus trap or return, and no arrows.

### A34. Bundle card and bundle grid (home sections)
- **Feature:** `BundleCardSection.js` (`BundleBox`), `BundleGridSection.js`. **Who:** anonymous.
- **What it does:** a card per bundle: "N-piece set", title, each component (image, title, ×quantity, "Sold out" or "No longer available"), set price, struck-through sum, "You save", and an add button that adds every component. A bundle that saves nothing, is disabled or is missing is hidden from shoppers (and explained to the founder in preview).
- **Backend:** `bundlesByIds` prefetch (one read for the page); money via `BundleFigure` (market-aware). **Where controlled:** Offers and Bundles (bundle), Studio (placement). Publish; the bundle's own state is live.
- **States:** available, sold out, not ready, hidden.
- **Proof:** `test-commerce-blocks`, `test-bundle-form`, `test-sections-render`.
- **Status:** Working. Verified: suite.
- **Gaps:** no quantity picker or "choose your own" bundle; no per-component variant choice.

### A35. Bundle page
- **Feature:** `/bundles/[slug]` (`app/(storefront)/bundles/[slug]/page.js`).
- **Who:** anonymous; closed store shows "Opening soon" before reading the bundle.
- **What it does:** title, description, the set and its honest maths (sum vs bundle price), one-tap add through the offers engine.
- **Backend:** `getBundle(slug)`; `closedStoreGate`; canonical in metadata. **Where controlled:** Offers and Bundles. Immediate.
- **States:** unavailable and out-of-stock words from `lib/commerce/bundle-words.js`; not found.
- **Proof:** `test-commerce`, `test-commerce-blocks`, `test-preview-frame`.
- **Status:** Partial. Verified: suite.
- **Gaps:** `const cur = "INR"` is hard-coded in the page (`:50`) and used for every figure, so a market shopper sees base-currency component prices; not in the sitemap; no Open Graph or JSON-LD; no breadcrumb schema.

### A36. Product details section (layout anchor)
- **Feature:** `ProductMainSection.js` (`product_main`, document type `product_layout`).
- **Who:** team (it only exists inside the product layout document).
- **What it does:** a protected placeholder that marks where the product page's buy box sits in the product layout document. It renders `ctx.productMain` if a caller passes one.
- **Backend:** none. **Controlled from:** Studio → Product layout (the section cannot be removed).
- **States:** nothing is rendered when no `productMain` is passed.
- **Proof:** `test-sections-render` (registry contract). **Status:** Stub. Verified: code-read.
- **Gaps:** the product page never passes `ctx.productMain` (grep `productMain` finds no caller); product layout is only a template choice (classic or editorial) plus accordion modules. A founder cannot reorder or add sections on the product page.

---

## Collections and cards

### A37. Collections index
- **Feature:** `/collections` (`app/(storefront)/collections/page.js`, `loading.js`).
- **Who:** anonymous.
- **What it does:** a grid of every collection that has at least one product (image, title, "N products"), with "Featured" badges on the founder's featured handles first, then the founder's order, then the rest A-Z; collections the founder hid are not listed. "← Back home".
- **Backend:** `getAllCollections()` (left join + `HAVING count > 0`, `lib/repo.js:61`), `resolvedCollectionsIndex()` (heals renamed handles by id). Edge, dynamic.
- **Where controlled from:** Studio → Collections index (featured, order, hidden). Publish.
- **States:** none: "No collections to show yet — please check back soon."; loading skeleton (`loading.js`).
- **Proof:** `test-storefront` (SF02), `test-effective-read`, `test-sections-render`.
- **Status:** Working. Verified: suite.
- **Gaps:** no search or filter on the index; no collection hierarchy (parent and child) or "shop by" groups; no collection images from the founder (Shopify image only); hidden collections remain reachable by URL, in the sitemap and in the automatic menu (D10); no pagination (every collection renders at once); `<title>` is "All collections" with no description or canonical.

### A38. Collection page: sort, filters, pagination
- **Feature:** `/collections/[handle]` (`app/(storefront)/collections/[handle]/page.js`, `components/CollectionControls.js`, `components/Pagination.js`, `CollectionOfferNote.js`).
- **Who:** anonymous.
- **What it does:** breadcrumb (Home / Collections / title), title, description, live collection-offer titles as pills ("Buy 2+, save more"; titles only, never targets), count and "page N of M". Controls are URL-backed: sort (Featured, Newest, Price low to high, Price high to low) in a client `<select>`; product-type chips (shown when 2+ types), "In stock", three price presets, brand chips (when 2+ brands, max six), and "Clear all". Two layouts: `standard` (a chip bar over the grid) and `sidebar` (the same links in a left rail), chosen per store or per collection. Products are 48 a page (24 when a price or brand filter is on); numbered pagination with Previous and Next. A page past the last returns 404.
- **Backend:** `getCollectionByHandle`, `getProductsInCollection` → `cardRows` (effective title, type, image; raw product type for the type filter) + `collectionCount`, `getCollectionTypeFacets` (raw product types), `facetSearchDb` when a brand or price filter is set, `resolvedCollectionPins` / `resolvedSurfaceTemplateFor("collection")`, `collectionOfferTitles`. Pins come from the published `collection_content_live` (a draft only for a valid preview). Emits `view_item_list` (first ten products) and BreadcrumbList JSON-LD.
- **Where controlled from:** Catalog → collection (pins, layout), Studio → Collection layout (template), Offers (the pills). Publish for pins and layout; offers at once.
- **States:** no products ("No products in this collection yet."), nothing matches ("Nothing matches these filters." + Clear all), loading skeleton, page past end (404), unknown handle (real 404 from `generateMetadata`).
- **Proof:** `test-storefront` (SF03 sort and filters), `test-effective-read`, `test-offer-progress`, `drill:search` covers `/search`, not this page; no drill for the collection page itself.
- **Status:** Partial. Verified: suite.
- **Gaps and defects:** adding a brand or price filter switches to a different engine that loses the founder's pin order and "Featured" sort, drops the strike-through compare-at price and the sale badge, and cuts the page size to 24 (`page.js:74-117`, D2); price presets are hard-coded rupee bands ("Under 500", "500 to 1,500", "1,500+", `:20-24`) and are not converted for a market (D3); no size, colour or other option facet and no multi-select (the search page has them, A43); no price slider; no grid-density toggle; no infinite scroll or "load more" (the other pagination styles exist but are never used, A39); no breadcrumb in the product page back to this collection; no `ItemList` or CollectionPage JSON-LD; no Open Graph; `aria-pressed` is set on links (invalid role); the grid's `h3` card titles follow an `h1` with no `h2`; collection description is plain text from Shopify.

### A39. Pagination component and its three styles
- **Feature:** `components/Pagination.js` (`numbered`, `load_more_progress`, `editorial_counter`).
- **Who:** anonymous.
- **What it does:** the collection page uses `numbered` (window of pages with ellipsis, Previous, Next, `aria-current`). The other two are Prev/Next links with a progress bar or a "01 / 12" counter.
- **Backend:** none.
- **Where controlled from:** nothing. The collection page passes `variant={template === "sidebar" ? "numbered" : "numbered"}` (`page.js:307`), so a founder cannot choose a style.
- **States:** one page: renders nothing.
- **Proof:** `test-ui-kit-sections` renders the three styles.
- **Status:** Stub (two of three styles have no way to be selected). Verified: code-read.
- **Gaps:** "load more" is a link to the next page, not an append; no infinite scroll.

### A40. Product card, product grid and quick add
- **Feature:** `components/ProductCard.js`, `ProductGrid.js`, `ProductCardQuickAdd.js`, `Price.js`, `FadeImage.js`.
- **Who:** anonymous.
- **What it does:** a square image (fade-in), small type label, two-line title, price ("from" when variants differ), a struck-through compare-at and a "-N%" sale badge, or a "Sold out" badge. Variants `default`, `compact`, `editorial`. Quick add (on the tabbed section) adds the default variant, or opens the product page when there are several. The first four cards of a grid are `priority` images.
- **Backend:** card fields from `cardRows` (`CARD_FIELDS`, `lib/catalog/effective.js:184`); money through `Price`/`useMoney` (market-aware).
- **Where controlled from:** Catalog (title, type shown, gallery overrides), Themes (look); price and stock are Shopify's.
- **States:** no image ("No image"), sold out, on sale.
- **Proof:** `test-effective-read`, `test-images` (renders `ProductCard`), `test-ui-kit-sections`.
- **Status:** Working. Verified: suite.
- **Gaps:** no second image on hover; no star rating or review count on the card; no colour swatches; no wishlist heart; no "low stock", "bestseller" or founder badge on the card (the `badge` exists on the product page only); no quick view; no compare; "from" shows only when `price_max > price_min`.

---

## Search

### A41. Header search box (typeahead)
- **Feature:** `components/SearchBox.js` in the header (all variants except `floating_pill`, which links to `/search`).
- **Who:** anonymous.
- **What it does:** type two or more characters and, after 200 ms, up to eight matches appear (image, title, type, price in the shopper's market); stale requests are cancelled. Empty focus shows "Explore quickly" (All collections, In stock, New arrivals) and up to six recent searches kept in `sessionStorage`, with Clear. ↑ ↓ Enter Escape work. Enter or "View all results" goes to `/search?q=`.
- **Backend:** `GET /api/search` (A42).
- **Where controlled from:** nothing; placeholder and quick links are fixed.
- **States:** loading ("Searching…"), no match (Clear search, Browse collections), error (shows empty), recent, idle.
- **Proof:** `drill:search` (the page, not the box); no test of the box.
- **Status:** Partial. Verified: code-read.
- **Gaps:** `role="combobox"` without `aria-controls`, `aria-activedescendant` or a listbox, and no live region for results (WCAG 4.1.2); no collection, page or journal results; no "did you mean"; no popular searches; results are not market-aware for the price filter; no voice or image search; recent searches reset per tab session.

### A42. `GET /api/search`
- **Feature:** `app/api/search/route.js`.
- **Who:** anonymous.
- **What it does:** `?q=` shorter than two characters answers `{hits: [], source: "none"}`; otherwise tries Typesense (limit 8) and falls back to the SQL engine on no config, error or empty config; on a database error answers `{source:"error"}`. Hits carry handle, title, image, price, currency, display type, availability.
- **Backend:** `typesenseSearch` (`lib/typesense-search.js:37`), `searchProductsInDb` → `effective.search` (`lib/catalog/effective.js:491`: every word must match the effective title, display type, vendor, or a raw tag; in-stock first, then title prefix, then title). `rateLimit` 30 per minute per IP, in memory per instance. Edge, dynamic, wrapped by `storefrontHandler` (503 in maintenance).
- **Where controlled from:** Nothing the founder edits: the Typesense namespace is set by provisioning; the index is rebuilt on a Shopify sync and when a product's content is published (`lib/catalog/search-reindex.js`).
- **States:** short query, hits, none, error.
- **Proof:** `test-search-effective` (74 asserts: published names reach search at once), `test-effective-read`, `test-storefront` (SF05 SQL).
- **Status:** Working. Verified: suite.
- **Gaps:** tags are searchable here even though they are never shown as filters (D18); the Typesense key used on the public edge path is the admin key (`typesense-search.js:39`, D17); the limiter is per instance, so it does not bound a distributed scrape (D21); no result caching or CDN; no synonyms or merchandising rules; no search analytics view for the founder beyond the `search` event (a `search-report` script exists, `scripts/search-report.js`); a closed store still answers (D1).

### A43. Search results page, filters, sort and pagination
- **Feature:** `/search` (`app/(storefront)/search/page.js`, `components/search/{FacetRail,FacetSheet,ActiveFilters,PriceRange,SearchSort}.js`, `lib/catalog/facets.js`).
- **Who:** anonymous.
- **What it does:** with a query of two or more characters, or any filter, it shows "Results for “q”", the count and a 24-per-page grid. Filters are plain links, so they work without JavaScript and Back restores them: "In stock only", Product type, Brand, up to six option groups (Size, Colour, …; OR inside a group, AND across), and a Min/Max price form; "Show all (N)" after eight values; counts are disjunctive. Active filters show as removable chips with "Clear all". Sort: Relevance, Price low to high, Price high to low, Newest. On a phone "Filters (N)" opens a full-height sheet with a focus trap, Escape and a "Show N products" button. Paging uses numbered links; a page past the end redirects to the last. A filtered page is `noindex, follow`. Price bounds are typed in the shopper's currency and converted back to base for the query. Emits `search` and `select_item` (with position).
- **Backend:** `parseFacetParams` (the only input any query sees), `runFacetSearch` (`lib/catalog/facet-search.js`): Typesense `multi_search` (one result query plus one count query per selected group) or the SQL engine (`facetSearchDb`, one UNION ALL statement over `products`, `product_content_live`, `variants` options via `json_each`). Values and counts are effective published values only, never a draft and never Shopify tags. Limits: 20 values a group, 6 selected groups, 100 pages.
- **Where controlled from:** Catalog (the display type and vendor shown are the published overlay); option facets come from Shopify variants; nothing to configure which facets show.
- **States:** no query ("Type at least 2 characters to search."), no match (with filters: "No products match these filters." + Clear all; without: "No products match “q”." + Browse all collections), loading skeleton (`loading.js`), full facets (Remove a filter first), Typesense failure (SQL serves, logs `search_facets_fallback`).
- **Proof:** `test-search-facets` (55 asserts: both engines, page harness), `test-search-effective`, `drill:search` (30 products, desktop and phone, sheet focus, Back), `test-markets`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no suggestions or "did you mean" on a zero-result page; no related collections or popular products on empty results; no saved or shareable filter sets beyond the URL; no facets for tags or "on sale"; no price histogram or slider; sort has no "Best selling" or "Top rated"; hits show the base-engine price only (no compare-at or sale badge, `page.js:51-60`); no infinite scroll; `/search` with no query is listed in the sitemap (D9).

### A44. Typesense versus the SQL engine
- **Feature:** `lib/typesense-search.js`, `lib/catalog/facets.js facetSearchDb`, `lib/catalog/search-doc.js`, `search-reindex.js`.
- **Who:** anonymous (reads); the sync and publish jobs (writes the index).
- **What it does:** Typesense is used only when `TYPESENSE_HOST` and `TYPESENSE_ADMIN_API_KEY` are set and the store has its own `typesense_collection` namespace; otherwise, or on any error, the SQL engine serves with the same result shape. A platform tenant never falls back to the shared env index (`productsCollection`, `typesense-search.js:14-18`). Typesense gives typo tolerance (2 typos) and exact-match priority; the SQL engine is a `LIKE` match per word with a fixed rank. The one-product reindex runs when a founder publishes a product's content.
- **Backend:** Typesense REST over `fetch` (edge-safe); `typesense` SDK only in the Node sync. Tables: `products`, `product_content_live`.
- **Where controlled from:** provisioning and operator tools; the founder has no switch.
- **States:** configured, not configured, index older than the option fields (SQL serves until a full sync).
- **Proof:** `test-search-facets`, `test-search-effective`, `test-first-sync`.
- **Status:** Working. Verified: suite. Typesense itself was never run against a real server in these suites (a stub evaluates `filter_by`).
- **Gaps:** the production store uses SQL unless Typesense is configured (not hosted yet per `CLAUDE.md`); no synonyms, stop words, curation or per-field weights editor; the SQL `LIKE` has no stemming or typo tolerance; a large catalog scans every product per query (a `LIKE '%x%'` over title, type, vendor and tags).

---

## Product page

### A45. Product page (route, data, layouts)
- **Feature:** `/products/[handle]` (`app/(storefront)/products/[handle]/page.js`, `loading.js`, `components/pdp/PdpLayouts.js`). Two layouts, `classic` (gallery left, buy column right) and `editorial` (full-width lead photo, centred title, story column, sticky buy panel at the right).
- **Who:** anonymous, signed-in shopper; a team preview sees the product's saved draft laid over the live row (`productFor`, `page.js:29-35`; shoppers never get an overlay).
- **What it does:** breadcrumb, vendor line with the founder's badge, `<h1>`, the buy box (A47), wishlist button, Details/Additional info/Shipping tabs (A49), Frequently paired together (A50), plugin slots (A54), and "Pairs well with" (A51). Emits `view_item`. Unknown handle returns a real 404 from `generateMetadata` (so the loading boundary cannot commit a 200 first).
- **Backend:** `productPage(handle)` (`lib/catalog/effective.js:309`: one product statement with the published overlay joined, then variants and images in parallel); `resolvedPdpPairs`, `resolvedPdpExtras`, `resolvedProductOverride`, `resolvedSurfaceTemplateFor("pdp", id)`, `defaultVariantsByHandles`, `reviewRating`, `storefrontMarket`. Tables: `products`, `variants`, `product_images`, `product_content_live`, `collection_products`, placement and plugin tables. Runs twice per request (metadata and page), because the read is not wrapped in React `cache()` (see Performance). Edge, dynamic.
- **Where controlled from:** Catalog → product (title, description, gallery, type shown, vendor shown, SEO title and description, share image, badge, accordion modules, "pairs well with", layout template); Studio → Product layout (extra accordions, family template). Price, stock, options and variants are Shopify's. Publish.
- **States:** loading skeleton (`loading.js`), not found (404), sold out (button "Sold out"), no image ("No image"), invalid option combination (message), draft preview.
- **Proof:** `test-effective-read` (105 asserts), `test-storefront` (SF04), `test-mobile-buy`, `test-product-content`, `test-reviews` (rating JSON-LD), `test-preview-frame`, `test-plugin-slots`, `drill:smoke` (three widths), `drill:mobile-cart`.
- **Status:** Working. Verified: suite, drill.
- **Gaps and defects:** the visible breadcrumb is "Home / <product type> / title" with the type as plain text, while the JSON-LD BreadcrumbList says "Home / Collections / title" (D14); a renamed Shopify handle 404s (D12); `editorial` shows at most five photos and uses plain `<img>` with the full-size file and no srcset (D15); no recently viewed, no size guide, no Q&A, no "notify me when back in stock", no store locator or stock-by-location, no video or 3D, no inventory count or low-stock line, no share buttons, no estimated delivery without a PIN, no "ships from", no product comparison, no variant in the URL, no per-product sections beyond accordions.

### A46. Product gallery
- **Feature:** `components/ProductGallery.js` (classic layout only).
- **Who:** anonymous.
- **What it does:** one large square image and a row of 64px thumbnails; a click swaps the large image. The gallery sticks while the buy column scrolls (`lg:sticky`). The founder's published gallery (a list of `{url, alt}`) replaces Shopify's photos and its first item is the featured image.
- **Backend:** `images` from `productPage`; Shopify images resized by Shopify's CDN through `shopifyLoader` (`?width=N`), library photos served as-is (A76).
- **Where controlled from:** Catalog → product → Gallery (order, alt). Publish.
- **States:** no image, one image (no thumbnails).
- **Proof:** `test-images` (renders the gallery), `drill:smoke`.
- **Status:** Working. Verified: suite.
- **Gaps:** no zoom, lightbox, pinch or swipe; no video, 360 or 3D; the gallery does not switch to the chosen variant's image (variants carry `image_url`, used only in the sticky bar); thumbnails have `aria-label="View image N"` but no `aria-current` or alt; keyboard users cannot step with arrows; the first image is always `priority` even when below a banner.

### A47. Buy box: price, options, quantity, add to cart
- **Feature:** `components/ProductPurchase.js`.
- **Who:** anonymous; adds to the shopper's cart (cookie).
- **What it does:** price in the shopper's market, strike-through compare-at and "Save N%", "● In stock" or "● Sold out", option pickers as pressed buttons (combinations that do not exist are struck through with a dashed border; sold-out ones struck through), the default variant is the first in stock, a quantity stepper (min 1, no max), "Add to cart" (disabled while adding, with no double tap), "Added ✓ — View cart" that opens the drawer, subscription choice (A53) and the delivery check (A52) when the store has no market. It tells the sticky bar and the "paired together" box which variant is chosen through a `storeasy:variant` event.
- **Backend:** `addItem(variantId, qty, { subscriptionInterval })` → `POST /api/cart` (price, title and image are derived on the server from the variant id, never from the page).
- **Where controlled from:** Shopify (variants, price, stock); Catalog (title); Offers (discount messages appear in the cart).
- **States:** no variant selected ("Select options"), invalid combination message, sold out, adding, added.
- **Proof:** `test-mobile-buy`, `drill:mobile-cart`, `test-markets`, `test-effective-read`, `drill:smoke`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the chosen variant is not in the URL (no `?variant=`, so a shared link opens the default and a refresh loses it); quantity has no ceiling tied to stock and cannot be typed; only text buttons for options (no colour swatches or image swatches, no dropdown for long lists); the only stock words are In stock or Sold out (no "Only 3 left"); no "notify me" on sold out; no gift wrap or personalisation field; no per-variant price range display on the picker; subscription and delivery check are hidden for any market other than the store's own.

### A48. Sticky buy bar (phone)
- **Feature:** `components/pdp/StickyBuyBar.js`.
- **Who:** anonymous, below `lg` only.
- **What it does:** appears once the main Add button has scrolled above the screen: thumbnail, title, chosen variant, price (the subscription unit price when subscribing), compare-at, and a button that says Add to cart, Adding…, View cart, Sold out, or "Choose size" (which scrolls to and focuses the first option group). Hidden when the cart drawer is open. Page gets bottom padding so the bar never covers the footer. Always in the DOM, `inert` while hidden.
- **Backend:** none (state from `ProductPurchase`).
- **Where controlled from:** not configurable.
- **States:** add, adding, view, soldout, choose; honours reduced motion.
- **Proof:** `test-mobile-buy` (34 asserts), `drill:mobile-cart` (bar stage).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the consent banner (z-50) overlaps it on first visit; no quantity control; not shown on tablets or desktop.

### A49. Product tabs (Details, Additional info, Shipping & exchanges)
- **Feature:** `components/pdp/PdpTabs.js`, assembled by `PdpLayouts.ProductTabsBlock`.
- **Who:** anonymous.
- **What it does:** pill tabs. Details is the description (the founder's published HTML, else Shopify's, passed through `sanitizeHtml`; else plain text). Additional info is accordions from the product's own modules plus the store's product-layout extras. Shipping & exchanges is fixed copy.
- **Backend:** `sanitizeHtml` (`lib/sanitize.js`, allow-list; drops script, style, iframe, object, svg).
- **Where controlled from:** Catalog → product (description, modules); Studio → Product layout (extras). The Shipping tab is not editable. Publish.
- **States:** no description and no modules: only the Shipping tab.
- **Proof:** `test-ui-kit-sections` (PdpTabs), `test-effective-read`, `test-product-content`.
- **Status:** Partial. Verified: suite.
- **Gaps:** the Shipping tab text is hard-coded and claims eligible exchanges and returns can be requested from the order history (`PdpTabs.js:67-72`), whatever the store's policy (D16); no link to the shipping or returns policy page; tabs have no arrow-key movement or `aria-controls`; the accordion key is the title, so two modules with the same title collide; no size guide, ingredients, care or spec table block; no video or downloadable PDF.

### A50. "Frequently paired together"
- **Feature:** `components/pdp/FrequentlyBoughtTogether.js`.
- **Who:** anonymous.
- **What it does:** a box listing this product (with the variant the shopper chose) and up to two single-variant, in-stock paired products, each with a tick; shows "Combined: ₹N" and "Add N selected (₹N)" which adds them in one call and then says "Added N to cart ✓". Hidden unless at least two items qualify.
- **Backend:** pairs from A51; `defaultVariantsByHandles`; `cart.addItems(..., { requireAvailable: true })`.
- **Where controlled from:** Catalog → product → Pairs (manual list) or automatic from shared collections. Publish.
- **States:** hidden; pending; added.
- **Proof:** `test-ui-kit-sections`.
- **Status:** Partial. Verified: suite.
- **Gaps:** the label says "paired", not "bought together": it is based on shared collections, not on orders; the combined and per-item prices use `formatMoney` and ignore the shopper's market (`:95,120,136`, D5); a paired product with options is dropped, not offered with a picker; no bundle discount is applied unless an Offers rule exists; capped at two partners.

### A51. "Pairs well with"
- **Feature:** `PairsSection` in `PdpLayouts.js`.
- **Who:** anonymous.
- **What it does:** up to four in-stock product cards under the page: the founder's manual list for this product, else products that share the most collections with it.
- **Backend:** `getPdpPairs` (`lib/catalog/upsells.js:21`) → `byIds` or `cardRows({ sharedWith })` (join through `collection_products`, in stock only).
- **Where controlled from:** Catalog → product → Pairs. Publish.
- **States:** none: section omitted.
- **Proof:** `test-effective-read`, `test-storefront`.
- **Status:** Working. Verified: suite.
- **Gaps:** no "similar products", "recently viewed" or "customers also viewed"; no personalisation; the automatic list has no recency or margin signal.

### A52. Delivery check and PIN code lookup
- **Feature:** `components/pdp/DeliveryCheck.js` → `GET /api/pincode?pin=` (`app/api/pincode/route.js`).
- **Who:** anonymous. Hidden when the shopper is in a non-base market.
- **What it does:** the shopper types a six-digit PIN and gets the city and state, the estimated delivery date (with the store's cut-off and time zone), whether cash on delivery is available for that PIN, and the free-shipping threshold. The last PIN is saved in the browser and re-checked on later visits.
- **Backend:** `pincodeAnswer` (`lib/pincode`, bundled India Post dataset read with `node:fs`), `tenantShippingConfig`, `estimateFor`; COD uses the checkout's own gates (open store, link secret, SMS available). `rateLimitAsync` 30 per minute per IP; `no-store`; the log line never holds the PIN. Node runtime.
- **Where controlled from:** Settings → Shipping (zones, days, cut-off, COD rules, free threshold, time zone). Immediate (30 s).
- **States:** bad PIN (400), PIN not in the dataset ("not found" words, estimate still shown), no estimate configured (null), busy.
- **Proof:** `test-pincode` (46 asserts), `test-cod-checkout`, `test-shipping`.
- **Status:** Working. Verified: suite.
- **Gaps:** India only; the answer is the same for every product (no per-product weight, ship-from or made-to-order lead time, no per-variant stock location); COD fee or limit not shown; the free-shipping line uses the base currency; no courier-serviceability check from Shiprocket on this path; no "deliver to" field in the header; no geolocation.

### A53. Subscription choice
- **Feature:** `components/pdp/SubscribeChoice.js` → `GET /api/cart?subscribe=<product id>`.
- **Who:** anonymous. Hidden in any market other than the store's own.
- **What it does:** when the Subscriptions app offers the product, shows "One-time" or "Subscribe and save N%: ₹X every [30] days", with the interval list and the server's unit price. The choice goes with Add to cart as `subscriptionInterval`. The page says "You pay for each delivery when it's due. Nothing is charged automatically."
- **Backend:** the cart route answers prices for the chosen variant from the server; renewals are reminders to pay (the Subscriptions app's sweep).
- **Where controlled from:** Apps → Subscriptions (products, intervals, percent). At once.
- **States:** not offered (nothing renders); one fetch per page view after load (the box appears late).
- **Proof:** `test-subscriptions`, `test-plugin-sweeps`.
- **Status:** Partial. Verified: suite.
- **Gaps:** it is a pay-per-delivery reminder, not an auto-charge subscription; the fetch after hydration makes the box pop in and can shift layout; prices use `formatMoney` (base); no skip, swap or pause from the product page (the account handles it); no subscription-only products.

### A54. Plugin slots on the storefront (stars, reviews, trust badges, notices)
- **Feature:** `components/plugins/PluginSlot.js` and `components/plugins/blocks/*`. Slots on this surface: `storefront.pdp.under_price`, `storefront.pdp.under_atc`, `storefront.pdp.below_fold`, `storefront.footer.above` (`lib/plugins/slots.js:17-21`). Primitives: `badge_row`, `notice`, `rating_summary`, `review_list`, `link_list`, `tracking_timeline`.
- **Who:** anonymous. In a founder's preview a block that is switched off also shows, with a note.
- **What it does:** a block is drawn by a Storeasy server component from validated props; no plugin JavaScript reaches the browser. Today's blocks: Reviews "Stars" under the price and "Reviews" below the details; Trust badges "badges" under Add to cart and below the details, and "guarantee" below the details and above the footer. A slot that cannot be read renders nothing.
- **Backend:** `slotBlocks(name, ctx)` (`lib/plugins/placement.js`), one read per slot per request, no cross-request cache (docs/DECISIONS.md: the tagged cache did not clear across runtimes). Kill switch `ff_plugin-<id>` hides a plugin's blocks.
- **Where controlled from:** Apps → each app (install, turn on, per-block Live or Off and placement). Immediate.
- **States:** empty slot (nothing), off (preview note), killed by Storeasy (hidden), read failure (hidden, logged `plugin_slot_failed`).
- **Proof:** `test-plugin-slots` (81 asserts), `test-reviews`, `drill:plugins`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no slot on cards, collection pages, search or the home page; no slot between title and price; blocks cannot be reordered across plugins from one screen; four slots only.

### A55. Star rating and review list on the product page
- **Feature:** `components/plugins/blocks/RatingSummary.js`, `ReviewList.js`, `Stars.js`, `components/reviews/ReviewsHistogram.js`.
- **Who:** anonymous.
- **What it does:** under the price: five stars, the average and "(N reviews)" linking to `#reviews`. Below the details: the average, count, a star distribution (each row links to `/reviews?star=N`), the newest approved reviews (star, title, body, name, "Verified buyer", date, optional store reply) and "See all reviews". Nothing shows while a product has no approved review.
- **Backend:** `productStats`, `approvedReviews` (`lib/reviews/store.js`, `stats.js`); all text is React-escaped plain text. Aggregate also feeds JSON-LD (A66).
- **Where controlled from:** Apps → Reviews (turn on; Stars and Reviews blocks Live; show replies); Reviews (console: moderate, reply). Approval is immediate.
- **States:** none (hidden), some.
- **Proof:** `test-reviews` (86 asserts), `drill:plugins`.
- **Status:** Working. Verified: suite.
- **Gaps:** every review carries "Verified buyer" because reviews can only be written from a post-purchase invite link, which is honest but means no way to review without an order; no photos or video in reviews; no helpful votes; no sort (newest only, star filter on the all-reviews page); no Q&A; no ratings on product cards, collection or search; no individual `Review` JSON-LD; no import of past reviews from Judge.me or Shopify; no review request form on the page.

### A56. All reviews page
- **Feature:** `/products/[handle]/reviews` (`products/[handle]/reviews/page.js`).
- **Who:** anonymous.
- **What it does:** all approved reviews of one product, 20 a page, newest first, with the star histogram acting as a filter (`?star=N`) and Newer/Older links.
- **Backend:** `productStats`, `approvedReviews`, `slotBlocks("storefront.pdp.below_fold")` to confirm the Reviews block is Live. Node, dynamic. A 404 unless Reviews is enabled, not killed and its block Live, the product has an approved review, and the page is in range.
- **Where controlled from:** Apps → Reviews. Immediate.
- **States:** empty star filter ("No N-star reviews yet."), end of list.
- **Proof:** `test-reviews`.
- **Status:** Working. Verified: suite.
- **Gaps:** not in the sitemap; `generateMetadata` gives only a title and canonical (no description, no `noindex` on star-filtered or deep pages); no sort or search.

### A57. Review-writing and opt-out pages (signed links)
- **Feature:** `/reviews/write`, `/reviews/optout` (`reviews/write/page.js`, `reviews/optout/page.js`) and `POST /api/reviews`.
- **Who:** a buyer holding a signed invite link (the link is the proof). No sign-in.
- **What it does:** a plain HTML form (works without JavaScript): rating, title, body, display name. The review is stored as pending. The opt-out page shows a button that POSTs (a mail scanner opening the link changes nothing). The token is stripped from the address bar; no third-party pixels load on these paths (`lib/track/no-pixels.js`); referrer `origin`; `noindex`.
- **Backend:** `submitReview`, `recordOptOut`, `verifyOptOutToken`; `rateLimit` 10 per hour; `sameOrigin` check; every refusal uses one sentence.
- **Where controlled from:** Apps → Reviews (invite timing); moderation on the Reviews screen.
- **States:** form, done, refused link, field errors, server error.
- **Proof:** `test-reviews` (tokens tampered, expired, other-store, replayed).
- **Status:** Working. Verified: suite.
- **Gaps:** no photo upload; no way to write a review without an invite; limiter is per instance.

### A58. Wishlist (button, page, API)
- **Feature:** `components/WishlistButton.js` (product page), `components/WishlistPage.js` (`/wishlist`), `POST /api/wishlist`, header heart link.
- **Who:** anonymous (list in this browser's `localStorage` key `_wl_v1`, up to 100); a signed-in shopper may merge it into the account.
- **What it does:** "Save for later" toggles; the page lists saved items with image, title, price and state (ok, "sold out right now", "no longer in the catalog"), Remove, Clear all. When signed in, "Merge into my account" moves the list; nothing merges on its own. The page is `noindex`.
- **Backend:** `resolveWishlist(items)` (`lib/wishlist.js`) answers handle, title, price, availability for the listed handles only; `rateLimit` 30 per minute; account side is `/api/account` (account section).
- **Where controlled from:** not configurable.
- **States:** empty, loading ("Loading…"), unavailable, gone, signed in or out.
- **Proof:** `test-shopper-reads` (anonymous resolution reads nothing about the shopper), `test-api-shapes`.
- **Status:** Partial. Verified: suite.
- **Gaps:** the list shows prices as `₹` + `toLocaleString("en-IN")` whatever the store currency or market (`WishlistPage.js:12`, D6); no add-to-cart or move-to-cart on the list; no heart on cards or collection pages; no wishlist count in the header; no share link; no back-in-stock or price-drop alerts; the saved variant is stored but not shown; the button renders nothing until after hydration, so it pops in.

---

## Quiz and content pages

### A59. Product-finder quiz (shopper side)
- **Feature:** `/quiz/[slug]` (`quiz/[slug]/page.js`, `components/QuizRunner.js`) and `POST /api/quiz/[slug]`.
- **Who:** anonymous. A quiz is reachable only while it is On.
- **What it does:** one question per screen with a progress bar and "← Back"; picking an option moves on; after the last answer the server scores the tags (deterministic, no AI) and returns up to four in-stock products with matching tags. The result shows "Matched on: …" and the cards (price in the shopper's market). An optional, explicitly consented box sends one email with the picks (24-hour per-address dedup, honeypot, "no list, no follow-ups").
- **Backend:** `getQuiz(slug)` (`quizzes` table, `enabled`), `scoreQuiz`, `recommendProducts` (`lib/quiz.js:92`: reads every in-stock product with its raw tags into memory, then ranks in JS), `notify` for the email, `closedStoreGate`. `rateLimitAsync` 10 per minute; `sameOrigin` required. A closed store answers "Opening soon" before reading the quiz.
- **Where controlled from:** Quizzes (console): questions, option tag weights, On or Off. Turning On needs the publish permission. Immediate. Nothing links to a quiz unless the founder adds a link on a page.
- **States:** question, loading ("Matching…"), results, no match ("Nothing in the catalog matches those answers right now" + browse link), server error banner, email sent.
- **Proof:** `test-quizzes-ui`, `test-preview-frame` (closed store leaks nothing), `drill:quizzes` (console side: make, try, turn on, shopper sees it through a preview), `test-security`.
- **Status:** Partial. Verified: suite, drill.
- **Gaps and defects:** a network failure during the answer fetch is not caught, so the screen stays on "Matching…" (`QuizRunner.js:30-44`, D11); the recommender reads the whole in-stock catalog per submission (a large store pays for it every time); no quiz index page, no sitemap entry, no Open Graph, no share of results; results are not saved and have no URL; no progress save; no analytics events (no `quiz_start` or `quiz_complete`); no images or multi-select questions; no tie to a collection or an add-all-to-cart button; the picks email is plain text.

### A60. Content pages: About and Policies (and any founder page)
- **Feature:** `/about`, `/policies/[slug]` (`about/page.js`, `policies/[slug]/page.js`, `components/ContentPage.js`).
- **Who:** anonymous.
- **What it does:** a breadcrumb (Home / title), `<h1>`, an optional "Effective from <date>" for legal pages, the page's sections in order (text, rich text, FAQ, image with text, banner, newsletter, press, UGC, trust, bento, routine, comparison), and a footer line "Operated by <legal name> · Questions? Contact us". `/policies/<slug>` serves any enabled page of the "page" family; campaign and journal pages are refused there. `/about` is the page with slug `about`.
- **Backend:** `resolvedContentPage(slug)` (`lib/content/resolve.js:421`) reading the published page list and the page's document version; `siteLegalName()`. Edge, dynamic. A disabled page, a page not yet published, or a draft is not found.
- **Where controlled from:** Studio → Pages (create, edit, enable, order, "Effective from"); policy drafts are generated but never published automatically (CLAUDE.md "Drafts only"). Publish.
- **States:** page not found (404), page with no visible sections ("There's nothing on this page yet" + collections link).
- **Proof:** `test-storefront` (SF13/SF14, cross-tenant legal text), `test-policy-start`, `test-sections-render`, `test-effective-read`.
- **Status:** Working. Verified: suite.
- **Gaps:** only BeastLife's own tenants get default About, Contact and policy copy (`lib/content/resolve.js:78 defaultPage`, `lib/brand-tenants.js`); every other store starts with no pages until the founder publishes some; no table of contents or last-updated date for non-legal pages; no per-page Open Graph image; no `WebPage` or `Organization` JSON-LD; the page template is one centred column with no hero.

### A61. Contact page, contact form and `POST /api/contact`
- **Feature:** `/contact` (`contact/page.js`), `components/ContactForm.js`, `app/api/contact/route.js`.
- **Who:** anonymous.
- **What it does:** the founder's contact page (if one exists) with the form under it; otherwise "Contact <store>" and the form. Name, email, message (10+ characters); a hidden `website` honeypot; states idle, sending, "Message received ✓", server errors in an alert list, 429 words.
- **Backend:** `submitContactMessage` (`lib/notifications.js:140`): a `contact_messages` row plus a queued email to the store's support address; the job runs in `after()`. `rateLimit` 5 per hour per IP (in memory); `closedStoreGate` refuses on a never-published store. Node.
- **Where controlled from:** Studio → Pages (the contact page copy), Settings (support email: where the mail goes). Messages are listed on Integrations (last 20); a failed delivery raises a Dashboard flag.
- **States:** idle, sending, received, validation errors, rate limited, closed store.
- **Proof:** `test-copy` (pages), `test-security`, `test-open-checks`; no suite drives the form end to end.
- **Status:** Working. Verified: code-read.
- **Gaps:** no CAPTCHA beyond the honeypot; no order-number field or topic select; no attachment; no WhatsApp or chat link; no reply tracking, ticket number or SLA text; if the store has no support email the message is stored but delivered nowhere; no map, hours or address block unless the founder writes them.

### A62. Journal index and post
- **Feature:** `/journal`, `/journal/[slug]` (`journal/page.js`, `journal/[slug]/page.js`).
- **Who:** anonymous.
- **What it does:** the index lists posts newest first by publish date (title, description, date); a post renders as a content page (A60). Scheduled posts stay invisible until their window opens; a renamed post's old URL answers a permanent redirect.
- **Backend:** `resolvedJournalEntries()` (one index read on a documents store), `resolvedContentPage`, `campaignVisible` (window check), `resolvedSlugRedirect`. Posts are also in the sitemap once their window opens.
- **Where controlled from:** Studio → Pages (family "journal", window dates). Publish or scheduled publish.
- **States:** none ("Nothing published yet — check back soon."), post not found, outside window (404).
- **Proof:** `test-storefront`, `test-publish-schedule`, `test-perf-docs`.
- **Status:** Working. Verified: suite.
- **Gaps:** no images or author on the index or post, no categories or tags, no pagination, no related posts or "shop the products in this story", no RSS or Atom feed, no `Article` JSON-LD, no Open Graph, no reading time, no share buttons, no comments.

### A63. Campaign landing pages
- **Feature:** `/campaigns/[slug]` (`campaigns/[slug]/page.js`).
- **Who:** anonymous with the link; not indexed.
- **What it does:** a content page in the "campaign" family, shown only inside its UTC window (outside it is a 404, so a dead link never shows an old offer). UTM parameters on the visit are appended to internal links in rich text and FAQ answers so attribution survives the click-through. Emits `view_campaign` with the UTM values.
- **Backend:** `resolvedContentPage`, `campaignVisible`, `pickUtmParams`, `appendUtmToHtml` (`lib/content/utm.js`). robots `noindex`; excluded from the sitemap and `/campaigns/` is disallowed in `robots.txt`.
- **Where controlled from:** Studio → Pages (family "campaign", window). Publish.
- **States:** active, not yet started or ended (404).
- **Proof:** `test-storefront`, `test-events`.
- **Status:** Working. Verified: suite.
- **Gaps:** UTM is carried only through links inside rich text and FAQ, not buttons in other sections or the header; no A/B or personalisation; no countdown; the window is UTC only.

### A64. Page windows, families and slug redirects
- **Feature:** `lib/content/pages.js`, `resolvedSlugRedirect`.
- **Who:** anonymous (effect only).
- **What it does:** every page has a family (`page`, `campaign`, `journal`), an enabled flag and an optional UTC start and end. A page outside its window, disabled or of the wrong family is not served on that route. A renamed slug leaves a redirect row (permanent) that journal posts use.
- **Backend:** `cms_pages` rows through the release reader; `page_redirects`.
- **Where controlled from:** Studio → Pages. Publish.
- **States:** visible, scheduled, expired, disabled.
- **Proof:** `test-publish-schedule`, `test-storefront`.
- **Status:** Partial. Verified: suite.
- **Gaps:** redirects are used for journal posts only; a renamed content page, product handle or collection handle gets no redirect (D12); no redirect manager UI or bulk import.

---

## SEO

### A65. Page titles, descriptions, canonicals
- **Feature:** `generateMetadata` in `layout.js:47-82` and in the product, collection, search, content, journal, quiz and bundle pages.
- **Who:** crawlers and anonymous shoppers.
- **What it does:** default title `<store title>` with template `%s · <store>`; description is the store tagline; product pages use the founder's SEO title and description first, then the title and the first 160 characters of the description; canonical `alternates` on the product, collection (page 2+ keeps `?page=`), about, contact, policies, journal and bundle pages; a filtered search page is `noindex, follow`; wishlist, campaigns, review pages are `noindex`; a closed store is `noindex, nofollow` with a neutral title; maintenance replaces every title.
- **Backend:** `siteName/Title/Tagline/Url` (`lib/site.js`), `tenantCfg`, `metadataBase` from the store's own origin.
- **Where controlled from:** Catalog → product → SEO title, description, share image; Settings → store details (site title, tagline, URL); Studio → page title and description. Publish.
- **States:** gated host (`title "Store"`, `noindex`).
- **Proof:** `test-storefront`, `test-effective-read`, `test-maintenance` (no absolute title outside the gate), `test-search-facets` (noindex on filters).
- **Status:** Partial. Verified: suite.
- **Gaps:** Open Graph and Twitter cards are set only on the product page (`products/[handle]/page.js:50-55`, with `type: "website"` rather than `product`, no price or availability tags); the home, collection, content, journal and bundle pages share no image, so social shares have no preview; no collection SEO title or description override (collection metadata uses Shopify's description); no per-page SEO fields for pages or journal posts beyond title and description; no `hreflang`; no `<meta name="robots" max-image-preview>`; the storefront has no default share image setting.

### A66. Structured data (JSON-LD)
- **Feature:** Product + BreadcrumbList on the product page (`productJsonLd`, `page.js:65-111`); BreadcrumbList on the collection page (`collections/[handle]/page.js:309-322`); `ldJson` escapes `<`.
- **Who:** crawlers.
- **What it does:** Product with name, description, up to six images, brand (display vendor or the store), `Offer` or `AggregateOffer` (price in the shopper's market and currency, `InStock` or `OutOfStock`, `offerCount`), and `aggregateRating` only when the Reviews stars are Live and a review is approved. BreadcrumbList on products and collections.
- **Backend:** `lib/reviews/jsonld.js`, `convertPrice`.
- **Where controlled from:** Apps → Reviews (turns the rating on); Catalog content. Publish.
- **States:** no rating (omitted); sold out (OutOfStock).
- **Proof:** `test-reviews` (escaping and aggregate), `test-markets`.
- **Status:** Partial. Verified: suite.
- **Gaps:** the product BreadcrumbList names "Collections" while the page shows the product type (D14); no `sku`, `gtin`, `mpn`, `priceValidUntil`, `itemCondition`, `seller`, `shippingDetails` or `hasMerchantReturnPolicy` (needed for Google merchant listings); `Offer.price` for a market shopper changes the page's structured data per visitor, so Google (which crawls without a market cookie) sees the base price, fine, but a shopper-specific price can differ from the Merchant Center feed; one Offer for all variants (no per-variant offers or `hasVariant`); no individual `Review` items; no `Organization`, `WebSite` + `SearchAction`, `FAQPage`, `ItemList`, `Article` or `LocalBusiness`.

### A67. Sitemap (`/sitemap.xml`)
- **Feature:** `app/sitemap.js`.
- **Who:** crawlers.
- **What it does:** this host's origin; home (daily, 1.0), `/collections`, `/search`, `/journal` and each live post, each enabled content page (about and contact at their own paths, the rest under `/policies/`), every collection (with `updated_at`) and every product (with `updated_at`). A closed store lists only `/`. The marketing host lists its own seven routes.
- **Backend:** `db.selectFrom("products")` and `collections` (all rows), `resolvedContentPageList`, `resolvedJournalEntries`, `isStoreClosed`. Dynamic per request; no cache.
- **Where controlled from:** nothing; follows what is live.
- **States:** closed, open, marketing host.
- **Proof:** `test-perf-docs` (pointer reads), `test-audit-hotfixes` (origin per host); no suite reads the XML.
- **Status:** Partial. Verified: code-read.
- **Gaps:** it lists collections that have no products and ones the founder hid from the index (it reads the raw `collections` table, D9, D10); lists `/search`; no sitemap index or chunking, so a catalog over 50,000 URLs breaks the format limit; no `lastmod` for static pages; no image or video entries; bundles, quizzes and per-product review pages are not listed; every request scans both tables (no cache or `Cache-Control`).

### A68. robots.txt
- **Feature:** `app/robots.js`.
- **Who:** crawlers.
- **What it does:** allows `/`; disallows `/api/`, `/checkout`, `/orders/`, `/admin`, `/platform` and `/campaigns/`; points at `<store origin>/sitemap.xml`. The marketing host gets its own rules and no sitemap line.
- **Backend:** `tfetch(siteUrl)`; dynamic.
- **Where controlled from:** nothing; the founder cannot edit it.
- **States:** one.
- **Proof:** none.
- **Status:** Working. Verified: code-read.
- **Gaps:** does not disallow `/search?*` (infinite filter URLs are indexable apart from their `noindex`), `/cart`, `/account`, `/wishlist` or `/reviews/*`, `/m/*`; no custom rules per store; a closed store's `robots.txt` still allows crawl (its pages are `noindex`); no AI-crawler rules.

---

## Markets, tracking and images

### A69. Tracking pixels loader (GA4 and Meta) and consent gating
- **Feature:** `components/analytics/Pixels.js`, mounted in the layout (`layout.js:437`) with the store's own ids.
- **Who:** anonymous with consent.
- **What it does:** loads `gtag.js` only after the shopper allowed Analytics, and the Meta pixel (`fbevents.js`) only after they allowed Marketing; a grant on the banner loads them at once; a withdrawal reloads the page so the tag does not come back. It never loads on `/reviews/*`, `/m/*`, `/orders/*` and `/checkout/confirmation/*` (pages whose URL carries a signed token, `lib/track/no-pixels.js`). A store with no ids loads nothing.
- **Backend:** none client-side beyond Google and Meta; ids come from `tenantOwnCfg("ga4_measurement_id")` and `("meta_pixel_id")`, tenant-only (never the env default's), so store A never loads store B's tag. CSP `script-src` allows `googletagmanager.com` and `connect.facebook.net` (`next.config.mjs`).
- **Where controlled from:** Settings → Tracking (GA4 id, Meta pixel id). Within 30 s.
- **States:** no consent, analytics only, marketing only, both; token page (never).
- **Proof:** `test-events`, `test-audit-hotfixes` (no pixels on token pages).
- **Status:** Working. Verified: suite.
- **Gaps:** only two vendors; no tag manager or custom head-script field; no per-event enable; the `PageView` is sent once (D20); the CSP will block any other tag a founder might need.

### A70. Theme kits, brand tokens and uploaded themes (what the shopper sees)
- **Feature:** `lib/brand.js` (`brandCssVars`), `lib/themes/kits.js`, `lib/themes/live-package.js`, `lib/themes/styles.js`; `data-kit`, `data-theme` and the hoisted brand `<style>` in the layout (`layout.js:385-390`).
- **Who:** anonymous.
- **What it does:** a flagship kit (Pulse, Glow, and the rest of `KITS`) sets fonts, radius, type scale and header and hero surfaces; the founder's brand (accent, background, foreground, radius, type scale, logo) overrides it through validated CSS variables (nothing merchant-typed reaches the style string raw); an uploaded theme package adds its own surfaces, templates and compiled, constrained styles. The buy box, the buy bar, the cart and checkout are `data-protected` and not restyled. If Storeasy turns uploaded themes off (`ff_theme-packages`) the store falls back to its base kit and flagship kits keep working; if the flags cannot be read the package stays.
- **Backend:** `packageFor(theme)` (one cached read, `cachedTenantRead("theme")`), `compileStyles`, `kitAttr`.
- **Where controlled from:** Themes (pick a kit, upload a package), Studio → Design (brand, logo, colours), Studio → templates. Publish.
- **States:** no brand (kit defaults), package missing (base kit, logged `theme_package_missing`), packages killed.
- **Proof:** `test-theme-render`, `test-theme-packages`, `test-theme-format`, `test-theme-switch`, `test-flagship-themes`, `drill:themes` (upload, render, switch, flagship), `drill:sf-styles`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no dark mode or `prefers-color-scheme` handling; one brand for the whole store (no per-collection theming); the viewport theme colour is fixed (A1); fonts are the three bundled families (no custom web font upload); no live colour-contrast check shown to the founder on the storefront itself.

### A71. Markets and the "Ship to" currency switch
- **Feature:** `components/MarketPicker.js` (footer), `GET /api/market`, `components/MarketContext.js`, `components/Price.js`, `lib/markets.js`, `lib/market-request.js`.
- **Who:** anonymous.
- **What it does:** when the store has more than one market, the footer shows "Ship to: India (₹) ▾"; choosing a country (a plain GET form, JS auto-submit) sets the httpOnly `_market` cookie and returns to the same page. With no cookie the country comes from the host's IP-country header (`x-vercel-ip-country`). In a market, every price on the page, in search and in the cart is converted at the founder's rate with the founder's rounding rule (exact, whole, x.99); delivery check and subscriptions are hidden; checkout charges in that currency (cart section).
- **Backend:** `resolveMarket` from this store's own `config.markets` only (store A's markets never apply on store B); `rateLimitAsync` 30 per minute; `safeReturnPath` allows only a path on the site. Edge.
- **Where controlled from:** Settings → Markets (countries, currency, rate, rounding, flat rate, free threshold, enabled). Rates are set by hand. Within 30 s.
- **States:** one market (picker hidden), several, stale rate (console warns after 30 days), unknown country (base).
- **Proof:** `test-markets` (76 asserts), `test-effective-read`.
- **Status:** Partial. Verified: suite.
- **Gaps:** components that bypass `useMoney` still show base currency: shop-the-look, Frequently paired together, wishlist, bundle page, delivery check, subscriptions (D4, D5, D6); no automatic exchange rates; no language switch, no translated content, no `hreflang`; the picker is footer-only (no header or first-visit prompt); no duties or tax display; no per-market catalog or pricing override (one rate for all products).

### A72. First-party event tracking (`POST /api/track`) and event names
- **Feature:** `lib/track/client.js`, `lib/track/names.js`, `components/analytics/TrackEvent.js`, `SearchResults.js`, `app/api/track/route.js`.
- **Who:** anonymous with analytics or marketing consent.
- **What it does:** pages declare events: `view_item` (product), `view_item_list` (collection), `search`, `select_item` (a search-result click with position), `view_campaign`, and the cart and checkout events (`add_to_cart`, `begin_checkout`, `add_payment_info`, `purchase`). Each event is sent three ways with one `event_id`: a beacon to `/api/track`, GA4 (`gtag`), and the Meta pixel (`fbq`). The server stores it first, then forwards to GA4 and Meta in `after()`, with a retry sweep. A `purchase` is accepted only if the order exists for this cart cookie.
- **Backend:** `storeEvent`, `enqueueForward`, `runEventSweep` (`lib/events`), `lib/tracking`; tables `events` and forward jobs. Mints `_fp_cid`, `_fbp`, `_fbc`, `_fp_gclid` only after consent. `rateLimitAsync` 60 per minute; same-origin only; 16 KB cap; names must be in `FUNNEL_EVENTS`. Node.
- **Where controlled from:** Settings → Tracking (GA4 measurement id, Meta pixel id, server keys). Immediate within 30 s.
- **States:** no consent (client no-op; server 202 `dropped: no_consent`), unknown event (400), unverified purchase (202 dropped).
- **Proof:** `test-events`, `test-shopper-reads`, `test-audit-hotfixes`.
- **Status:** Working. Verified: suite.
- **Gaps:** no `page_view`, `view_cart`, `add_to_wishlist`, `view_promotion`, `quiz_*` or `site_search` events; the Meta pixel's `PageView` fires only once on first load (`Pixels.js:32`), so client-side navigations are not counted as page views unless GA4's history listener covers them (D20); no TikTok, Pinterest, Google Ads or Klaviyo tags; no Google Tag Manager id field; no consent mode signals; the experiment cookie `_unit` is set before any consent (functional claim, A74).

### A73. Client error reporting (`POST /api/errors`)
- **Feature:** `components/analytics/ErrorReporter.js`, `app/api/errors/route.js`.
- **Who:** anonymous.
- **What it does:** window errors and unhandled rejections (and the route error boundary) beacon the name, message (500 chars), stack (2 KB), digest and the URL with tokens stripped; at most ten distinct per session.
- **Backend:** `captureError({source:"client"})` → fingerprint and throttled alert. `rateLimit` 10 per minute; 8 KB cap. Not consent-gated (operational telemetry, no PII accepted).
- **Where controlled from:** operator console (errors list).
- **States:** accepted 202, too large, invalid.
- **Proof:** `test-hardening`, `test-api-shapes`.
- **Status:** Working. Verified: suite.
- **Gaps:** no source maps in reports; the limiter is in memory per instance; the founder cannot see storefront errors in their own console.

### A74. Experiments exposure (`POST /api/exp`) and the `_unit` cookie
- **Feature:** `components/ExperimentPing.js`, `app/api/exp/route.js`, `lib/experiments`.
- **Who:** anonymous (not founders: console or preview browsers never count).
- **What it does:** the server assigns a hero variant from a hash of the unit cookie; the ping stores that cookie (`_unit`, one year) and reports "this unit saw the surface" once per session; the server re-derives the variant (the body carries no vote) and records the first exposure per unit.
- **Backend:** `recordExposure` (INSERT OR IGNORE); `rateLimit` 60 per minute.
- **Where controlled from:** Experiments (console). Immediate.
- **States:** no experiment (no cookie, no ping); founder (skipped).
- **Proof:** `test-growth`, `test-growth-ui`, `drill:growth`, `test-sections-render`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** hero only; the `_unit` cookie is written before consent on the basis it is functional; no experiments on product pages, prices or cards.

### A75. Loading skeletons
- **Feature:** `loading.js` for collections, collection, search and product; `components/Skeleton.js` (`ProductGridSkeleton`).
- **Who:** anonymous.
- **What it does:** a skeleton while the page's data is read (Next streams the page under `loading.js`).
- **Backend:** none.
- **States:** one. The home page, journal, content pages, quiz and wishlist have no `loading.js`.
- **Proof:** none.
- **Status:** Partial. Verified: code-read.
- **Gaps:** a `loading.js` boundary commits a 200 before the body can 404, which is why the product and collection pages 404 from `generateMetadata` (a documented workaround); no route-change progress bar; home is blank until the whole layout and data are ready.

### A76. Image handling (`StoreImage`) and the media route
- **Feature:** `components/StoreImage.js`, `components/FadeImage.js`, `lib/image-src.js`, `app/api/media/[id]/route.js`.
- **Who:** anonymous.
- **What it does:** every `next/image` goes through `StoreImage` (a test fails otherwise). A Shopify CDN photo is resized by Shopify's own edge with `?width=N` through `shopifyLoader`. A library photo (`/api/media/<id>`) and any other https URL go out unoptimised, as their own file. `/api/media/<id>` reads the file from this host's database only (another store's id answers 404), serves it with a one-year immutable cache, `nosniff` and, for SVG, a no-script CSP; or redirects to its storage URL.
- **Backend:** `getMediaFile`; R2 optional (`R2_PUBLIC_URL` extends `next.config.mjs` remote patterns). Node.
- **Where controlled from:** Media (library), Catalog (gallery), Studio (images). Immediate.
- **States:** no image (gradient or "No image").
- **Proof:** `test-images` (35 asserts), `test-media-library`, `test-media-upload`, `test-media-refs`.
- **Status:** Partial. Verified: suite.
- **Gaps:** library photos are never resized, converted to WebP or AVIF, or given srcset: a founder's 4 MB upload is sent at 4 MB to every phone; `ImageWithText`, the editorial product page and the wishlist use plain `<img>` with no width, height or srcset (layout shift); no blur placeholder or dominant colour; no focal-point cropping; no image `width`/`height` for library photos in the DOM; the CSP `img-src` allows any https host.

### A77. Messaging stop page
- **Feature:** `/m/stop` (`m/stop/page.js`).
- **Who:** anyone holding the signed link in a WhatsApp message.
- **What it does:** shows "WhatsApp messages" and a button that revokes the consent through `POST /api/messaging/stop`; the page reveals nothing about the person; token stripped from the address; no pixels; `noindex`.
- **Backend:** `verifyStopToken`; `messaging_consents`.
- **Where controlled from:** Apps → WhatsApp.
- **States:** valid, done, bad link.
- **Proof:** `test-whatsapp`.
- **Status:** Working. Verified: suite.
- **Gaps:** one channel only (no email unsubscribe page).

---

## UI with no working backend

| Where | What the shopper or founder sees | What is missing |
|---|---|---|
| Newsletter section (A31) | "Subscribe", then "You are on the list" | Nothing joins a list; the email becomes a contact message to support. |
| Promo bar countdown (A16) | An hh:mm:ss timer | No deadline; it restarts at the full hours on every page load. Dismissal is not remembered. |
| Mobile drawer on `standard` and `centered` headers (A3) | A phone shows no menu button | The drawer exists and works, but those two variants do not mount it. |
| Pagination "load more" and "editorial counter" (A39) | Two extra styles exist in the component | No setting picks them; the page always passes `numbered` (`collections/[handle]/page.js:307`). |
| Product card variants `compact` and `editorial` (A40) | Branches in `ProductCard.js` | No caller ever passes them. |
| `product_main` section (A36) | A protected block in the product layout document | The product page never hands in `ctx.productMain`; layout is a two-way template only. |
| "Frequently paired together" (A50) | Reads like "bought together" | Based on shared collections, not on orders. |
| Community gallery (A33) | A "community" photo wall | The founder types four images and captions; no social feed or shopper uploads. |
| Wishlist (A58) | Saved list | No move-to-cart, no alerts, no count in the header. |
| Hotspot pins (A30) | Pins at x%,y% | Typed as text; no click-to-place. |
| Collection and search "price" filters (A38, A43) | Price chips and inputs | Work, but the collection presets are fixed rupee bands. |
| Shipping & exchanges tab (A49) | Looks like store policy | Hard-coded sentence, not linked to the store's policy pages. |
| Service worker (A10) | "Your cart is safe and waiting" | Offline page only; no offline cart, browse or sync. |
| Favicon and app icon (A11) | The store's name in the install prompt | One shared lime bolt icon for every store. |

---

## Possible defects (to verify)

Each is a reading of the code, not a run. Highest risk first.

- **D1. A never-published (closed) store does not gate its catalog pages or APIs.** `quiz` and `bundles` pages check `closedStoreGate()` themselves because Next puts every segment into the RSC payload even when the layout draws "Opening soon" (`quiz/[slug]/page.js:12-26`). `/products/[handle]`, `/collections`, `/collections/[handle]`, `/search`, `GET /api/search` and `POST /api/wishlist` do not (grep `closedStoreGate`: only quiz, bundles, contact, leads, pincode, checkout, sitemap, manifest). On a closed store an anonymous `RSC: 1` request or a direct API call may return Shopify catalog data (titles, prices, images) that the founder has not opened. The spec's own PUB-06 negative test asks for exactly this ("an anonymous request with RSC: 1 … gets no real page content on a closed store", `docs/CMS_FULL_BUILD_SPEC.md:513-535`); the suites cover quiz and bundle only (`test-preview-frame.js:1309`). Drafts are not exposed (they need a preview cookie).
- **D2. Collection page loses merchandising when a brand or price filter is on** (`collections/[handle]/page.js:74-117`). The page swaps to `facetSearchDb`: the founder's pins and "Featured" order become title A-Z with in-stock first, `compare_at_min` becomes `null` (no strike-through or sale badge), `price_max` equals `price_min` (no "from"), and the page size drops from 48 to 24, so page numbers change meaning when a filter is added.
- **D3. Collection price presets are hard-coded rupee bands** ("Under 500", "500 to 1,500", "1,500+", `:20-24`), in base money and shown to a market shopper in their own currency.
- **D4. Shop-the-look price ignores the shopper's market** (`HotspotShowcaseClient.js:100` uses `formatMoney`, not `useMoney`).
- **D5. "Frequently paired together" totals ignore the market** (`FrequentlyBoughtTogether.js:95,120,136`). A US shopper sees ₹ here and $ in the buy box next to it.
- **D6. Wishlist prices are hard-coded `₹`** with `toLocaleString("en-IN")` whatever the store's currency (`WishlistPage.js:12`). The bundle page also fixes `cur = "INR"` (`bundles/[slug]/page.js:50`). Delivery-check free-shipping text and the subscribe box use base money (hidden for markets, so only a risk for a non-INR base store).
- **D7. Phone menu missing on two header variants.** `HeaderMobileDrawer` is mounted only in `floating_pill` and `utility_dock` (`Header.js:153,198`).
- **D8. The promo-bar countdown is not a real countdown.** State starts from `countdownHours × 3600` on every mount (`PromoBarClient.js:17`); a shopper who reloads sees it reset. This can read as false urgency (consumer-protection risk in some markets).
- **D9. Sitemap includes pages it should not and lacks pages it should.** It reads raw `collections` (so empty collections appear), lists `/search`, has no chunking above 50,000 URLs, no image entries, and omits bundles (`app/sitemap.js:37-78`).
- **D10. "Hidden collections" hide only on `/collections`.** A hidden collection stays reachable by URL, in the automatic header menu and footer (`getAllCollections` ignores `hide`, `layout.js:90-96`), and in the sitemap.
- **D11. Quiz can hang.** `choose()` has no `try/catch` around the answer fetch; a network error leaves the screen on "Matching…" with no way out (`QuizRunner.js:30-44`). Server side, `recommendProducts` loads every in-stock product into memory for each submission (`lib/quiz.js:94`).
- **D12. Renamed handles 404.** A product or collection whose Shopify handle changes on sync answers 404 at its old URL; only journal posts have a redirect (`resolvedSlugRedirect`). No redirect table for products or collections. This loses search traffic and breaks shared links.
- **D13. Offline page and manifest go stale.** The service worker caches them only at install (`sw.js:9-16`) and install re-runs only when `sw.js` changes, so a rebrand shows the old name and colour offline. The runtime cache is unbounded and stores opaque CDN responses (`sw.js:48-70`).
- **D14. Product breadcrumb disagrees with its structured data.** Visible: "Home / <product type> / title" with the type unlinked (`page.js:176-182`). JSON-LD: "Home / Collections / title" (`:101-109`). Neither links to the collection the shopper came from.
- **D15. Editorial product layout is thin.** It shows the lead photo plus at most four more (`PdpLayouts.js:121-126`), so photos 6 and up are unreachable, and it uses plain `<img>` with full-size URLs, no srcset, no dimensions.
- **D16. The Shipping & exchanges tab promises returns for every store** (`PdpTabs.js:67-72`), including a store whose policy says otherwise.
- **D17. The edge search path uses the Typesense admin key** (`typesense-search.js:39,89`, env `TYPESENSE_ADMIN_API_KEY`). It never leaves the server, but a key with write and delete power is loaded by a public, unauthenticated route; a scoped search-only key would limit the blast radius.
- **D18. Internal tags are searchable.** Facets deliberately never show Shopify tags ("logic tags can be internal", `facets.js:15-17`), yet `/api/search` and the page match `p.tags` (SQL) and query `tags` (Typesense), so a shopper can find products by an internal tag word and the result reveals what it matches.
- **D19. Newsletter signup is a contact message.** Shares the 5-per-hour-per-IP contact limit (so a few signups from one network block the contact form), uses a fixed id `sf-newsletter-email` (duplicate ids if placed twice), and says "You are on the list" with no list.
- **D20. Meta `PageView` fires once.** `fbq("track","PageView")` runs at load only (`Pixels.js:32`); in-app navigations send `ViewContent` and friends but no page view; GA4 may cover history changes through its own listener. To verify with a real pixel.
- **D21. Per-instance rate limits.** `/api/search`, `/api/wishlist`, `/api/contact`, `/api/reviews`, `/api/errors`, `/api/exp` use the in-memory `rateLimit`; on Vercel each instance has its own counters. `/api/market`, `/api/pincode`, `/api/quiz`, `/api/track` use `rateLimitAsync` (Upstash when configured; not set in production per the platform atlas).
- **D22. Consent boxes start ticked.** Analytics and Marketing default to on in the settings panel (`ConsentBanner.js:16-17`); "Allow all" is the primary button. Weak for DPDP and invalid under GDPR if the store sells in the EU.
- **D23. Default hero secondary button is a dead anchor** when the store has no "Newest products" section: it links to `#new`, which only exists if that section renders (`HeroSection.js`, `HomeSections.js`).
- **D24. One favicon and app icon for all stores** (`app/icon.svg`, `public/icons/*`). Every store's tab and home-screen icon is the Storeasy lime bolt.
- **D25. A11y details.** No skip link; `role="combobox"` without listbox wiring (`SearchBox.js`); the mobile drawer, UGC modal and consent banner announce a dialog without managing focus; hero slider autoplay has no pause or reduced-motion handling; tab lists have no arrow keys (product tabs, tabbed products, press quotes, hero dots); `aria-pressed` on links in the collection filters; grids go `h1` to `h3`.

---

## Performance and caching summary

**Every storefront page is dynamic and uncached.** Next marks them dynamic (`force-dynamic`), so HTML is `no-store`-style per request and nothing is served from a CDN. Each page view pays a function start in one region (`vercel.json`: `bom1`) plus Turso reads. The wins in the code are about doing fewer reads, not about caching.

| Surface | Runtime | Cached? | Why dynamic | Reads per view (code-read, not measured) |
|---|---|---|---|---|
| Layout (every page) | Edge | Host row 30 s per instance; nothing else | Cart cookie, market cookie, preview cookie, per-tenant brand | Release pointer, chrome documents (announcement, header, footer, brand, theme, logo, page list, surface templates) in one `Promise.all`; collections only when a menu is "auto"; cart only with a cookie or market |
| `/` | Edge | No | Hero experiments by cookie, live sections | Home doc, stats (1 statement), collections index, per-section bindings (batched, pins in one statement) |
| `/collections`, `/collections/[handle]` | Edge | No | Filters, pins, offers by date | Collection looked up twice (metadata and page), products plus count, type facets, pins, template, offer titles |
| `/search`, `/api/search` | Edge | No | Query-driven | One UNION ALL statement (SQL) or one `multi_search` (Typesense, up to 7 queries) |
| `/products/[handle]` | Edge | No | Market, preview draft, live stock | Product read twice (metadata and page: 3 statements each), pairs, extras, override, template, review stats (tagged cache 60 s), plugin slots (one read per slot) |
| Content, journal, campaigns | Edge | No | Release-governed, windows by clock | Page list and the page's document version |
| `/sitemap.xml`, `/robots.txt` | Node/Edge | No | Per host | Full scan of `products` and `collections` per request |
| `/offline`, `/manifest.webmanifest` | Node | Manifest 300 s | Per-store brand | Brand read |
| `/api/media/<id>` | Node | One-year immutable | Content-addressed | One row |

What helps: self-hosted fonts (only the latin subset preloaded, three families: Geist, Geist Mono, Fraunces), Shopify images resized by Shopify's CDN with `?width=N` instead of a hop through `/_next/image`, one-statement facet search, batched section data, `inert` buy bar, `loading.js` skeletons on the four heavy routes, and one failing section not failing the page.

What hurts: no ISR or CDN caching, so TTFB tracks Turso latency on every view; the double read on the product and collection pages (no React `cache()` around the product and collection lookups); library photos and any non-Shopify image go out at their original size with no srcset or modern format; `<img>` without dimensions in three components; `SubscribeChoice` and `DeliveryCheck` fetch after hydration and shift the buy column; `Pixels` and Meta/Google scripts load third-party code after consent; SQL search uses `LIKE '%term%'` scans; quiz scoring and the sitemap read whole tables.

Budgets: `scripts/perf-budget.js` and `docs/perf/budgets.json` exist, but the file ships with no budgets (budgets are only accepted from hosted measurements, PERF-04). No performance budget is enforced in any suite.

---

## Gaps ranked

Biggest first, for a modern D2C storefront.

1. **Social proof stops at the product page.** No ratings on cards, collections or search; no review photos, helpful votes, Q&A or sort; no UGC feed; no recent-orders or "N bought today" signal.
2. **Conversion basics missing on the product page.** No back-in-stock alert, no low-stock line, no size guide, no recently viewed, no variant in the URL, no variant-aware gallery, no zoom, video or 3D, no swatches, no share.
3. **SEO is thin outside the product page.** Open Graph and Twitter cards only on products; no Organization, WebSite, FAQPage, Article or ItemList JSON-LD; Product JSON-LD lacks SKU, GTIN, shipping and return policy; sitemap includes empty and hidden collections; no redirects on handle changes.
4. **Speed depends on per-request database reads.** Nothing is cached at the edge; library images are not resized; no enforced budget.
5. **Accessibility and language.** No skip link, several dialogs without focus management, carousels without pause, fixed `lang="en"`, no translated content or `hreflang`, no multi-currency beyond manual rates.
6. **Search is basic.** No synonyms, did-you-mean, collection or content results, popular searches, or per-store analytics; SQL fallback is substring matching.
7. **Collection browsing is older than search.** No option facets (size, colour), no multi-select, no price slider, no infinite scroll; filters lose pins and sale prices.
8. **No personalisation.** No returning-visitor content, no "recommended for you", no saved filters, no recently viewed rail.
9. **Merchant-facing content tools are fixed.** Footer cannot hold social or payment icons, newsletter is not a list, journal has no images or categories, product Shipping tab text cannot be edited, no store locator or pickup.
10. **PWA is minimal.** One shared icon, offline page only, no push, no install prompt.


---

## B. Cart, checkout and payment

Traced from code on 2026-12-16 (read only, nothing run). The least-trusted caller is the anonymous shopper holding a `cart_session` cookie. Every amount below is recomputed on the server from the cart row, the live catalog, the store's active offers and the store's saved rates; the browser's numbers are only ever used to *compare* (the confirm-the-total 409), never to price.

Paths are relative to the repo root. `route` = `app/api/checkout/route.js` unless a file is named.

### Pages and routes in this area

| Kind | Path | Runtime | Notes |
|---|---|---|---|
| page | `app/(storefront)/checkout/page.js` | edge (via `tfetch`) | Checkout shell; capability gate; empty-cart state |
| page | `app/(storefront)/checkout/confirmation/[orderId]/page.js` | default | Token-gated confirmation |
| page | `app/(storefront)/orders/[orderId]/page.js` | nodejs | Token-gated guest order status |
| page (adjacent, account area) | `app/(storefront)/account/orders/[orderId]/page.js` | — | Signed-in order view; covered by the account section, not here |
| route | `app/(storefront)/cart/r/[token]/route.js` | nodejs | WhatsApp cart-reminder link → restores cart cookie → `/checkout` |
| route | `app/api/cart/route.js` | edge | GET cart / subscribe offer; POST add, add_many, add_handle, setQty, remove, setCoupon, clear |
| route | `app/api/checkout/route.js` | nodejs | POST actions quote, cod_otp_send, cod_otp_verify, cod, razorpay_create, razorpay_verify |
| route | `app/api/razorpay/webhook/route.js` | nodejs | `payment.captured` only |
| route | `app/api/pincode/route.js` | nodejs | PIN lookup + this store's delivery facts |
| route | `app/api/market/route.js` | edge | "Ship to" picker; sets `_market` cookie |
| route | `app/api/upsell/route.js` | nodejs | Cart drawer upsell slot |

There is no `app/(storefront)/cart/page.js`: the cart is only the drawer (`components/cart/CartDrawer.js`). There is no `app/api/orders` shopper route (orders are read server-side by the two token pages).

### Order of checks in `POST /api/checkout`

Wrapped by `tenantHandler(..., { fresh: "prefer" })` (`route:327,662`): the store comes from the host; unknown host → 404 `TENANT_UNKNOWN`, suspended → 503 `TENANT_SUSPENDED` (gate in `lib/tenant-request.js`); the store's config row is re-read fresh (fallback to the 30 s cached row on a control-plane blip).

1. `sameOrigin(request)` → 403 "Cross-origin request refused" (`route:328`; `lib/origin-check.js:41-63`). Requests with no Origin and no cross-site Fetch-Metadata pass.
2. `checkoutCapability()` → 503 `CHECKOUT_DISABLED` with the capability's reason (`route:331-337`; `lib/commerce/adapter.js:31-69`). Order inside: billing degraded → maintenance → mode ≠ `direct`.
3. Operator kill switch `ff_checkout` (uncached, fail-open) → 503 `CHECKOUT_DISABLED` "Checkout is briefly paused — nothing was charged…" (`route:341-350`).
4. Body parse (bad JSON → `{}`); `idempotencyKey` starting `sub:` → 400 "idempotencyKey is invalid" (`route:352-355`).
5. Rate limits (`route:360-369`): `cod_otp_send` 10 per IP per 15 min → 429 `COD_OTP_IP_CAP`; `quote` 60/min; every other action 10/min → 429 "Too many requests".
6. Closed (never-published) store `closedStoreGate()` → 403 `STORE_CLOSED`; a founder preview session may run only `cod`, `quote`, `cod_otp_*` (`route:376-382`).
7. Market from the address country (`checkoutMarket`, `route:73-85`).
   - `quote`: unsupported country → 400 `COUNTRY_UNAVAILABLE`; else answers (no writes) (`route:389-399`).
   - placing actions (`cod`, `razorpay_create`, `cod_otp_*`): unsupported country → 400; bad postal code → 400 `POSTAL_INVALID`; cookie market ≠ address market (and a cart cookie exists) → 409 `PRICE_CHANGED` + `marketChanged`, cookie moved (`route:400-404`).
8. `cod_otp_send` / `cod_otp_verify` (`route:409-441`): no link secret → 503; no key → 400; no cart cookie → 400; stale renewal → 409; empty cart → 400; missing fields → 400; bad phone → 400 `PHONE_INVALID`; subscription gate; COD not available → 409 `COD_UNAVAILABLE`; verify → `verifyCodOtp`; send: OTP not required → `{required:false}`; confirm-the-total → 409 `PRICE_CHANGED`; `sendCodOtp` (message sent after the response).
9. `cod` (`route:443-537`): no link secret → 503; no key → 400; read cart; price shipping (COD, PIN) + delivery estimate; payment terms; renewal stale-attempt lookup; **idempotency dedup before validation** (`dedupByKey`, 409 on foreign cart / other total / other currency; 409 if the key's order is online); a dup re-schedules effects, clears the cart and answers it; then no cart cookie → 400; fields → 400; phone → 400; stale renewal → 409; empty → 400; subscription gate (401/409); `COD_UNAVAILABLE` → 409; confirm-the-total → 409; OTP required → `requireVerified` (409 `COD_OTP_REQUIRED`/stale); supersede renewal attempt (409); `createOrder`; consume the challenge; schedule effects; clear cart; restore held cart.
10. `razorpay_create` (`route:539-629`): no link secret → 503; Razorpay not configured → 400; no key → 400; market not chargeable → 400; read cart; price shipping (prepaid) + estimate; terms (prepaid discount); renewal stale-attempt lookup; dedup (409s as above; a dup answers its existing Razorpay order, or `alreadyPaid` with the confirmation path); no cart cookie → 400; fields; phone; stale renewal; empty; subscription gate; confirm-the-total (with the prepaid discount) → 409; supersede renewal attempt; **Razorpay `POST /v1/orders`**; `createOrder` (lost race → answers the winner's Razorpay order; this request's Razorpay order is orphaned).
11. `razorpay_verify` (`route:631-642`): `verifyBrowserPayment` (signature → order tie → `markOrderPaid`); effects after the response; held-cart restore.
12. Anything else → 400 "Unknown action" (`route:644`).
13. Catch (`route:645-661`): transient DB error → 503 "We hit a temporary problem placing your order… You won't be charged or get a duplicate order."; `IDEMPOTENCY_CONFLICT` → 409; anything else → 400 with `shopperErrorMessage` fallback "Could not continue — your cart is untouched, please retry." plus `code` if the error has one (e.g. `MARKET_UNAVAILABLE` when migration 0039 is missing, `lib/orders.js:203`).

### Every error the cart and checkout APIs return

| Route / action | HTTP | `code` | Message (exact) | Source |
|---|---|---|---|---|
| any store route | 404 / 503 | `TENANT_UNKNOWN` / `TENANT_SUSPENDED` | gate JSON | `lib/tenant-request.js` |
| checkout, cart POST | 403 | — | "Cross-origin request refused" | `route:328`, `app/api/cart/route.js:72` |
| checkout | 503 | `CHECKOUT_DISABLED` | "Checkout is paused while this store's subscription is renewed — browsing stays open, nothing was charged." | `lib/commerce/adapter.js:43` |
| checkout | 503 | `CHECKOUT_DISABLED` | "The store is briefly down for maintenance — nothing was charged. Please try again shortly." | `adapter.js:50` |
| checkout | 503 | `CHECKOUT_DISABLED` | "Checkout is disabled for this store" / "Shopify-hosted checkout is not implemented yet — mode reserved, checkout disabled" | `adapter.js:58-61` |
| checkout | 503 | `CHECKOUT_DISABLED` | "Checkout is briefly paused — nothing was charged. Please try again shortly." (`ff_checkout`) | `route:346` |
| checkout | 503 | `CHECKOUT_DISABLED` | "Checkout is temporarily unavailable for this store. Nothing was charged." (no order-link secret) | `route:121` |
| checkout | 400 | — | "idempotencyKey is invalid" (`sub:` prefix) | `route:355` |
| checkout | 429 | `COD_OTP_IP_CAP` | "Too many codes were asked for from this network. Try again in 15 minutes." | `route:364`, `payment-terms.js:145` |
| checkout, cart, pincode, market | 429 | — | "Too many requests" (+ `retry_after_seconds`, `Retry-After`) | `lib/rate-limit.js:33-45` |
| checkout | 403 | `STORE_CLOSED` | "This store isn't open yet." | `lib/content/resolve.js:273` |
| checkout | 403 | `STORE_CLOSED` | "Card and UPI payments open when your store does. Use cash on delivery for a test order." | `resolve.js:274` |
| checkout | 400 | `COUNTRY_UNAVAILABLE` | "We don't ship to {country} yet." | `route:87` |
| checkout | 400 | `POSTAL_INVALID` | "Please enter a 6-digit PIN code." (IN) / "Please enter a valid postal code." | `route:90` |
| checkout | 409 | `PRICE_CHANGED` (+`marketChanged`) | "Your country changed — your new total is {amount}. Review and place order." | `route:185` |
| checkout | 409 | `PRICE_CHANGED` | "Shipping changed — your new total is {amount}. Review and place order." / "Your total changed — your new total is {amount}. Review and place order." | `lib/checkout-price.js:32-34` |
| checkout | 400 | — | "idempotencyKey is required" | `route:412,447,545` |
| checkout | 400 | — | "No cart session" | `route:413,480,575` |
| checkout | 400 | — | "Cart is empty" | `route:416,485,580` |
| checkout | 400 | — | "Please fill all required fields" | `route:417,482,577` |
| checkout | 400 | `PHONE_INVALID` | "Please enter a valid phone number." | `route:49`, `lib/checkout/phone.js:38` |
| checkout | 401 | `SIGN_IN_TO_SUBSCRIBE` | "Sign in to subscribe" (+ `signIn` path) | `route:216` |
| checkout | 409 | `SUBSCRIPTION_BASE_MARKET` | "Subscriptions are only available for delivery in {country}. Remove the subscription from your cart, or change the country." | `route:217-225` |
| checkout | 409 | `RENEWAL_CHANGED` | "This delivery changed: it was skipped, paid for, paused or swapped. Nothing was charged. Open your account to see your next delivery." or the renewal problem text | `route:227-228` |
| checkout | 409 | `RENEWAL_PAYMENT_PENDING` | "Your online payment for this delivery is still going through. Check back in a few minutes." | `lib/subscriptions/renewal.js:71` |
| checkout | 409 | `COD_UNAVAILABLE` (+`quote`) | "Cash on delivery isn't available for this PIN code" / "…for orders over {amount}" / "…right now" / "Cash on delivery isn't available outside the store's own country" | `lib/checkout/payment-terms.js:36-44` |
| checkout (OTP) | 429 | `COD_OTP_COOLDOWN` (+`retryIn`) | "Please wait 30 seconds before asking for another code." | `lib/checkout/cod-otp.js:157` |
| checkout (OTP) | 429 | `COD_OTP_CART_CAP` | "You've asked for 3 codes for this order. Try again in 30 minutes, or pay online." | `cod-otp.js:161` |
| checkout (OTP) | 503 | `COD_OTP_UNAVAILABLE` | "We couldn't send a code right now. Try again in a minute, or pay online." | `cod-otp.js:53,119` |
| checkout (OTP) | 409 | `COD_OTP_PHONE` | "Please enter a valid phone number." | `cod-otp.js:81` |
| checkout (OTP) | 409 | `COD_OTP_STALE` | "Your order changed after we sent the code. Ask for a new code." | `cod-otp.js:246` |
| checkout (OTP) | 409 | `COD_OTP_LOCKED` | "Too many wrong tries. Ask for a new code." | `cod-otp.js:251,259,278` |
| checkout (OTP) | 409 | `COD_OTP_EXPIRED` | "That code has expired. Ask for a new code." | `cod-otp.js:255` |
| checkout (OTP) | 409 | `COD_OTP_WRONG` | "That code isn't right. Check it and try again." | `cod-otp.js:278` |
| checkout (cod) | 409 | `COD_OTP_REQUIRED` | "Confirm your phone number with a code to place this order." | `cod-otp.js:288` |
| checkout | 409 | `IDEMPOTENCY_CONFLICT` | "This checkout attempt no longer matches your cart. Please retry." | `route:125-126` |
| checkout (rz create) | 400 | — | "Online payment isn't available for this store right now." | `route:543` |
| checkout (rz create) | 400 | — | "Online payment isn't available for this country right now." | `route:548` |
| checkout (rz verify) | 400 | — | "Payment signature verification failed" | `lib/payment-settle.js:71` |
| checkout (rz verify) | 400 | — | "Order mismatch" | `payment-settle.js:78` |
| checkout (rz verify) | 400 | — | raw `e.message` of an invalid transition / "already paid with a different payment (pay_…)" | `payment-settle.js:106` |
| checkout (rz verify) | 202 | — | `{ ok:false, pending:true, orderId, confirmationPath? }` | `payment-settle.js:120-128` |
| checkout | 400 | — | "Unknown action" | `route:644` |
| checkout | 503 | — | "We hit a temporary problem placing your order. Please try again. You won't be charged or get a duplicate order." | `route:650` |
| checkout | 400 | e.g. `MARKET_UNAVAILABLE` | "Could not continue — your cart is untouched, please retry." (or a `ShopperError`'s text) | `route:658` |
| cart POST | 400 | — | cart body + `error: "unknown action"` | `app/api/cart/route.js:117` |
| cart POST | 400 | — | the unchanged cart, **no error text** (any thrown error: unknown variant, bad batch, etc.) | `cart/route.js:119-122` |
| pincode | 400 | `BAD_PIN` | `answer.error` (the PIN format sentence, `lib/pincode/client.js`) | `app/api/pincode/route.js:37` |
| razorpay webhook | 503 | — | "Webhook secret not configured" | `webhook/route.js:34` |
| razorpay webhook | 400 | — | "Invalid webhook signature" / "Invalid JSON" / "Malformed payment payload" | `webhook/route.js:40,46,58` |
| razorpay webhook | 200 | — | `{ignored}` / `{flagged:"amount_mismatch"}` / `{flagged:<msg>}` / `{queued:true}` / `{ok, orderId, already?}` | `webhook/route.js:53,79,95,138,149,125` |
| razorpay webhook | 500 | — | "Temporary failure, please redeliver" | `webhook/route.js:152` |

The browser maps these through `friendlyCheckoutError` (`lib/shopper-errors.js:31-49`): `CHECKOUT_DISABLED` → "Checkout is temporarily unavailable for this store — your cart is saved, nothing was charged. Please try again later."; exact `PRICE_CHANGED`, `COD_*` and subscription sentences pass through; "Cart is empty"/"No cart session" → "Your cart session expired — your items may still be in the cart. Go back to the cart and try again."; an allowlist of five plain sentences pass; everything else (including `COUNTRY_UNAVAILABLE`, `POSTAL_INVALID`, `STORE_CLOSED`, "Online payment isn't available for this country right now.", the 503 transient text) becomes "Could not continue — your cart is untouched, please retry."

---

### B1 Cart session cookie
- **Feature:** the server cart identity, cookie `cart_session` (`lib/cart.js:16`), minted by `POST /api/cart` on first write (`app/api/cart/route.js:75-86`).
- **Who:** anonymous or signed-in shopper; the cart is not tied to the customer account.
- **What it does:** first cart write creates a random UUID cart row (`createCart`, `lib/cart.js:38-46`) and sets the cookie (httpOnly, sameSite lax, secure in production, 30 days, `cart/route.js:53-59`). Every page reads the cart from the cookie server-side (storefront layout initial cart; checkout page `app/(storefront)/checkout/page.js:35,47`). A guessed or foreign id reads as an empty cart (`getCart` returns `emptyCart()` when no row, `lib/cart.js:119`).
- **Backend:** tables `carts` (id, coupon_code, timestamps; plus `subscription_id`, `subscription_cycle`, `notice` after 0044) and `cart_items` (`lib/schema.sql:78-94`). One database per store, so a cookie value is meaningless on another store.
- **Where it is controlled from:** nothing; fixed 30-day lifetime.
- **States and failure handling:** no cookie → empty cart. A cookie whose `carts` row is gone (a reset database) reads as empty forever: `createCart` runs only when there is no cookie, so later adds write `cart_items` that `getCart` never shows (code-read; carts are never deleted by the app, so this needs a data reset). Carts are never expired or swept.
- **Proof:** `test:mobile-buy` "a cart id nobody holds reads as an empty cart"; `test:commerce`; drills `drill:checkout`, `drill:mobile-cart` add through the real route.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no merge of a guest cart into the account cart on sign-in, no cross-device cart, no cart expiry or cleanup job (tables grow forever), a cookie whose cart row was deleted silently writes orphan `cart_items` (code-read).

### B2 Add to cart (single variant)
- **Feature:** `POST /api/cart {action:"add", variantId, quantity, subscriptionInterval?}` from the product page, buy bar and upsell slot (`components/cart/CartContext.js:50-65`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** opens the drawer, adds the variant (upsert: same variant adds to the quantity), records `price_at_add` for the price-change notice, stores a subscription interval only if the store offers it, the product is eligible and the shopper is in the base market (`lib/cart.js:392-437`). Fires `add_to_cart` analytics.
- **Backend:** `addItem` → `variants` read, `cart_items` upsert, `carts.updated_at`; response is `shopperCart(getCart())` (SKU and Shopify title stripped, `lib/cart.js:378-386`). Edge runtime; rate limit `cart` 60/min per IP (`cart/route.js:73`).
- **Where it is controlled from:** catalog (Shopify sync); subscription plugin settings for intervals.
- **States and failure handling:** unknown variant → 400 with the unchanged cart and no error text; the drawer shows nothing went wrong (the client merges the body, `CartContext.js:39-40`). **Availability is not checked**: a sold-out variant is added (only `add_many` with `requireAvailable` checks). Quantity is `Math.max(1, Number(q) || 1)` — not floored, not capped (`lib/cart.js:408`). Network error keeps the old state silently.
- **Proof:** `test:commerce`, `test:mobile-buy` ("one tap, one add" in `drill:mobile-cart` stage-bar), `test:subscriptions`.
- **Status:** Partial (no stock check, no quantity bounds, silent failures). Verified: suite, drill.
- **Gaps:** stock-aware add ("only 3 left"), max quantity per line/order, error message on a failed add, back-in-stock capture.

### B3 Add many (bundle add)
- **Feature:** `POST /api/cart {action:"add_many", items:[{variantId, quantity}], requireAvailable}` (`CartContext.js:66-88`), used by bundle and quiz blocks.
- **Who:** anonymous or signed-in shopper.
- **What it does:** validates every line first (max 25 lines, integer quantity 1–99, variant exists, available when `requireAvailable`), then one atomic batch upsert (`lib/cart.js:450-496`). Bundle pricing itself comes from the BUNDLE offer (B10).
- **Backend:** `addItems`; `libsql.batch(..., "write")`.
- **Where it is controlled from:** bundle editor in the admin (offers of type BUNDLE).
- **States and failure handling:** any invalid line → nothing added, 400 with unchanged cart (no text). `requireAvailable` is client-chosen.
- **Proof:** `test:commerce`, `test:bundle-form`, `test:commerce-blocks`.
- **Status:** Working. Verified: suite.
- **Gaps:** repeated calls still accumulate past 99 per line (no cap on the merged quantity); subscription interval cannot be set through this path.

### B4 Quick add by handle
- **Feature:** `POST /api/cart {action:"add_handle", handle, quantity}` from collection cards (`CartContext.js:96-103`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** adds the product's only variant; a multi-variant product answers `needsVariantSelection: true` and the card sends the shopper to choose (`lib/cart.js:439-444`; `cart/route.js:99-103`).
- **Backend:** `defaultVariantForHandle` (`lib/catalog/effective.js`), then `addItem`.
- **Where it is controlled from:** catalog.
- **States and failure handling:** drawer opens only on a real add; same availability gap as B2.
- **Proof:** `test:commerce-blocks` (quick add), `drill:mobile-cart` stage-drawer.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no variant picker in place (sends to product page), no stock check.

### B5 Change quantity / remove line
- **Feature:** drawer − / + buttons and ✕ (`components/cart/CartDrawer.js:263-295`), `POST /api/cart {action:"setQty"|"remove"}`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** sets the line quantity; ≤0 removes (`lib/cart.js:498-517`). The tier nudge's "Add N more" goes through the same `setQty` (`CartDrawer.js:252-262`).
- **Backend:** `cart_items` update/delete, `carts.updated_at` (which also guards the late-webhook cart wipe, `lib/payment-settle.js:31-37`).
- **Where it is controlled from:** nothing.
- **States and failure handling:** buttons disabled while a request is pending; duplicate setQty is idempotent. **`quantity` is `Number(q) || 0` with no integer check or upper bound** (`lib/cart.js:499`): the API accepts 1.5 or 1,000,000 (the UI never sends those). SQLite INTEGER affinity keeps 1.5 as REAL (`lib/schema.sql:89`).
- **Proof:** `test:commerce` "duplicate setQty is idempotent"; `drill:mobile-cart`.
- **Status:** Partial (unbounded, non-integer quantities accepted). Verified: suite, drill.
- **Gaps:** integer + max validation, stock cap, undo after remove, "save for later".

### B6 Cart drawer
- **Feature:** `components/cart/CartDrawer.js` (modal dialog), opened by `CartButton` (`components/cart/CartButton.js`) and every add.
- **Who:** anonymous or signed-in shopper.
- **What it does:** lines with image, variant, subscription note, quantity, line total, remove; free gift lines with struck-through value; offer progress block on top (B12); catalog change notices ("just went out of stock — remove it or check back later", "price changed since you added it: ₹X → ₹Y (totals use the new price)", `CartDrawer.js:328-338`); upsell slot (B14); coupon box (B11); subtotal, applied offers, prepaid shipping estimate, total, "You save"; "Checkout →" link; "Any cash on delivery fee is added at checkout". Focus trap, Escape closes, body scroll lock (`CartDrawer.js:107-141`). Held-cart line and one-time notice for renewal carts (`CartDrawer.js:219-229`).
- **Backend:** reads the cart already in context (`CartContext.js`); every action is B2–B5/B11.
- **Where it is controlled from:** offers, shipping settings (Settings → Shipping), upsell placement.
- **States and failure handling:** skeleton while the first add is in flight; empty state; buttons disabled while pending. An out-of-stock line is only warned about — checkout is not blocked. Stale comment in the coupon box names BeastLife codes (`CartDrawer.js:344`, comment only).
- **Proof:** `drill:mobile-cart` stage-drawer, `test:mobile-buy`, `test:offer-progress`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no PIN-based shipping estimate in the drawer, no "remove all unavailable", no cart notes, no gift wrap or gift message, no express-pay buttons (UPI intent / one-tap) in the drawer.

### B7 Cart pricing read (`getCart`)
- **Feature:** the single cart pricer, `getCart(cartId, {market})` (`lib/cart.js:111-126`, `priceRows` `179-319`), behind every cart answer, the checkout page, the quote and every placing action.
- **Who:** server only; the shopper sees `shopperCart()`.
- **What it does:** joins lines to the effective live catalog (current price, title, image, availability), converts prices for a market (`convertPrice`, `lib/markets.js:68-75`), runs the offer engine with the store's active offers and the stored coupon (B8–B11), resolves gifts (`giftLines`, `lib/cart.js:354-362`), computes the prepaid shipping estimate with the store's or market's rates, builds `changes` (unavailable / price changed), `progress` nudges, and for a market a `base` run in store currency for Shopify (`baseRun`, `lib/cart.js:327-343`).
- **Backend:** `carts`, `cart_items`, `variants`, `products`, `product_content_live`, `collection_products`, `collections`, `offers`, `subscriptions` (renewal carts; a stale renewal deletes its line and clears the marker in one batch, `lib/cart.js:82-109`).
- **Where it is controlled from:** Offers console, Settings → Shipping, Settings → Markets, catalog sync.
- **States and failure handling:** unavailable lines are **still priced into subtotal and total** and count toward coupon minimums and gift thresholds (nothing filters on `available`). Base-market amounts are not snapped to paise inside the cart (`snap` is identity when no market, `lib/offers/engine.js:133`); `createOrder` and `priceMismatch` round at minor units, so the charged amount is consistent.
- **Proof:** `test:commerce`, `test:offers`, `test:markets` (1,000 random carts), `test:cod-checkout`.
- **Status:** Working. Verified: suite.
- **Gaps:** no tax lines, no inventory reservation, unavailable lines not excluded from totals.

### B8 Offer engine: line offers (BXGY, tiered quantity, bundle, subscription)
- **Feature:** `evaluateOffers` phase 1 (`lib/offers/engine.js:163-191`, per-type math `17-109`).
- **Who:** server only.
- **What it does:** in priority order, each line can be claimed by one line offer. BXGY frees the cheapest qualifying units in groups of buy+free (`72-90`). TIERED_QTY applies the highest tier's percent to every matching line (`92-106`). BUNDLE prices each complete set at the bundle price, saving allocated across components (`42-70`). SUBSCRIPTION (built server-side from subscription settings, never stored) takes a per-line percent and claims the line first (`23-35`). Targets: handle, productId, variantId, tag, productType, collection (`lib/offers/match.js:5-25`).
- **Backend:** `offers` table via `getActiveOffers` (enabled and inside the schedule window, read on every cart read, no cache, `lib/offers/store.js:81-92`); `lib/subscriptions/pricing.js`.
- **Where it is controlled from:** admin Offers console and bundle editor (`lib/offers/validate.js`: tiers ≤90%, BXGY integers, bundle ≥2 components).
- **States and failure handling:** an offer that ends or is disabled mid-checkout changes the server total → the placing action answers 409 `PRICE_CHANGED` with the new total; nothing is charged. An exclusive coupon switches all line offers off.
- **Proof:** `test:offers`, `test:offer-schedule`, `test:offers-admin`, `test:offers-console`, `test:bundle-form`, `test:subscriptions`; `drill:offers` (schedule stage).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no "buy X get Y (different product)", no spend-based tiered discount, no automatic order-level discount, no per-customer or usage limits, no margin floor (a 90% tier plus a 90% coupon stacks to ~1% of price).

### B9 Offer engine: free gift
- **Feature:** FREE_GIFT offers, phase 3 (`lib/offers/engine.js:209-225`).
- **Who:** server only.
- **What it does:** when the pre-discount subtotal is strictly over the threshold, the gift is added as a derived ₹0 line (never stored in `cart_items`); title follows the founder's published title (`lib/cart.js:354-362`). On the order it becomes an `order_items` row with `is_gift = 1` and in Shopify a 100%-off line (`lib/shopify-push.js:100-110`).
- **Backend:** `offers`; gift variant read via `giftRows`.
- **Where it is controlled from:** Offers console (threshold > 0, full variant GID).
- **States and failure handling:** removing the qualifying item removes the gift on the next read. The gift is given **even when its variant is out of stock or missing from the catalog** (missing → stored title, no SKU). Exclusive coupon suppresses gifts.
- **Proof:** `test:commerce` "removing the gift-qualifying item removes the gift", `test:offers`, `test:offer-progress`.
- **Status:** Working. Verified: suite.
- **Gaps:** gift stock check, shopper choice among gifts, gift with purchase of a specific product (threshold only).

### B10 Bundles at the cart
- **Feature:** BUNDLE offers created by the admin bundle editor (`lib/bundles.js`), priced by B8, added by B3.
- **Who:** anonymous or signed-in shopper.
- **What it does:** a complete set of the bundle's variants in the cart is priced at the bundle price (multiples supported); the saving shows as an applied offer line.
- **Backend:** `offers` (type BUNDLE), `lib/commerce/bundle-read.js`, `bundle-compat.js`.
- **Where it is controlled from:** admin Bundles.
- **States and failure handling:** an incomplete set gets no discount; a component out of stock is not blocked.
- **Proof:** `test:bundle-form`, `test:commerce-blocks`.
- **Status:** Working. Verified: suite.
- **Gaps:** no mix-and-match bundles, no bundle as a single Shopify line.

### B11 Coupon entry
- **Feature:** coupon box in the drawer (`CartDrawer.js:345-397`), `POST /api/cart {action:"setCoupon", coupon}`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** stores the code upper-cased, trimmed, 40 chars max on the cart (`lib/cart.js:519-526`); the engine validates it on every read: unknown → "Not a valid code"; under minimum → "Minimum spend {amount} for this code"; valid → percent of the net subtotal (whole-unit rounding in base market) or fixed amount capped at the base; `combinable: false` makes it exclusive (no line offers, no gifts) (`engine.js:142-207`). Remove / clear buttons. The cart never lists codes (1.1.1).
- **Backend:** `carts.coupon_code`; COUPON rows in `offers`. Coupon code and applied status are frozen onto the order (`orders.coupon_code`, `lib/orders.js:249`).
- **Where it is controlled from:** Offers console (code A-Z/0-9 3–20, percent ≤90, min subtotal, combinable, schedule).
- **States and failure handling:** an expired coupon (schedule end) silently becomes "Not a valid code" on the next read; at checkout the total change answers 409 `PRICE_CHANGED`. Rate limit 60/min per IP is the only brute-force guard on codes (per instance unless Upstash is configured).
- **Proof:** `test:offers`, `test:mobile-buy` (codes never listed), `test:offer-progress`.
- **Status:** Working. Verified: suite.
- **Gaps:** no usage limits (total or per customer), no first-order-only, no single-use codes, no expiry wording ("expired" vs "not valid"), only one code at a time, no gift cards or store credit, brute-force protection is weak.

### B12 Offer progress and nudges
- **Feature:** `OfferProgress` at the top of the drawer (`components/cart/OfferProgress.js`), data from `offerProgress` (`lib/offers/progress.js:45-172`) on every cart read.
- **Who:** anonymous or signed-in shopper.
- **What it does:** at most two nudges: a spend bar ("Add ₹X more for a free {gift}" / "…for free shipping") with milestones; a tier nudge "Add N more for P% off · {offer}" with an in-line button; a coupon-minimum nudge. Each nudge is proved by re-running the engine on the nudged cart before it is shown. "Unlocked" chips for reached gifts and free shipping. Free shipping is promised only when the store chose its rates and has no PIN zones with their own threshold.
- **Backend:** pure; no request carries progress (`test:mobile-buy` "POST /api/cart ignores a progress or discount field").
- **Where it is controlled from:** offers and Settings → Shipping.
- **States and failure handling:** nothing shown when nothing is provable; aria-live region always present.
- **Proof:** `test:offer-progress` (32 checks), `test:mobile-buy`; `drill:mobile-cart`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no product recommendations to reach the threshold, no countdown or urgency (deliberately), no free-shipping promise for zoned stores.

### B13 Shipping estimate in the cart
- **Feature:** drawer "Shipping" line (`CartDrawer.js:419-428`), from `computeShipping` with `paymentMethod: "prepaid"` and no PIN (`lib/cart.js:234-240`; engine `lib/shipping.js:47-89`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** flat rate below the free threshold, free at or above it (net or gross basis), market's own flat rate/threshold in a market (`lib/markets.js:113-125`). COD fee is excluded and footnoted.
- **Backend:** tenant `shipping_config` (`tenantShippingConfig`); code defaults ₹79 flat, free ≥ ₹999, COD fee ₹49 when a store never set rates (`lib/shipping.js:17-27`).
- **Where it is controlled from:** admin Settings → Shipping (`app/(console)/admin/(authed)/settings/shipping`), Settings → Markets.
- **States and failure handling:** `shippingRatesSet` false → starter rates still charge, only the free-shipping promise is hidden.
- **Proof:** `test:shipping`, `test:commerce`.
- **Status:** Working. Verified: suite.
- **Gaps:** single flat rate only (no weight, no carrier rates, no express option), estimate ignores PIN zones until checkout, starter rates silently apply to a store that never chose rates.

### B14 Cart upsell slot
- **Feature:** `UpsellSlot` in the drawer (`CartDrawer.js:14-62`), `GET /api/upsell?exclude=` (`app/api/upsell/route.js`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** when the founder configured a cart upsell placement, shows up to 3 products not in the cart with an "Add" button (B2). Re-fetched when the cart's product mix changes.
- **Backend:** `resolvedCartUpsell` (`lib/content/resolve.js`, release-gated); `Cache-Control: private, max-age=60`.
- **Where it is controlled from:** admin content placement for the cart upsell.
- **States and failure handling:** hidden on error or when empty. "Add" adds the default variant id given by the slot without a stock check.
- **Proof:** none found for the drawer slot specifically (resolve tests cover placements).
- **Status:** Working. Verified: code-read.
- **Gaps:** no rule-based or AI recommendations, no "frequently bought together" pricing, no checkout-page upsell or post-purchase upsell.

### B15 Held carts for subscription renewals
- **Feature:** "Pay for this delivery" moves `cart_session` to a renewal cart and parks the shopper's own cart id in `cart_held` (`lib/subscriptions/held-cart.js:7-19`; cart route `withHeld`, `app/api/cart/route.js:34-50`).
- **Who:** signed-in shopper with an active subscription (the renewal is started from the account area; checkout requires sign-in, `route:229-242`).
- **What it does:** the drawer shows only the renewal line plus "Your other items are saved; they come back after this delivery." When the renewal is placed (COD) or paid (verify), or no longer stands (skipped, paid, paused, cancelled, swapped), or the shopper empties it, the held cart comes back and the cookie is swapped (`restoreHeldCart`, `route:477,536,637-640`). A stale renewal cart deletes its line once and shows "That delivery changed, so it was removed from your cart." (`lib/cart.js:68,94-103`).
- **Backend:** `carts.subscription_id/subscription_cycle/notice`, `cart_items.renewal`, `subscriptions`; renewal orders use the cycle's own key `renewalKey(...)` so a cycle gets one order (`route:210`); an unpaid earlier online attempt is replaced only after Razorpay says nothing can still capture (`lib/subscriptions/renewal.js:56-90`, reads `GET /v1/orders/{id}` and `/payments`).
- **Where it is controlled from:** subscriptions plugin settings (intervals, percent, reminder days).
- **States and failure handling:** 409 `RENEWAL_CHANGED`, 409 `RENEWAL_PAYMENT_PENDING` ("still going through"), 401 `SIGN_IN_TO_SUBSCRIBE`, 409 `SUBSCRIPTION_BASE_MARKET`. A payment landing on a superseded (cancelled) attempt is flagged to the founder for refund (`lib/orders.js:465-467`, `lib/late-payment.js`).
- **Proof:** `test:subscriptions` (30 checks); no drill for the renewal checkout.
- **Status:** Working. Verified: suite.
- **Gaps:** no automatic recurring charge (every delivery is paid by hand: no Razorpay subscriptions/mandates or UPI AutoPay), no card-on-file.

### B16 WhatsApp cart-reminder restore link
- **Feature:** `GET /cart/r/<token>` (`app/(storefront)/cart/r/[token]/route.js:18-30`), the link inside the WhatsApp abandoned-cart reminder (`lib/plugins/first-party/whatsapp/sweep.js`).
- **Who:** anyone holding the link (anonymous).
- **What it does:** verifies the signed token (consent id only), loads the consent; when the consent still has a cart, is not revoked and the cart has not become an order, sets `cart_session` to that cart and redirects 303 to `/checkout`; otherwise redirects home. `no-store`, `no-referrer`.
- **Backend:** `verifyCartToken`, `consentById` (`lib/messaging/consent.js`), `orders.cart_id` lookup. The sweep sends one reminder per cart ever, after 1–24 h idle, with a live marketing consent, through `sendGated` (quiet hours, caps).
- **Where it is controlled from:** WhatsApp plugin install settings (`reminder_delay_hours`), approved template, the shopper's checkout opt-in (B22).
- **States and failure handling:** any problem → home page, no message. In production with no WhatsApp provider configured nothing sends (`lib/messaging/whatsapp.js:6-13`).
- **Proof:** `test:whatsapp`.
- **Status:** Partial (WhatsApp only; Meta provider never exercised for real here; stub outside production). Verified: suite.
- **Gaps:** no email or SMS abandoned-checkout recovery, no recovery for shoppers who did not opt in to WhatsApp, no discount-in-reminder, no reminder series, no abandoned-checkout list for the founder beyond the plugin.

### B17 Checkout page shell
- **Feature:** `/checkout` (`app/(storefront)/checkout/page.js:34-97`) → `CheckoutFlow` (`components/checkout/CheckoutFlow.js`).
- **Who:** anonymous or signed-in shopper (guest checkout is the default; sign-in is optional except for subscriptions).
- **What it does:** server reads the cart (in the shopper's market), store name and wordmark, the country list, whether Razorpay is usable (key id present and market chargeable), the capability, the store's legal page links, rates and payment rules, and the store's time zone. Three steps: Address → Review → Payment, with a sticky order summary.
- **Backend:** `getCart`, `checkoutCapability`, `resolvedContentPageList` (policy links), `storefrontMarket`.
- **Where it is controlled from:** Settings → Checkout (payment rules, Razorpay keys, checkout mode), Settings → Shipping, Settings → Markets, legal pages in the CMS; platform billing state, maintenance mode.
- **States and failure handling:** capability unavailable (billing degraded, maintenance, mode disabled) → "Checkout is temporarily unavailable — Your cart is saved — nothing was charged." with "Keep browsing" (`page.js:64-79`); empty cart → "Your cart is empty" (`81-94`). The operator flag `ff_checkout` is **not** checked by the page (the form renders and the POST answers 503). A never-published store renders the form; placing answers 403 `STORE_CLOSED`.
- **Proof:** `drill:checkout` stage-baseline; `test:commerce` (capability, PUB-06), `test:checkout-model`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no one-page or express checkout (Shopify Shop Pay / Magic Checkout / GoKwik style), no order notes, no gift message or gift wrap, no delivery-date choice, no "checkout paused" state for `ff_checkout` or a closed store before the shopper fills the form.

### B18 Contact and address step
- **Feature:** step 1, `components/checkout/AddressStep.js`, form model `components/checkout/checkoutModel.js`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** country select (when the store has markets), saved-address picker (B19), PIN code first for India (B20) else a plain postal code, then email, phone, full name, address line 1, line 2 (optional), city, state; WhatsApp opt-ins (B22). Browser autocomplete hints on every field. "Continue to review" is enabled when email has "@", phone has ≥7 characters and the required fields are non-empty (`checkoutModel.js:37-43`).
- **Backend:** none until placing; the server re-validates required fields (`validate`, `route:51-62`) and the phone (`e164`, `lib/checkout/phone.js:14-36`), and postal format per country (`lib/markets.js:185-190`).
- **Where it is controlled from:** Settings → Markets (countries).
- **States and failure handling:** client validation is weaker than the server's (phone format, PIN format), so a bad phone is first rejected at Place order with "Please enter a valid phone number."; a bad postal code comes back as the generic "Could not continue…" because `POSTAL_INVALID` is not on the client's pass-through list (`lib/shopper-errors.js:21-27`).
- **Proof:** `test:checkout-model`, `drill:checkout` stage-baseline.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no address autocomplete (Google Places / India Post locality), no landmark field, no separate billing address, no GSTIN / business name capture, no email typo suggestion, phone and PIN format errors surface late.

### B19 Saved addresses at checkout
- **Feature:** `components/checkout/SavedAddressPicker.js` (memo `savedAddressMemo.js`).
- **Who:** signed-in shopper (signed-out sees "Have an account? Sign in to use saved addresses" linking to `/account?return=/checkout`).
- **What it does:** fetches `/api/account` and `?view=addresses`; one radio card per saved address (default pre-picked when the street lines are empty), "Use a new address"; fills email if blank. "Save this address to my account" (ticked by default) saves on Continue (a `keepalive` POST `address_save` when the step unmounts, `SavedAddressPicker.js:90-116`); a fix to an address saved in the same checkout edits that row. Placing an order stamps `last_used_at` on the matching saved address (`lib/orders.js:344`, `lib/addresses.js:183-211`).
- **Backend:** `lib/addresses.js` (max 10, label ≤30, de-dup by key), `customer_addresses` table, account API.
- **Where it is controlled from:** nothing (shopper's account).
- **States and failure handling:** save failure is silent (`.catch(() => {})`); the order still uses the typed address.
- **Proof:** `test:addresses` (21 checks), `drill:checkout` stage-addresses.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** save happens on Continue (not after a successful order), so abandoned checkouts still write addresses; no address validation/verification service.

### B20 PIN code lookup and serviceability
- **Feature:** `components/checkout/PincodeField.js`, `GET /api/pincode?pin=` (`app/api/pincode/route.js:23-43`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** six valid digits look the PIN up in the bundled India Post dataset (`lib/pincode/offline.js`); city and state fill as a chip with "Change" and never overwrite typed values (`checkoutModel.js:49-57`); shows the delivery estimate ("Delivery by …") and, when Shiprocket's courier estimate is chosen, "Couriers don't reach this PIN code yet" (`components/checkout/DeliveryEstimate.js:14-23`). A PIN checked on a product page prefills once. The answer also carries COD availability for the PIN and the free-shipping threshold.
- **Backend:** `pincodeAnswer` (`lib/pincode/index.js`), `estimateFor` (`lib/delivery/estimate-source.js`, Shiprocket with a 1.5 s timeout, store estimate otherwise); rate limit 30/min per IP. The log line never carries the PIN.
- **Where it is controlled from:** Settings → Shipping (dispatch/delivery days, PIN zones with their own rates and `cod: false`), Shiprocket plugin.
- **States and failure handling:** bad format → 400 `BAD_PIN` and the inline sentence; unknown PIN → "not found" note but the order goes through; unserviceable PIN **does not block ordering** (by design, `DeliveryEstimate.js:7-13`), including COD to that PIN.
- **Proof:** `test:pincode` (25 checks), `test:shiprocket`, `drill:checkout` stage-pincode.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no hard block or COD block for unserviceable PINs (RTO risk), no live courier serviceability at the placing step other than the estimate, dataset is a static bundle (no refresh path seen).

### B21 Markets and currency at checkout
- **Feature:** country select at checkout and the footer "Ship to" picker (`GET /api/market?country=&return=`, `app/api/market/route.js:17-29`), market resolution `lib/markets.js:144-163`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** the `_market` cookie (or the hosting IP country on a first visit) picks an enabled market; prices convert at the founder's fixed rate with a rounding rule (exact, whole, x.99); the market has its own flat rate and free threshold, no COD, no PIN zones; Razorpay charges in the market currency only if it is on the allowlist and the market is ticked international (`lib/money.js:82`, `route:96`). At checkout the **address country** decides the market; a mismatch with the cookie answers 409 with the new cart, rates and quote, and moves the cookie (`route:174-195`). "You'll be charged in USD." under the button and summary. Orders store a base-currency run (`lib/checkout/market-order.js`, `orders.base_*`, `fx_rate`).
- **Backend:** tenant `config.markets`; `orders` market columns (migration 0039; an order without them is refused, `lib/orders.js:200-203`).
- **Where it is controlled from:** admin Settings → Markets (owner/admin only; max 10 markets; stale-rate warning after 30 days).
- **States and failure handling:** unsupported country → 400 `COUNTRY_UNAVAILABLE` (shown to the shopper as the generic "Could not continue…" message); market not chargeable → prepaid disabled and COD absent → the button is disabled ("nothing to pay", `components/checkout/PaymentStep.js:14`); subscription lines outside the base market → 409.
- **Proof:** `test:markets` (20 checks, 1,000 random carts × USD/JPY/AED), `drill:checkout` stage-markets (never presses Pay).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** fixed manual FX rates (no live rates), no international duties or import taxes (DDP/DAP), no per-market catalog or price lists, no local payment methods abroad, Shopify gets base money only (its confirmation email shows INR, not what was charged).

### B22 WhatsApp opt-in at checkout
- **Feature:** `components/checkout/WhatsAppConsent.js`, two unticked boxes (order updates, marketing) under the address.
- **Who:** anonymous or signed-in shopper.
- **What it does:** each tick saves at once for the typed phone (`POST /api/messaging/consent`); a consent never covers another number (sync withdraws others); boxes show the stored state and the number it covers.
- **Backend:** `lib/messaging/consent.js`, consent rows bound to the cart; used by B16 and order WhatsApp messages.
- **Where it is controlled from:** WhatsApp plugin (enabled/approved templates).
- **States and failure handling:** save failure reverts the box with "That didn't save. Try again."
- **Proof:** `test:whatsapp`.
- **Status:** Working. Verified: suite.
- **Gaps:** no email marketing opt-in at checkout, no SMS opt-in.

### B23 Review step
- **Feature:** step 2 inside `CheckoutFlow.js:220-285`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** shows ship-to (name, address, email · phone) with Edit, the subscription note when relevant ("Nothing is charged automatically. Subscriptions need you to be signed in." + Sign in link), each line with quantity and line total, gift lines as FREE.
- **Backend:** none (local state).
- **Where it is controlled from:** —
- **States and failure handling:** **does not show unavailable lines or price changes** (the drawer's `changes` are not rendered here), so a sold-out item reaches payment without a warning.
- **Proof:** `drill:checkout` stage-baseline ("the review lists the item").
- **Status:** Working. Verified: drill.
- **Gaps:** no stock or price-change warning, no inline quantity edit, no coupon entry at checkout (only in the drawer).

### B24 The quote (server prices both methods)
- **Feature:** `POST /api/checkout {action:"quote", address}` (`route:389-399`), asked by `useQuote` 400 ms after the PIN, country or cart changes (`components/checkout/useQuote.js:15-46`).
- **Who:** anonymous or signed-in shopper (reads only this cart cookie's cart).
- **What it does:** returns `paymentTerms` for this cart and PIN: prepaid {available, shipping, discount, total}, COD {available, reason, fee, shipping, total, otpRequired, otpChannel}, the nudge, the currency, and the delivery estimate (`lib/checkout/payment-terms.js:63-100`). If the address country moves the market it also returns that market's cart and rates and moves the cookie. Until the quote lands, the page draws with the same pure function on the store's configs (`CheckoutFlow.js:67`); a quote is used only while it matches the PIN, country and cart it was asked for.
- **Backend:** `getCart`, `computeShipping`, `estimateFor` (may call Shiprocket). No writes. Rate limit 60/min.
- **Where it is controlled from:** Settings → Checkout (prepaid discount, COD rules), Settings → Shipping, Settings → Markets.
- **States and failure handling:** a failed quote keeps the local preview ("placing the order reprices anyway"). The first render assumes SMS is available, so a COD that needs SMS may flash before the quote hides it.
- **Proof:** `test:cod-checkout` (1,000 random carts × random rules: nudge = COD charged − Razorpay minted), `drill:checkout` stage-cod.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** —

### B25 Payment step and method choice
- **Feature:** step 3, `components/checkout/PaymentStep.js`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** "Cash on Delivery · +₹fee COD fee" (pre-selected, `CheckoutFlow.js:29`) and "Pay online · card / UPI / netbanking" with "Save ₹X"; COD hidden with its reason when unavailable (then online is forced, `CheckoutFlow.js:69`); "Online payment isn't available for this store right now." when no keys; button "Place order · ₹X" or "Pay ₹X"; "You'll be charged in USD." in a market; policy links ("By placing this order you agree to our …").
- **Backend:** button total = the quote's selected total; sent as `expectedTotal`, `expectedShipping`, `expectedCurrency` (`CheckoutFlow.js:134`).
- **Where it is controlled from:** Settings → Checkout; Razorpay keys.
- **States and failure handling:** "Processing…" and both buttons disabled while placing; error shown in a red alert; button disabled when neither method is possible.
- **Proof:** `drill:checkout` stage-baseline, stage-cod.
- **Status:** Working. Verified: drill.
- **Gaps:** one online provider only (Razorpay), no UPI intent buttons or saved UPI/cards on the page, no EMI/pay-later/wallet choice on the page (whatever the Razorpay modal offers), no partial COD (advance + balance), no gift card or store credit, policy acceptance is implicit (no checkbox).

### B26 Prepaid discount and the pay-online nudge
- **Feature:** `prepaidDiscountFor` and the nudge (`lib/checkout/payment-terms.js:20-27,89-108`); `PrepaidNudge.js`; summary line "Paying online −₹X" (`OrderSummary.js:35-40`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** percent (capped at 20%, rounded down to whole currency units, then the founder's cap) or fixed (never above goods) off the goods total for online payment; does not change free-shipping eligibility. On the COD option: "Pay online and save ₹128: no ₹49 COD fee and 5% off" with "Pay online instead". The server prices the discount itself; request fields like `prepaidDiscount` are never read (`route:152-156`).
- **Backend:** `payment_config.prepaid`; stored as `orders.payment_discount` (migration 0036) and in the snapshot; sent to Shopify inside the order-level discount titled "Prepaid discount" (`lib/shopify-push.js:117-120`). Market: percent stays, fixed and cap convert (`lib/markets.js:128-137`).
- **Where it is controlled from:** Settings → Checkout (worked example from the same function, `paymentExample`).
- **States and failure handling:** a changed setting mid-checkout → 409 `PRICE_CHANGED`. The confirmation and status pages **do not show the prepaid discount line** (B41, B42), so subtotal − offers + shipping does not add up to the total shown.
- **Proof:** `test:cod-checkout`, `test:markets` (360 random carts with a prepaid discount), `drill:checkout` stage-cod.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no method-specific discounts (UPI vs card), no bank offers.

### B27 COD availability rules and the COD fee
- **Feature:** `codReason` (`payment-terms.js:37-44`), COD fee in `computeShipping` (`lib/shipping.js:62-64`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** COD is offered in the base market only, unless the PIN's zone sets `cod: false`, the COD total is over the store's `maxTotal`, or the store asks for an SMS code and no SMS provider exists. The COD fee (default ₹49) is added to shipping, waived at or above `codFeeWaivedAt`.
- **Backend:** `payment_config.cod` {otp, otpAbove, otpChannel, maxTotal}; `shipping_config` {codFee, codFeeWaivedAt, zones}. The placing action re-checks and answers 409 `COD_UNAVAILABLE` with a fresh quote (`route:422,489`).
- **Where it is controlled from:** Settings → Checkout (COD rules), Settings → Shipping (fee, waiver, zones).
- **States and failure handling:** reasons are shown as written ("Cash on delivery isn't available for this PIN code." etc.).
- **Proof:** `test:cod-checkout` ("COD hidden with its reason…"), `test:shipping`.
- **Status:** Working. Verified: suite.
- **Gaps:** no plain "COD off" switch (only `maxTotal: 0` or zones), no COD risk scoring (repeat RTO phone/PIN, order value, new customer), no COD-to-prepaid conversion flow after placing, no partial COD.

### B28 COD code: send (SMS or email)
- **Feature:** `POST /api/checkout {action:"cod_otp_send", contact, address, idempotencyKey, expectedTotal…}` (`route:409-441`), `sendCodOtp` (`lib/checkout/cod-otp.js:146-216`), dialog `components/checkout/CodOtpDialog.js`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** when the store asks for a code (always, or above an amount), "Place order" first sends a 6-digit code bound to this cart, key, phone hash, COD amount (minor units), currency and cart lines (variant:qty hash); the dialog says "We sent a code to +91 ••••••4321" (or a masked email), Resend after 30 s, Change number, `autocomplete="one-time-code"`. The message is sent after the response; a failed delivery makes the challenge unmatchable.
- **Backend:** `cod_otps` table (code stored only as sha256 with the store's link secret); SMS via `lib/messaging/sms.js` (**only a `stub` provider exists; production has no SMS provider**, `sms.js:3-6,29-36`); email via `notify` → Resend (`lib/mail.js`), `notifications` row whose body is redacted after sending; `cod_otp_redact` job.
- **Where it is controlled from:** Settings → Checkout (OTP off / always / above amount; channel sms or email — SMS is refused at save in production).
- **States and failure handling:** caps: 30 s cooldown (429 `COD_OTP_COOLDOWN`), 3 per cart per 30 min (429), 5 per phone per hour and 5 emails per address per hour (silent: same answer, no message, unmatchable), 10 per IP per 15 min (429 `COD_OTP_IP_CAP`); total changed → 409 `PRICE_CHANGED`; COD unavailable → 409.
- **Proof:** `test:cod-checkout` (31 checks, SMS stub), `drill:checkout` stage-cod (reads the code from the notifications row). SMS has **never been sent for real**; the email channel uses the real mail transport when `RESEND_API_KEY` is set.
- **Status:** Partial (email works; SMS is stub-only, so phone verification is unavailable in production). Verified: suite, drill.
- **Gaps:** a real Indian SMS provider with DLT templates, WhatsApp OTP, voice OTP fallback; email codes prove only the email, not the phone.

### B29 COD code: verify
- **Feature:** `cod_otp_verify` (`route:425`), `verifyCodOtp` (`cod-otp.js:241-283`); the dialog's "Confirm and place order" (`CheckoutFlow.js:161-172`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** checks the binding (any change → "Your order changed after we sent the code. Ask for a new code."), 5 tries per challenge counted atomically, 5-minute life, 10 SMS tries per phone per hour, constant-time compare; on success marks `verified_at` and the page immediately places the COD order with the challenge id (B30). A verified challenge is good for 15 minutes and lets exactly one order through (`requireVerified`, `consumeChallenge`, `cod-otp.js:286-295`).
- **Backend:** `cod_otps`; order gets `cod_verified_at`; the order view says "Phone confirmed by code" or "Email confirmed by code".
- **Where it is controlled from:** Settings → Checkout.
- **States and failure handling:** 409 `COD_OTP_WRONG` / `_LOCKED` / `_EXPIRED` / `_STALE`, each with its sentence in the dialog.
- **Proof:** `test:cod-checkout`, `drill:checkout` stage-cod (wrong code sentence, right code places the order).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** —

### B30 Place a cash-on-delivery order
- **Feature:** `POST /api/checkout {action:"cod"}` (`route:443-537`), client `placeOrder` (`components/checkout/placeOrder.js:64-92`).
- **Who:** anonymous or signed-in shopper (signed-in required only for subscription lines).
- **What it does:** prices COD shipping for the PIN, checks everything in the order listed above, writes the order in `cod_pending` with `payment_status = 'cod'`, consumes the OTP challenge, clears the cart, runs the order effects after the response (B38) and answers `{ok, orderId, confirmationPath}`; the browser does a full navigation to the tokenized confirmation page.
- **Backend:** `createOrder` (`lib/orders.js:153-346`): one atomic batch of `orders` + `order_items` (lines and gift lines) + first `order_events` row; full snapshot (items, gifts, applied offers, coupon, totals, shipping incl. estimate, contact, address, consent); id `<PREFIX>-<16 hex>` (`lib/orders.js:89-92`). Then `markOrderAddressUsed`.
- **Where it is controlled from:** Settings → Checkout / Shipping; order prefix in platform store details.
- **States and failure handling:** double click → the button is disabled and the same key returns the same order (`dedupByKey`, also after the cart was cleared); lost insert response → re-read, `recovered` finishes effects; cart-clear failure is logged and retried by the effects; any 409 handled as in the tables above; **no stock check, no fraud check** (an anonymous COD order of any quantity goes straight to Shopify when OTP is off, which is the default).
- **Proof:** `test:orders`, `test:payment-recovery` (COD cases), `test:cod-checkout`; `drill:checkout` stage-baseline and stage-cod (real order rows in the drill store). Shopify: pushed in suites through an injected transport; historically pushed for real to `beastlife-dev` (`docs/orders.md:210-216`).
- **Status:** Working. Verified: suite, drill.
- **Gaps:** COD fraud and RTO controls (velocity per phone/IP/PIN, blocklists, address quality), COD confirmation call/WhatsApp before dispatch, order notes, `cod_pending → paid` on collection is not modelled (`docs/orders.md:33`).

### B31 Confirm-the-total 409 (`PRICE_CHANGED`)
- **Feature:** `priceMismatch` (`lib/checkout-price.js:23-36`) via `priceCheck` (`route:249-270`), client `priceChanged` (`CheckoutFlow.js:121-130`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** every placing action (COD, OTP send, Razorpay create) compares the button's `expectedTotal` (and currency) with the server's goods − prepaid discount + shipping at minor-unit precision. Different, missing or another currency → 409 with the new total, the shopper's cart, the rates and a fresh quote; the page redraws every amount, rotates the idempotency key, drops any verified OTP challenge and shows "Your total changed — your new total is ₹X. Review and place order." (or "Shipping changed …" / "Your country changed …"). Nothing is written and nothing is charged.
- **Backend:** pure; rates read fresh (`fresh: "prefer"`).
- **Where it is controlled from:** —
- **States and failure handling:** covers a catalog price change, an offer ending, a rates change, a market change. A tampered lower total gets the same 409 (`test:mobile-buy`).
- **Proof:** `test:cod-checkout` ("a tampered expectedTotal is refused for both methods"), `test:mobile-buy`, `test:markets`.
- **Status:** Working. Verified: suite.
- **Gaps:** —

### B32 Idempotency key and dedup
- **Feature:** one key per payment attempt, minted in the browser (`paymentKey`, `CheckoutFlow.js:105-116`), reused by retries, rotated on a 409 conflict or a price/market change; server `dedupByKey` (`route:135-150`) and `findOrderByIdempotencyKey` (`lib/orders.js:117-130`); UNIQUE `orders.idempotency_key`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** same key + same cart cookie + same total and currency → the existing order is returned (COD: same confirmation; Razorpay: same Razorpay order, or `alreadyPaid`). Same key + another cart → 409 `IDEMPOTENCY_CONFLICT` with no order fields; same key + another total/currency → 409; a COD retry on an online attempt's key → 409. The client rotates and retries once automatically (`placeOrder.js:43,69-72,83-86,97-100`). Two concurrent inserts collapse to one order (UNIQUE + re-read).
- **Backend:** `orders.idempotency_key`, `orders.cart_id`.
- **Where it is controlled from:** —
- **States and failure handling:** keys starting `sub:` are reserved for renewals (400). **A rotated key after a dismissed Razorpay modal creates a second order while the first Razorpay order can still be paid** (see Possible defects D2).
- **Proof:** `test:orders` (sequential and concurrent duplicates, key reuse with another total), `test:payment-recovery`; live proof in `docs/orders.md:194-198` (old single-store build).
- **Status:** Working. Verified: suite.
- **Gaps:** keys live only in page memory (a reload mints a new key, so a reload after a lost response can create a second pending online order).

### B33 Razorpay order create
- **Feature:** `razorpay_create` (`route:539-629`), `createRazorpayOrder` (`lib/razorpay.js:14-27`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** after all checks and the confirm-the-total, mints a Razorpay order for `toMinor(terms.prepaid.total, currency)` with `payment_capture: 1` and receipt `cart_<12 chars>`, then writes our order in `pending_payment` with the Razorpay order id, prepaid discount and base run; answers `{orderId, razorpayOrderId, amount, currency, keyId}` (the store's own key id).
- **Backend:** Razorpay `POST https://api.razorpay.com/v1/orders` with the **store's own** key id/secret (`tenantOwnCfg`/`tenantOwnSecret`; env fallback); `orders`, `order_items`, `order_events`.
- **Where it is controlled from:** Settings → Checkout (Razorpay key id `rzp_test_`/`rzp_live_`, key secret, webhook secret), Settings → Markets (international tick).
- **States and failure handling:** Razorpay error → thrown → 400 "Could not continue…" (raw provider text stays in the log); a lost same-key insert race answers the winner's Razorpay order and orphans this one (unpaid, expires); a Razorpay order minted and then a failed `createOrder` (non-unique, non-transient) leaves an orphan Razorpay order with no row.
- **Proof:** `test:cod-checkout` (local stub of the Razorpay API records the minted amount), `test:mobile-buy` ("the payment order is minted for" the drawer total), `test:markets`. **No drill presses Pay**; Razorpay test mode was last called for real in the single-store build (`docs/orders.md:192-221`).
- **Status:** Working. Verified: suite.
- **Gaps:** no second provider (Cashfree, PayU, Stripe for international), no Razorpay Magic Checkout / saved addresses, no offers API, no retry on transient Razorpay 5xx.

### B34 Razorpay payment window (modal)
- **Feature:** `placeOrder` Razorpay branch (`components/checkout/placeOrder.js:94-158`), script `https://checkout.razorpay.com/v1/checkout.js`.
- **Who:** anonymous or signed-in shopper.
- **What it does:** loads the script, opens the modal with the store name, "Order <id>", prefilled name/email/phone and the store's accent colour; on success posts `razorpay_verify` with retries (B35).
- **Backend:** Razorpay hosted checkout (card, UPI, netbanking, wallets, EMI as enabled on the merchant's Razorpay account).
- **Where it is controlled from:** the merchant's Razorpay dashboard (methods), Settings → Checkout (keys).
- **States and failure handling:** script fails → "Could not open the payment window — check your connection and try again."; modal dismissed → the button comes back (the `pending_payment` order stays); `payment.failed` → Razorpay's description or "Payment failed" (the shopper can retry: same key → same Razorpay order). Closed tab mid-payment → only the webhook can mark it paid (B37).
- **Proof:** none in suites or drills (browser modal never opened by automation).
- **Status:** Working. Verified: code-read.
- **Gaps:** no UPI intent deep-links on mobile outside the modal, no "pay again" link on the confirmation or status page for an unpaid order, no Razorpay `callback_url` redirect mode for in-app browsers that block popups.

### B35 Razorpay verify (browser callback)
- **Feature:** `razorpay_verify` (`route:631-642`), `verifyBrowserPayment` (`lib/payment-settle.js:68-130`), client retry `confirmPayment` (`lib/checkout/confirm-payment.js:5-18`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** verifies HMAC(order_id|payment_id) with the store's key secret (`lib/razorpay.js:73-85`), ties the Razorpay order to our order, `markOrderPaid` (CAS `pending_payment → paid`, replay-safe; a different payment id on a paid order is refused, `lib/orders.js:430-483`), clears the cart, answers the confirmation path; effects run after the response. The browser retries 5xx/429/`pending` at 1, 2, 4, 8, 15 s, then lands on the confirmation page in "Confirming your payment" state, or shows "Your payment went through and we're confirming order X. Please don't pay again…" / on a definite refusal "We couldn't confirm your payment for order X. If money left your account, please don't pay again — contact the store with this order number."
- **Backend:** `orders`, `order_events`; on a DB failure a durable `payment_confirm` job keyed on the signed Razorpay ids (B36).
- **Where it is controlled from:** Settings → Checkout (key secret).
- **States and failure handling:** 400 bad signature; 400 "Order mismatch"; 400 raw transition text (e.g. a capture on a cancelled order); 202 pending. Amount is not compared here (the signed Razorpay order fixes it).
- **Proof:** `test:payment-recovery` (30 checks), `test:orders` (concurrent verify race). Razorpay not called (signatures computed locally).
- **Status:** Working. Verified: suite.
- **Gaps:** —

### B36 Payment recovery and the `payment_confirm` job
- **Feature:** durable job `payment_confirm` (`lib/platform/worker.js:133`), `confirmVerifiedPayment` (`lib/payment-settle.js:133-139`); `runOrderEffects` repeat-safety.
- **Who:** server (shopper benefits after a lost verify).
- **What it does:** when the verify write fails (database outage), the browser gets 202 and a job keyed `paycfm:<tenant>:<rz order>:<rz payment>` later marks the order paid and runs effects. A lost write response is reconciled by re-read and by `write_id` on the event row (`lib/orders.js:361-423`).
- **Backend:** control-plane jobs table; `orders`, `order_events`.
- **Where it is controlled from:** platform jobs (operator console).
- **States and failure handling:** the job pays only the order its Razorpay order belongs to. It is enqueued **only** when the verify request itself reached the server and failed — not when the tab closed before verify (that relies on the webhook).
- **Proof:** `test:payment-recovery` ("platform: outage, customer gone, no webhook → the job marks the order paid", etc.).
- **Status:** Working. Verified: suite.
- **Gaps:** no reconciliation poll of Razorpay for `pending_payment` orders (a closed tab plus a missing or failing webhook leaves a captured payment on an unpaid order forever).

### B37 Razorpay webhook
- **Feature:** `POST /api/razorpay/webhook` (`app/api/razorpay/webhook/route.js:32-154`), per store host.
- **Who:** Razorpay (signed).
- **What it does:** verifies HMAC over the raw body with the store's webhook secret; only `payment.captured` is processed; finds our order by Razorpay order id; requires the captured amount and currency to equal the order's to the minor unit; `markOrderPaid(source: "webhook")`; clears the paid cart unless the shopper touched it since; after the response runs order effects and a 2-order Shopify sync sweep. In platform mode the delivery is first stored as a `webhook_inbox` receipt; a transient failure answers 200 `{queued:true}` with a `webhook_apply` job.
- **Backend:** `orders`, `order_events`, `carts`, control-plane `webhook_inbox` and jobs.
- **Where it is controlled from:** Settings → Checkout (webhook secret); the webhook must be registered in the merchant's Razorpay dashboard pointing at this store's host.
- **States and failure handling:** no secret → 503 (Razorpay retries, then disables the webhook); bad signature → 400; unknown order → 200 ignored (also every payment of another store on a shared Razorpay account); amount/currency mismatch → 200 flagged, order **not** paid, receipt dead-lettered (no shopper message); different payment on a paid order or capture on a cancelled order → 200 flagged; transient → queued or 500.
- **Proof:** `test:payment-recovery`, `test:markets` ("the webhook compares in the order's own currency and minor units"), `test:security` (HMAC). Real end-to-end in test mode on the old single-store production (`docs/orders.md:203-221`); not re-proven per store.
- **Status:** Partial (works; nothing requires or checks that a store registered its webhook; `payment.failed`, refunds and disputes are ignored). Verified: suite.
- **Gaps:** webhook health check / "last delivery" in Settings, `payment.failed` and `order.paid` handling, `refund.*` and `payment.dispute.*` events, automatic refund of captures on cancelled or mismatched orders.

### B38 Order effects after placing or paying
- **Feature:** `runOrderEffects` (`lib/payment-settle.js:43-59`), scheduled with `after()` by COD placement, verify, webhook and jobs.
- **Who:** server.
- **What it does:** clears the cart (guarded), enqueues the Shopify push for `paid`/`cod_pending` orders (B44), the server-side purchase event, experiment conversions, `order_placed` automations, subscriptions for subscribed lines, and the `order.created` app event. Each step is repeat-safe.
- **Backend:** `shopify_push` durable job, events/forwarding tables, `automations`, `subscriptions`, plugin deliveries.
- **Where it is controlled from:** admin automations, plugins, analytics settings.
- **States and failure handling:** each step logs and continues on failure.
- **Proof:** `test:payment-recovery`, `test:subscriptions`, `test:shopify-push`.
- **Status:** Working. Verified: suite.
- **Gaps:** Storeasy sends **no order confirmation email** itself (it relies on Shopify's native email after the push, `lib/admin/settings.js:53`), so a delayed or failed push means no email although the confirmation page says one was sent.

### B39 Kill switches and "checkout paused" states
- **Feature:** `checkoutCapability` (`lib/commerce/adapter.js:31-69`), `ff_checkout` (`route:341-350`), missing link secret (`route:117-123`), closed store (`route:376-382`).
- **Who:** all shoppers of the store.
- **What it does:** billing degraded → checkout paused with honest copy, browsing open; maintenance mode → checkout closed for everyone; `checkout_mode` `disabled` (or unknown/`shopify`) → closed; operator flag `ff_checkout` off → POST 503 (uncached, fail-open); no order-link secret in production → closed before any write.
- **Backend:** tenant config `billing`, `maintenance`, `checkout_mode`; control-plane flags.
- **Where it is controlled from:** platform billing, platform maintenance mode, platform flags (`ff_checkout`), admin Settings → Checkout (mode direct/disabled), platform secrets (order link secret).
- **States and failure handling:** the page shows "Checkout is temporarily unavailable" only for capability states; for `ff_checkout`, a missing link secret or a closed store the form renders and the error arrives at Place order (client maps `CHECKOUT_DISABLED` to "Checkout is temporarily unavailable for this store — your cart is saved, nothing was charged. Please try again later."; `STORE_CLOSED` becomes the generic "Could not continue…").
- **Proof:** `test:commerce` (capability matrix, PUB-06), platform flag suites (`test:platform-*`), `drill:flags-incidents` (platform side).
- **Status:** Working. Verified: suite.
- **Gaps:** per-method kill switch (turn off COD or online only), scheduled pause, a pre-filled "paused" state on the page for every closed reason.

### B40 Test COD order on a closed store (founder preview)
- **Feature:** closed-store gate with a valid documents preview session (`route:376-382`).
- **Who:** the founder previewing an unpublished store.
- **What it does:** allows quote, OTP and COD only; online payment answers 403 "Card and UPI payments open when your store does. Use cash on delivery for a test order." The test order is a normal order (pushed to Shopify); it is **not marked as a test** (`route:374-375`).
- **Backend:** as B30.
- **Where it is controlled from:** publishing state.
- **States and failure handling:** anonymous or forged cookies → 403 `STORE_CLOSED`.
- **Proof:** `test:commerce` PUB-06 cases.
- **Status:** Working. Verified: suite.
- **Gaps:** test orders are indistinguishable in Shopify and reports; no test-mode Razorpay path for a closed store.

### B41 Order confirmation page
- **Feature:** `/checkout/confirmation/[orderId]?t=<token>` (`app/(storefront)/checkout/confirmation/[orderId]/page.js`).
- **Who:** whoever holds the signed link (the browser that placed the order is sent there).
- **What it does:** verifies the token before reading the order (bad token and unknown order are both 404, `page.js:23-25`); shows "Order confirmed" (COD or paid) or "Confirming your payment" (online, not yet paid: "If you've paid, please don't pay again."), the order id, the email, a link to the order-status page, lines and gifts, subtotal, applied offers, shipping (with the engine's label), total, "Charged in USD" for a market order, ship-to with "Expected by …", payment method and Razorpay payment id. Fires the browser `purchase` event with event_id = order id (deduped with the server copy), not while confirming.
- **Backend:** `verifyOrderStatusToken`, `getOrder` (`orders`, `order_items`, `order_events`). `robots: noindex`, `referrer: no-referrer`.
- **Where it is controlled from:** —
- **States and failure handling:** "Confirming" does not refresh itself and offers no retry-payment action. **No "Paying online −₹X" line**, so the visible lines do not add up to the total for prepaid orders with a prepaid discount (`page.js:95-122`). Says "A confirmation was sent to {email}" although Storeasy sends none (B38).
- **Proof:** `drill:checkout` stage-baseline ("the confirmation page opens for the new order"); token logic in `test:orders`/`test:security`-adjacent suites.
- **Status:** Partial (missing prepaid-discount line; confirmation-email claim not guaranteed). Verified: drill.
- **Gaps:** auto-refresh while confirming, "pay now" for an unpaid order, invoice download, account creation offer for guests, post-purchase upsell, share/WhatsApp order.

### B42 Guest order-status page
- **Feature:** `/orders/[orderId]?t=<token>` (`app/(storefront)/orders/[orderId]/page.js`).
- **Who:** whoever holds the signed link.
- **What it does:** token check before reading; status badge and steps (Order placed → Payment confirmed → Being prepared → Shipped; COD counts as confirmed on placement), CANCELLED badge; per-package tracking (carrier, number, link, "carrier status updated … ago"); refund note ("Fully/Partially refunded · ₹X" in the shop currency); app plugin slot `storefront.order.status`; lines; total with "(due on delivery / paid / pending)"; support email and phone. A view of a pushed order refreshes the Shopify projection in the background (`page.js:63-65`).
- **Backend:** `getOrder`, `getOrderProjection`, `reconcileOrderProjection` (Shopify Admin API), `siteSupport`.
- **Where it is controlled from:** support email/phone in platform store details or Settings.
- **States and failure handling:** Shopify outage → stale "updated … ago"; a pending online order shows "pending" with no way to pay; no prepaid-discount line.
- **Proof:** `test:order-projection`.
- **Status:** Working. Verified: suite.
- **Gaps:** shopper self-service cancel, address change before dispatch, order edit, return start from this page (returns live in the account area), invoice/GST invoice, delivery-date change, contact form tied to the order.

### B43 Order link tokens
- **Feature:** `orderStatusToken` / `verifyOrderStatusToken` (`lib/orders.js:567-601`), paths `orderStatusPath`, `orderConfirmationPath` (`603-610`).
- **Who:** server.
- **What it does:** `2.<exp>.<hmac20>` = HMAC-SHA256(orderId|exp) with the store's own secret, 30-day default life (`ORDER_LINK_TTL_DAYS`); constant-time compare; legacy non-expiring tokens accepted until 2027-01-31 (`lib/orders.js:525`). In production a store without a secret mints and verifies nothing, and its checkout is closed (B39).
- **Backend:** secret = `order_link_secret`, **falling back to the store's Razorpay key secret** (`lib/orders.js:533`).
- **Where it is controlled from:** platform secret rotation (rotating kills old links).
- **States and failure handling:** expired or wrong → 404.
- **Proof:** `test:orders`, `test:security`.
- **Status:** Working. Verified: suite.
- **Gaps:** a 30-day expiry means the status link in a shopper's email stops working before many deliveries and returns complete; no "send me a new link" flow for guests; the Razorpay secret doubles as a signing key when no link secret is set.

### B44 Order push to Shopify (shopper impact)
- **Feature:** `enqueueShopifyPush` / `pushOrderToShopify` (`lib/shopify-push.js:215-342`), draft input `buildDraftOrderInput` (`84-158`).
- **Who:** server; the shopper sees its effect in Shopify's confirmation email and in tracking on the status page.
- **What it does:** a durable job plus an immediate attempt; creates a Shopify draft order from the immutable snapshot (lines by variant id, gift lines 100% off, one order-level fixed discount = offers + prepaid discount, custom shipping line with the engine's label, note and attributes with Razorpay refs, tag = our order id) and completes it with `paymentPending` true for COD and false for online (Shopify marks it PAID). Retries with backoff, adopts an existing order/draft by tag after a crash, dead-letters after 5 attempts with one alert. A market order goes in base money with `charged_currency`/`charged_total` attributes.
- **Backend:** Shopify Admin GraphQL `draftOrderCreate`, `draftOrderComplete`, `orders`/`draftOrders` search; `orders.status` `syncing_shopify → synced | sync_failed`, `shopify_order_id`.
- **Where it is controlled from:** Shopify connection (platform/admin), `SHOPIFY_SYNC_MAX_ATTEMPTS`; admin "Push to Shopify".
- **States and failure handling:** Shopify's total must equal the captured total to the minor unit; a mismatch fails the sync, records the Shopify id and alerts — but the Shopify order already exists (and is PAID for online orders) at Shopify's total. Lines are priced by Shopify at **Shopify's current variant price** and **Shopify's tax settings**, not at the snapshot's unit prices (only quantities are sent), so a price change in Shopify after the last sync, or tax-exclusive Shopify pricing, produces a mismatch (D3, D5).
- **Proof:** `test:shopify-push` (13 checks, injected transport), `test:payment-recovery` push cases. Real Shopify pushes were proven on `beastlife-dev` in the single-store build (`docs/orders.md:210-221`).
- **Status:** Working. Verified: suite.
- **Gaps:** send unit prices (custom line prices or per-line discounts) so Shopify cannot re-price; `taxExempt`/tax lines; a shopper-facing message when an order is stuck unsynced.

### B45 Stock and oversell handling
- **Feature:** availability flag from the catalog sync; notices in the drawer; oversell flag after the Shopify push (`lib/shopify-push.js:267-283`).
- **Who:** anonymous or signed-in shopper.
- **What it does:** the cart shows "just went out of stock — remove it or check back later" for unavailable lines (`lib/cart.js:278-285`, `CartDrawer.js:332-333`). Nothing else stops the purchase: add (except `add_many` with `requireAvailable`), checkout review, COD and Razorpay creation and `createOrder` never check stock; Shopify draft orders complete past zero; the push then logs `oversell_flagged` and alerts the founder.
- **Backend:** `variants.available` (Shopify sync); Shopify `inventoryQuantity` on the first 20 lines of the created order only (`lib/shopify-push.js:164-165`).
- **Where it is controlled from:** Shopify inventory; catalog sync frequency.
- **States and failure handling:** sold-out item paid online → the shopper is charged, the founder gets an alert and must refund or backorder manually.
- **Proof:** `test:commerce` ("unavailable line surfaces a notice"), `test:shopify-push` (oversell flag).
- **Status:** Partial (warn-only, by design "Inventory v1"). Verified: suite.
- **Gaps:** block or remove sold-out lines at checkout, quantity limits by stock, inventory reservation during payment, real-time stock check against Shopify before minting a payment, backorder/pre-order flag, low-stock messaging.

### B46 Taxes and GST
- **Feature:** none.
- **Who:** —
- **What it does:** no tax is computed, shown or stored anywhere in the cart, checkout, order rows or snapshot (no `tax`/`gst` field in `lib/cart.js`, `lib/orders.js`, `lib/checkout/**`, `app/api/checkout`). Prices are treated as final. Shopify applies its own tax rules when the draft completes (B44).
- **Backend:** —
- **Where it is controlled from:** nowhere in Storeasy.
- **States and failure handling:** if the Shopify shop adds tax on top, the Shopify order total differs from what was charged and the sync is flagged.
- **Proof:** none.
- **Status:** Stub (absent). Verified: code-read.
- **Gaps:** "inclusive of all taxes" statement, GST breakup per line (CGST/SGST/IGST by place of supply), HSN codes, GSTIN capture for B2B invoices, GST tax invoice PDF, tax-exclusive pricing support, international tax/VAT.

### B47 Rounding and currency minor units
- **Feature:** `lib/money.js` (exponent table, `toMinor`, `roundMoney`, `sameAmount`, `allocateProportional`).
- **Who:** server and client.
- **What it does:** every provider comparison is in integer minor units (INR paise, JPY whole yen, KWD 3 decimals): the Razorpay amount (`route:299,599`), the webhook check (`webhook/route.js:87-90`), the Shopify reconcile, the confirm-the-total. Base-market offers round discounts to whole rupees (`Math.round`); market runs round to the currency's minor unit; the prepaid percent rounds down to whole units; market prices round by the founder's rule (exact / whole / x.99) and never below one minor unit.
- **Backend:** —
- **Where it is controlled from:** Settings → Markets (rounding rule).
- **States and failure handling:** `lib/orders.js:98` keeps its own `sameAmount` with a 0.005 epsilon (2-decimal assumption) for the dedup total check, separate from `lib/money.js` — harmless for INR/USD, inexact for 0- or 3-decimal currencies. Shipping amounts are not rounded (`lib/shipping.js:66`) but are founder-entered numbers.
- **Proof:** `test:markets` (conversion and rounding in 2- and 0-decimal currencies, random carts), `test:cod-checkout`.
- **Status:** Working. Verified: suite.
- **Gaps:** —

### B48 Unpaid (`pending_payment`) orders and cancellation
- **Feature:** the order state machine (`lib/orders.js:49-61`).
- **Who:** shopper who opened the Razorpay window and did not pay.
- **What it does:** the order stays `pending_payment` indefinitely; the same key reopens the same Razorpay order; a new key (cart edit, reload, COD switch) makes a new order. Only renewal attempts are ever auto-cancelled (`lib/subscriptions/renewal.js:65-90`). Admin can cancel (`lib/order-cancel.js`); a captured payment on a cancelled order is flagged for refund.
- **Backend:** `orders`, `order_events`.
- **Where it is controlled from:** admin Orders (cancel).
- **States and failure handling:** no sweep cancels abandoned unpaid orders (`docs/orders.md:224` lists it as open); they appear in admin as "Pending payment".
- **Proof:** `test:orders` (cancel transitions).
- **Status:** Partial. Verified: suite.
- **Gaps:** expiry sweep for unpaid orders (with a Razorpay state check), "complete your payment" email/WhatsApp, shopper-side cancel.

### B49 Rate limiting and abuse controls on the money path
- **Feature:** `rateLimitAsync` (`lib/rate-limit.js:76-118`), `sameOrigin` (`lib/origin-check.js:41-63`), COD OTP caps (B28).
- **Who:** anonymous shopper.
- **What it does:** per IP per store: cart 60/min, checkout 10/min (places, verify), quote 60/min, OTP send 10/15 min, pincode 30/min, market 30/min. Upstash Redis when configured, else per-instance memory (fail-open to memory on Redis errors). Cross-origin POSTs refused.
- **Backend:** Upstash REST (optional).
- **Where it is controlled from:** env `RATE_LIMIT_<NAME>`, `RATE_LIMIT_DISABLED`, Upstash env.
- **States and failure handling:** 429 "Too many requests" with Retry-After; the client treats 429 on verify as retryable.
- **Proof:** `test:hardening` (limiter), `test:cod-checkout` (OTP caps), `test:security`.
- **Status:** Partial (without Upstash each serverless instance has its own budget; Upstash is optional and not confirmed in production). Verified: suite.
- **Gaps:** bot protection on checkout (Turnstile/hCaptcha), device fingerprinting, COD velocity per phone/address, order-value anomaly checks, blocklists, payment fraud signals (Razorpay risk), coupon brute-force lockout.

### B50 Checkout analytics events
- **Feature:** `begin_checkout` (once per visit, `CheckoutFlow.js:87-99`), `add_payment_info` (once per attempt, event id from the idempotency key, `placeOrder.js:54-62`), `purchase` (browser on the confirmation page + server copy from effects, same event id).
- **Who:** anonymous or signed-in shopper (consent-gated by the store's tracking settings).
- **What it does:** feeds the store's analytics and ad pixels.
- **Backend:** `lib/track/client`, `enqueuePurchaseAndForward` (`lib/events.js`).
- **Where it is controlled from:** admin Settings → Tracking.
- **States and failure handling:** `purchase` is skipped while an online payment is still confirming.
- **Proof:** event suites outside this area (`test:marketing`, tracking tests).
- **Status:** Working. Verified: code-read.
- **Gaps:** no `add_shipping_info` step event, no checkout-step funnel report for the founder.

---

### Outside services: real or stubbed

| Service | Where | Called for real? |
|---|---|---|
| Razorpay Orders API (`/v1/orders`) | B33 | In suites: a local fetch stub (`scripts/test-cod-checkout.js:165-170`). Drills never press Pay. Real test-mode calls only in the 2026-07 single-store build (`docs/orders.md:192-221`). Not re-proven per store. |
| Razorpay hosted checkout + signature | B34, B35 | Signatures computed locally in suites; the modal is never opened by automation. |
| Razorpay webhook | B37 | Crafted signed deliveries in suites; one real test-mode delivery on the old production (`docs/orders.md:203-209`). |
| Razorpay order/payments read | B15 (renewals only) | Stubbed in `test:subscriptions`. |
| SMS (COD code) | B28 | Stub only; no production provider exists (`lib/messaging/sms.js:3-6`). |
| Email (COD code) | B28 | `notify` → Resend when `RESEND_API_KEY` is set; drills read the `notifications` row. |
| Shopify Admin GraphQL (order push, projection) | B42, B44 | Injected transport in suites; real pushes to `beastlife-dev` in the single-store build. |
| Shiprocket courier estimate | B20 | Stubbed seam (`estimateDeps`) in suites. |
| WhatsApp (Meta) | B16, B22 | Stub outside production; Meta provider not exercised here. |
| Upstash Redis (rate limits) | B49 | Optional; suites use memory. |

### UI with no working backend (or saying more than the backend does)

- Confirmation page: "A confirmation was sent to {email}." Storeasy sends no order email; it depends on Shopify's native email after a successful push (`checkout/confirmation/[orderId]/page.js:70`, `lib/admin/settings.js:53`).
- COD code by SMS: the dialog and settings support SMS, but production has no SMS provider; settings refuse SMS there, so in production only the email channel can be chosen (`lib/admin/settings.js:337`).
- "Pay online · card / UPI / netbanking" is fixed text; the methods actually offered are whatever the merchant enabled in Razorpay.
- "Couriers don't reach this PIN code yet" appears only when the Shiprocket plugin is installed and chosen; otherwise serviceability is never checked.
- The confirmation page's "Confirming your payment" state never refreshes or offers a retry; the status page shows "pending" with no pay action.
- `checkout_mode: "shopify"` is reserved and simply closes checkout (`lib/commerce/adapter.js:12-14,58-61`); the admin cannot select it.
- Drawer comment "try BEAST10, FLAT200, SOLO25" (`CartDrawer.js:344`) is a leftover BeastLife reference in code only; nothing renders it.

### Possible defects, ranked by money risk

Each is from reading code; none was run.

1. **D1 — A paid order can stay unpaid forever when the store has no working webhook.** The webhook is the only recovery for a shopper who pays and closes the tab before `razorpay_verify` reaches the server. Settings accept a Razorpay key without a webhook secret (`lib/admin/settings.js:305-311`; only `has_webhook_secret` is displayed), the webhook answers 503 without one (`webhook/route.js:33-34`), and nothing polls Razorpay for `pending_payment` orders (`payment_confirm` is queued only when verify itself fails, `lib/payment-settle.js:115-119`). Result: money captured, order never marked paid, never pushed to Shopify, never shipped. The same happens when a merchant shares one Razorpay account across two stores (the webhook URL points at one host; the other store's captures are "unknown_order", `webhook/route.js:74-80`).
2. **D2 — A dismissed payment window can lead to two orders and two charges.** After `ondismiss` (`placeOrder.js:152`) the `pending_payment` order and its Razorpay order stay open. Switching to COD under the same key answers 409, the client rotates the key and places a COD order (`placeOrder.js:83-86`, `route:471`); editing the cart or reloading also mints a new key and a new Razorpay order. A UPI collect request approved late, or a second tab, can still capture the first Razorpay order, which the webhook then marks paid and pushes (`markOrderPaid` accepts `pending_payment → paid`). Renewals guard exactly this by asking Razorpay before replacing an attempt (`lib/subscriptions/renewal.js:65-90`); ordinary carts do not.
3. **D3 — Shopify re-prices the order.** The draft sends only variant ids and quantities (`lib/shopify-push.js:98-110`), so Shopify prices each line at its own current variant price. If the price changed in Shopify after Storeasy's last catalog sync (or a market's base run differs), Shopify creates and completes the order at a different total — marked PAID for online orders — and Storeasy flags `RECONCILE_MISMATCH` and alerts, but the Shopify order already exists with the wrong amount (`lib/shopify-push.js:247-264`). Retries adopt the same wrong order until dead-letter.
4. **D4 — Sold-out items are charged.** No stock check on add, review, COD placement, Razorpay creation or `createOrder` (`lib/cart.js:407-437`, `lib/orders.js:153-346`); unavailable lines are still priced and count toward gifts and coupon minimums (`lib/cart.js:278-292`). The founder learns about it only from the post-push oversell alert.
5. **D5 — Taxes are left to Shopify.** No tax in Storeasy (B46). A Shopify shop with tax-exclusive pricing adds tax when the draft completes: Shopify shows a PAID total higher than what Razorpay captured; the sync is flagged as a mismatch (same path as D3).
6. **D6 — Non-integer and unbounded quantities are accepted by the API.** `setItemQty` uses `Number(q) || 0` and `addItem` `Math.max(1, Number(q) || 1)` with no integer check or cap (`lib/cart.js:408,499`); SQLite keeps 1.5 in the INTEGER column. A crafted request can produce a cart charged for 1.5 units (Razorpay mints it), after which the Shopify push fails on a non-integer quantity and dead-letters with the money taken. Unbounded quantities also let an anonymous shopper place an absurd COD order with no OTP (the default) that goes straight to Shopify.
7. **D7 — A free gift whose variant is missing from Shopify breaks the push after payment.** The validator checks only the GID format (`lib/offers/validate.js:46-47`); a gift not in the catalog keeps its stored title (`lib/cart.js:359`) and goes to Shopify as a line (`lib/shopify-push.js:100-110`); `draftOrderCreate` errors → sync fails → dead-letter after the shopper paid.
8. **D8 — Webhook amount or currency mismatch is never resolved.** The payment is left captured, the order unpaid, the receipt dead-lettered, and no refund or shopper message follows (`webhook/route.js:90-96`).
9. **D9 — Rate limits are per serverless instance unless Upstash is configured** (`lib/rate-limit.js:84`), and there is no bot or fraud control, so COD order spam and coupon guessing are bounded only loosely.
10. **D10 — Dedup total compare uses a 2-decimal epsilon** (`lib/orders.js:98`) instead of `lib/money.js sameAmount`; inexact for 0- or 3-decimal currencies (only JPY is chargeable today).
11. **D11 — Confirmation and status pages omit the prepaid discount**, so the shown lines do not add up to the total for prepaid orders (`checkout/confirmation/[orderId]/page.js:95-122`; status page totals `177-182`).
12. **D12 — Shopper-facing errors collapse to a generic sentence** for `POSTAL_INVALID`, `COUNTRY_UNAVAILABLE`, `STORE_CLOSED` and "Online payment isn't available for this country right now." (not on the pass-through list, `lib/shopper-errors.js:21-27`), so the shopper cannot tell what to fix.
13. **D13 — `razorpay_verify` returns raw internal error text** (invalid transition, the existing payment id) in its 400 body (`lib/payment-settle.js:106`); the client does not display it, but it is in the response.
14. **D14 — Order links are signed with the Razorpay key secret when a store has no link secret** (`lib/orders.js:533`): one secret serves two purposes.
15. **D15 — The confirmation email claim and the 30-day link expiry** (`lib/orders.js:526`) leave guests without a working status link before many returns windows close.

### Enterprise D2C checkout gaps (summary)

| Area | State here |
|---|---|
| Guest vs account checkout | Guest by default; sign-in optional (saved addresses) and required for subscriptions. No guest-to-account conversion after purchase. |
| Address autocomplete | India PIN → city/state only. No street autocomplete, no address verification. |
| GST invoice, GSTIN capture, tax lines | Absent (B46). |
| Multiple payment providers | Razorpay only. |
| UPI intent, saved methods | Only inside the Razorpay modal. |
| EMI, pay-later, wallets | Only whatever the merchant's Razorpay account enables; nothing surfaced on the page. |
| Gift cards, store credit | Absent. |
| Partial COD (advance) | Absent. |
| Order notes, gift wrap, gift message | Absent. |
| Delivery date choice, multiple shipping options | Absent (one flat rate; COD fee). |
| International duties | Absent (fixed-rate markets, no duties). |
| Abandoned checkout recovery | WhatsApp reminder only, opt-in only; no email/SMS; unpaid online orders never chased. |
| Express checkout | Absent (no one-tap, no Magic Checkout/GoKwik-style prefilled phone login). |
| Order edit after placing | Absent for shoppers; admin cancel only. |
| Fraud and risk checks | COD OTP (email in production) and caps; no risk scoring, velocity, blocklists. |
| Rate limiting | Present; per instance without Upstash. |
| Inventory | Warn-only; no reservation, no block. |
| Payment reconciliation | Webhook + verify; no polling of Razorpay for stuck orders; no refund automation. |

Records: B1–B50.


---

## C. Account and after the sale

The shopper's account, the order pages a shopper reaches after paying, tracking, returns, reviews, the contact and newsletter forms, consent and every message a shopper receives. Traced from code on 2026-12-16 at commit `d6a58e9f` (version 1.2.2). Paths are relative to the repo root. **Nothing here was run.** "Verified: suite" means a named suite exercises the feature; I did not execute it. Record template and status words: `docs/atlas/README.md`.

The marketing-host pages a prospect sees (`/`, `/pricing`, `/signup`, `/contact` as the lead form, `/templates`, `/customers`, `/integrations`, `/trust`, `/verticals/*`, `/legal/*`) are not repeated here. They are in `docs/atlas/platform.md` section 9 (leads in 9.1). Their files are `app/(storefront)/{page,pricing,templates,customers,integrations,trust,verticals,legal}` and `app/api/leads/route.js`. `/api/track` is the analytics collector and belongs to the storefront-analytics section, not this one.

Contents: [Facts](#facts-that-apply-everywhere) · C1-C3 Sign-in · C4-C9 The account · C10-C11 Subscriptions · C12-C13 Wishlist · C14-C18 Order status and tracking · C19-C23 WhatsApp · C24-C25 Returns, cancellation, refunds · C26-C29 Reviews · C30-C37 Forms, consent, email, pointers · [Messages](#every-message-a-shopper-can-receive) · [Paths](#every-page-and-route-in-this-area) · [No backend](#ui-with-no-working-backend-or-backend-with-no-ui) · [Gaps](#biggest-gaps-ranked) · [Defects](#possible-defects)

---

## Facts that apply everywhere

- **Three ways a shopper is proved, and no others.** (1) The `_customer` cookie: `customerFromToken` (`lib/customers.js:171`) hashes the cookie value with the store's own secret and looks it up in `customer_sessions`; revoked or expired gives null. (2) A signed link: the order link `verifyOrderStatusToken` (`lib/orders.js:584`), the review link `verifyInviteToken` (`lib/reviews/tokens.js:62`), the review opt-out `verifyOptOutToken` (`tokens.js:92`), the WhatsApp stop and cart tokens (`lib/messaging/consent.js:189`). (3) The cart cookie, for the checkout WhatsApp boxes. No shopper route takes a customer id or an order id from the body as proof. `test:shopper-reads` fails if one does.
- **Every account read filters on the caller's own id in the WHERE clause**: `customerOrder` (`lib/customers.js:221`), `listAddresses` (`lib/addresses.js:65`), `ownRow` (`addresses.js:83`), `ownSubscription` (`lib/subscriptions/store.js`), `returnForOrder` (`lib/returns.js:81`). Another shopper's id answers 404, the same as a missing one.
- **One database per store.** Accounts, sessions, codes, addresses and wishlists live in the store's own database, so the same email on two stores is two people (`lib/customers.js:1-10`).
- **Signing secret.** Codes, sessions and order links are keyed by the store's `order_link_secret` (else `ORDER_LINK_SECRET`, else the Razorpay secret for order links). In production a store with none signs nothing and refuses sign-in (`customers.js:37-41`, `orders.js:532-536`). Rotating secrets (operator action) signs every shopper out and kills every old link and code.
- **Mail.** Everything goes through `notify()` (`lib/notifications.js:26`): a durable `notifications` row first, then the `send_notification` job, then `sendMail()` (`lib/mail.js:27`) over Resend. Plain text only, no HTML, no unsubscribe footer, no reply-to. The sender name is the store's name on the platform's one verified address (`storeSender`, `mail.js:17`). Needs `RESEND_API_KEY` and `MAIL_FROM`. In production without a key, nothing is sent and the row says failed.
- **Rate limits** are per IP and store. `rateLimitAsync` uses Upstash when configured and falls back to per-instance memory; plain `rateLimit` (contact, reviews, wishlist) is memory only (`lib/rate-limit.js:54-77`). The client address is the first `x-forwarded-for` entry (`rate-limit.js:28`).
- **Same-origin check** (`sameOrigin`) is on every account, messaging, subscriptions and review POST. The contact form and the wishlist resolver have none.
- **Which tests cover the least-trusted callers.** `scripts/test-shopper-reads.js` calls the real routes and pages as anonymous, shopper A (positive control), shopper B holding A's ids, B with a forged, revoked or expired cookie, and A's cookies on store B's host, and searches every answer for A's canaries. `test:addresses`, `test:subscriptions`, `test:whatsapp`, `test:reviews`, `test:shiprocket` each repeat that for their own reads.
- **Env-gated parts:** mail (`RESEND_API_KEY`, `MAIL_FROM`), WhatsApp (`WHATSAPP_PROVIDER=meta` plus the app's phone number id, access token, app secret; the stub never runs in production, `lib/messaging/whatsapp.js:156-160`), SMS (stub only; there is no real provider, `lib/messaging/sms.js:29`), Shiprocket (plugin installed and enabled with a webhook key), order-link lifetime (`ORDER_LINK_TTL_DAYS`, default 30).

---

## Sign-in

### C1. Sign-in: request a code
- **Feature:** `/account` when signed out; form `components/account/AccountAuth.js`; `POST /api/account {action:"request_otp"}`.
- **Who:** anyone. No identity is checked: a code goes to whatever email is typed. The answer is identical whether or not an account exists (`app/api/account/route.js:62-77`).
- **What it does:** the shopper types an email and presses "Email me a code". A 6-digit code is mailed. The screen moves to the code box. "Different email / resend" goes back to the email box.
- **Backend:** `app/api/account/route.js:62`; `requestOtp` (`lib/customers.js:71`); table `customer_otps` (hashed code, 10-minute expiry, attempt counter); `notify({type:"customer_otp"})` (`customers.js:104`); the job runs straight after the answer through `runDueJobs` (`route.js:71`). Limits: 5 requests per 15 minutes per IP (`route.js:63`); at most 3 unconsumed codes per email per hour (`customers.js:20,88`); a hidden `website` field is a honeypot (`route.js:65`). Over the cap the answer is the same "sent" and nothing is mailed.
- **Where it is controlled from:** nothing per store. Needs the store's link secret and mail. Operator "rotate secrets" kills outstanding codes.
- **States:** busy ("Sending…"); invalid email 422 "That email doesn't look right."; 429 "Too many attempts — give it a few minutes."; store without a secret: "Sign-in isn't available for this store right now."; honeypot and cap answer "sent" with no mail (the shopper waits for a mail that never comes).
- **Proof:** `test:customers` (OTP lifecycle, resend caps, no code without a secret), `test:shopper-reads` (no "too many codes" oracle, no code in production without a secret). No drill covers sign-in except `drill:plugins` stage-subscriptions, which signs in through the API.
- **Status:** Working. Verified: suite.
- **Gaps:** email is the only way in. No password, passkey, social login or phone OTP. Sign-in is by email only even though COD shoppers are phone-first. The code mail is plain text with no store branding and no link to click (a magic link would beat typing six digits on a phone). A capped or honeypot request looks like success.

### C2. Sign-in: check the code, create the session, claim orders
- **Feature:** the code box on `/account`; `POST /api/account {action:"verify"}`; redirect to `returnTo` (`safeReturnPath`, `customers.js:58`: same-origin paths only, never `/api/`).
- **Who:** anyone holding the latest unexpired code mailed to that email (`customers.js:116-165`).
- **What it does:** a correct code creates the account if the email is new, stamps `last_login_at`, sets the `_customer` cookie (httpOnly, sameSite lax, secure in production, 30 days, `route.js:31`), and **claims every past order whose email matches and that has no customer yet** (`customers.js:151-156`). Past guest orders then appear in the account.
- **Backend:** `verifyOtp`; tables `customer_otps` (attempts counted by one conditional UPDATE, 5 per code, `customers.js:130-136`; constant-time compare), `customers`, `orders.customer_id`, `customer_sessions` (SHA-256 of the token, not the token). Limit: 10 verifies per 15 minutes per IP (`route.js:79`).
- **Where it is controlled from:** nothing.
- **States:** errors in plain words: "No active code — request a new one.", "That code expired — request a new one.", "Too many wrong attempts — request a new code.", "That code isn't right — check the email and try again." The "claimed orders" count is returned but the screen does not show it (`AccountAuth.js:75` prints an empty string).
- **Proof:** `test:customers` (hashing, expiry, attempt cap, claiming, cross-store isolation); `test:shopper-reads` (OTP attempts counted atomically; forged, revoked and expired cookies read nothing).
- **Status:** Working. Verified: suite.
- **Gaps:** no "remember this device" choice and no sliding session (a fixed 30 days). No list of devices and no "sign out everywhere". No new-device alert. No lockout notice mail. Consumed codes and expired sessions are never purged (only privacy erase deletes them).

### C3. Sign out
- **Feature:** "Sign out" in the Profile card (`components/account/ProfileForm.js:30`); `POST /api/account {action:"logout"}`.
- **Who:** the cookie holder. Works signed out too (a no-op).
- **What it does:** revokes this one session (`revoked_at`, `customers.js:183`), clears the cookie, goes to `/`.
- **Backend:** `revokeCustomerSession`; table `customer_sessions`.
- **Where it is controlled from:** operator "rotate secrets" signs everyone out.
- **States:** none shown; the page refreshes.
- **Proof:** `test:customers` (revocable sessions).
- **Status:** Working. Verified: suite.
- **Gaps:** other devices stay signed in. No inactivity timeout. The cart cookie and the wishlist in the browser survive sign-out.

---

## The account

### C4. Account home and order list
- **Feature:** `/account` when signed in (`app/(storefront)/account/page.js`). Linked from the header and the mobile drawer.
- **Who:** signed-in shopper (`page.js:41`). A signed-out visitor gets the sign-in form (`page.js:46`). Data is read straight from the lib with the cookie, not through the API.
- **What it does:** a greeting ("Hi, <first name>"), then Orders (latest 25: id, item titles, a status badge, total, date; each row opens the order), Subscriptions (C10), Addresses (C7), Profile (C8) and WhatsApp messages (C21). The badge shows "shipped" or "partly shipped" from the fulfilment state, else the order's own state (`page.js:18-35`).
- **Backend:** `customerFromToken`, `customerOrders` (`customers.js:201`, `limit 25`, hard cap 100), `listAddresses`; tables `orders`, `customer_addresses`. `GET /api/account?view=orders` returns the same list.
- **Where it is controlled from:** nothing. No merchant can edit the page.
- **States:** empty ("No orders on this account yet — anything you buy with <email> lands here after sign-in", with a link to shop); a database error while reading shows the sign-in form (the page's read swallows errors into "signed out"); the page is `noindex`.
- **Proof:** `test:shopper-reads` (page run as anonymous, A, B), `test:customers`.
- **Status:** Working. Verified: suite.
- **Gaps:** no order search, filter or pagination: the 26th order is unreachable. No order history export. No invoice or GST bill download. No wishlist link on the page (it is only in the header). No loyalty points, store credit, gift card balance or referral code. No notification preferences centre except the WhatsApp card. No "delete my account". No way to change the email. A signed-in shopper cannot see their returns list or reviews in one place.

### C5. Account order detail
- **Feature:** `/account/orders/[orderId]` (`app/(storefront)/account/orders/[orderId]/page.js`).
- **Who:** signed-in owner of the order. `customerOrder(customer.id, orderId)` filters on `customer_id` (`page.js:36`, `customers.js:221`). Signed out redirects to `/account?return=...`. Someone else's id and a missing id are both a plain 404 (`page.js:47-48`).
- **What it does:** shows placed time, "Cash on delivery" or "Paid online", the delivery estimate ("Expected by ..." until shipped and until the date passes), every line with its total, subtotal, discounts, shipping, total, refunded amount, "Charged in <currency>" for a market order, the Shipment card (courier, AWB, a "Track" link, last update date), plugin blocks (the Tracking timeline, Review links), a Reorder panel (C6) and the return box (C24).
- **Backend:** tables `orders`, `order_fulfillments`, `order_refunds`, `return_requests`; `returnForOrder`, `returnEligibility`, `PluginSlot name="storefront.order.status"`. Fulfilment and refunds are mirrors of Shopify built by `lib/order-projection.js`.
- **Where it is controlled from:** support email and phone are not shown here. The estimate comes from the store's shipping settings. Tracking and Review links need the Shiprocket and Reviews apps and their blocks switched on (Apps console). `returns_window_days` is a store config key (see C24).
- **States:** no shipment yet (card absent); estimate hidden after its date or when cancelled; no refund (line absent).
- **Proof:** `test:shopper-reads`, `test:customers`, `test:order-projection`, `test:shiprocket` (order block).
- **Status:** Working. Verified: suite.
- **Gaps:** no delivery address, no billing or payment method line (not even "Razorpay, card ending ..."), no invoice, no timeline of order events (the guest page has a four-step tracker; this page has none), no cancel button, no "change address", no contact-about-this-order button, no return by item, no exchange. The Track link is the raw Shopify URL, not shown on the store's own tracking page. Refund timing is not stated here (the guest page says "your bank may take a few days"). `tracking_url` is written into an `href` unchecked (`order-projection.js:91`).

### C6. Reorder with live revalidation
- **Feature:** "Reorder these items" on the account order detail (`components/account/ReorderPanel.js`); `GET /api/account?view=reorder&order=<id>`.
- **Who:** signed-in owner (`app/api/account/route.js:50`; `buildReorder` filters by customer id, `customers.js:230`).
- **What it does:** rebuilds the old order against today's catalog. Each line is labelled ok, price changed ("was ₹x, now ₹y"), sold out or no longer in the catalog. "Add N items at today's prices" adds the usable lines to the cart one by one and opens the cart drawer. The server re-prices on add.
- **Backend:** `buildReorder` reads `orders`, `variants`, `products`; the client calls the cart context `addItem`.
- **Where it is controlled from:** nothing.
- **States:** idle, loading ("Checking today's prices and stock…"), ready, adding, done ("Added"), error with the server's words; "Nothing from this order is available right now."
- **Proof:** `test:customers` (reorder revalidation matrix).
- **Status:** Working. Verified: suite.
- **Gaps:** price shown is the base catalog price, not the market price or an offer price; no quantity edit; no one-click "buy again" straight to checkout; subscription and bundle lines are rebuilt as plain one-time lines; reorder is not offered on the guest status page or in the WhatsApp message.

### C7. Saved addresses
- **Feature:** the "Addresses" card on `/account` (`components/account/AddressBook.js`, `AddressForm.js`); `GET /api/account?view=addresses`; POST actions `address_save`, `address_delete`, `address_default`. Also used at checkout (`components/checkout/SavedAddressPicker.js`).
- **Who:** signed-in shopper, own rows only. Signed out: 401 with no data (`route.js:44`). Another shopper's id: 404 `address not found`, same body as a missing one (`route.js:126,130`).
- **What it does:** add, edit, make default, delete (after a confirm; past orders keep their own copy). At most 10 (`addresses.js:13`). The first address becomes the default. A duplicate (same name, phone, lines, city, state, PIN, country, ignoring case) is not added twice. At checkout the shopper picks a saved address or ticks "Save this address to my account"; an order marks the matching address `last_used_at` (`markOrderAddressUsed`, `addresses.js:197`).
- **Backend:** `lib/addresses.js` (`validateAddress` :42, `saveAddress` :112, `setDefaultAddress` :165, `deleteAddress` :174); table `customer_addresses` with a unique `(customer_id, address_key)` index; the cap and the duplicate check are inside the one INSERT, so parallel saves cannot pass them together. Write limit 30 per 10 minutes (`route.js:122`).
- **Where it is controlled from:** nothing. The merchant console has no reader of this table; `test:addresses` fails if any admin, operator or app route imports one.
- **States:** empty ("No saved addresses yet..."); at the cap (message and the form is refused: "You can save up to 10 addresses"); duplicate edit: "You already have this address saved."; validation: "Fill in your name, phone, address, city, state and PIN code."; 429.
- **Proof:** `test:addresses` (about 100 checks: roles, ownership, cap, one default, delete, privacy erase), `drill:checkout` stage-addresses.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no address-book lookup by PIN (city and state are typed, although `lib/pincode` exists for checkout), no per-address delivery notes, no phone verification, and a plain input for the country code (the form has no country list). No GST number for business addresses. India-only phone rules.

### C8. Profile: name and phone
- **Feature:** the "Profile" card (`components/account/ProfileForm.js`); `POST /api/account {action:"profile"}`.
- **Who:** signed-in shopper, own record (`route.js:133`).
- **What it does:** edits name (120 characters) and phone (20 characters). Email is shown, not editable.
- **Backend:** `updateCustomerProfile` (`customers.js:189`); table `customers`.
- **Where it is controlled from:** nothing.
- **States:** "Saved." or the server's error; busy.
- **Proof:** `test:customers` (profile validation).
- **Status:** Working. Verified: suite.
- **Gaps:** the phone has no format check and is unverified, yet it is the default phone for WhatsApp consent (C21) and is used in a privacy erase. No email change, no marketing preferences here, no date of birth or gender fields, no "delete my account" or "download my data".

### C9. Account entry points and return-to links
- **Feature:** the account icon in the header (`components/Header.js:93`) and the mobile drawer (`HeaderMobileDrawer.js:105`); the "sign in" prompt at checkout (`components/checkout/SavedAddressPicker.js`, signed-out state links to sign-in and returns to checkout); `/account?return=<path>` after sign-in.
- **Who:** anyone. `safeReturnPath` keeps the redirect on this store (`lib/customers.js:58`); `/account/orders/<id>` redirects a signed-out visitor to sign in and back (`account/orders/[orderId]/page.js:47`).
- **What it does:** one icon for sign-in and account. Guest checkout is untouched; the account is optional.
- **Backend:** none beyond C1-C2.
- **Where it is controlled from:** the header and footer menus are CMS content; nothing can hide the account icon.
- **States:** the icon looks the same signed in or out (no name, no "signed in" dot).
- **Proof:** `test:customers` (safe return paths); `test:shopper-reads` (page redirect).
- **Status:** Working. Verified: suite.
- **Gaps:** no "Track my order" entry for a guest (no lookup by order id and email); the footer has no account, order-tracking or returns link unless the merchant adds them to the menu; no post-purchase "create your account" prompt on the confirmation page.

---

## Subscriptions

### C10. Subscriptions in the account
- **Feature:** the "Subscriptions" section on `/account` (`components/account/SubscriptionList.js`); `GET /api/account/subscriptions`, `GET ?swap=<id>`, `POST /api/account/subscriptions`.
- **Who:** signed-in shopper, own subscriptions only. Signed out: 401, no data. Another shopper's id: 404 and the row is unchanged (`app/api/account/subscriptions/route.js:54-113`, `lib/subscriptions/actions.js:130`).
- **What it does:** each subscription shows product, variant, quantity, interval, status, next due date and "Next delivery ₹X (price today; confirmed at checkout)". Actions: **Pay for this delivery** (when due), **Skip next**, **Pause** (until a date within a year, or until resumed) and **Resume**, **Swap** (another variant of the product, or an eligible product, from the next delivery at today's price with the locked discount percent), **Change** interval (the store's list) or quantity (1 to 10), **Cancel** (behind a confirm). Nothing is charged automatically: "Pay" starts a renewal cart and sends the shopper to the normal checkout (`route.js:108-125`); the order is placed under the cycle's own key so a cycle can have one order.
- **Backend:** `lib/subscriptions/{actions,store,renewal,pricing}.js`; tables `subscriptions`, `subscription_cycles`, `orders`, `carts`; each change is one conditional UPDATE naming the state it leaves, so a double press changes once (`actions.js:25-29`). Writes limited to 30 per 10 minutes. A subscription is created from a placed order's subscribed line by `createSubscriptionsFor` (`store.js`).
- **Where it is controlled from:** Apps → Subscriptions (plugin on or off, intervals 14/30/45/60/90, discount percent up to 30, eligible tags, reminder days, grace days, `lib/subscriptions/pricing.js:17-30`); the console Subscriptions page (staff and up can pause or cancel for a customer with a reason, audited; support reads with customer details hidden, `app/api/admin/subscriptions/route.js`); `ff_plugin-subscriptions` kill switch. Plugin off: the section hides; actions answer "Subscriptions are turned off for this store right now. You can still cancel."
- **States:** the section renders nothing when the shopper has none or the call fails; a changed-meanwhile conflict says "Reload and try again"; sold-out product on swap; product gone ("This product isn't in the store any more. Swap it or cancel."); cancelled rows stay listed.
- **Proof:** `test:subscriptions` (about 240 checks: engine, checkout, account ownership, races, sweep, console, privacy erase, 1,000 random carts); `drill:plugins` stage-subscriptions.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** **no automatic charge** (each delivery needs the shopper to come back and pay; there is no card on file, no mandate, no Razorpay subscription). No change of delivery address or payment method. No billing history or "past deliveries" list. No confirmation email for skip, pause, resume, swap or cancel. No cancel-reason survey, no win-back offer, no "skip until" date for one delivery. Cancel is available at once with no minimum term. Reminders go out by email only (C11), not WhatsApp.

### C11. Subscription reminders, misses and automatic pause
- **Feature:** the subscriptions sweep (`lib/plugins/first-party/subscriptions/sweep.js:84`), run every 10-minute window by the job tick (`app/api/jobs/tick/route.js`) while the plugin is enabled.
- **Who:** the system, for each active subscription.
- **What it does:** (1) a pause with an end date that has passed becomes active; (2) a delivery within the reminder window is marked due and the subscriber gets **one email** with the amount (the same figure the account and checkout show) and a link to `/account`, never a payment link; (3) a reminded delivery not paid within the grace days is marked missed and the next is scheduled; a second miss in a row pauses the subscription and emails "Your subscription is paused"; a delivery that fell due while the plugin was off is skipped forward without counting as a miss.
- **Backend:** tables `subscriptions`, `subscription_cycles`, `notifications`; `notify` types `subscription_reminder` (key `subrem:<sub>:<cycle>`) and `subscription_paused` (key `subpause:<sub>:<cycle>`); the email goes to `customers.email`.
- **Where it is controlled from:** Apps → Subscriptions (reminder days, grace days); `ff_plugin-subscriptions`.
- **States:** a customer with no email gets nothing (the reminder is skipped silently); mail not configured: row `failed`.
- **Proof:** `test:subscriptions` (sweep: due, one reminder, missed, two misses pause), `test:plugin-sweeps` (the sweep runner). All sweeps run only when the external job tick calls `/api/jobs/tick` (a GitHub Actions or QStash schedule, about every minute).
- **Status:** Working. Verified: suite.
- **Gaps:** email only, plain text, no unsubscribe or "manage" link beyond `/account`; no WhatsApp or SMS reminder; no dunning ladder (one reminder); no "your subscription was cancelled" mail; the reminder says "nothing is charged" so it cannot be a receipt.

---

## Wishlist

### C12. Wishlist: this browser
- **Feature:** `/wishlist` (`app/(storefront)/wishlist/page.js`, `components/WishlistPage.js`); the heart on product cards and pages (`components/WishlistButton.js`); `POST /api/wishlist`.
- **Who:** anyone. The list lives in this browser (local storage, per store origin). The endpoint only resolves handles to today's title, image, price and state, and stores nothing (`app/api/wishlist/route.js`).
- **What it does:** shows the saved products; sold-out and removed ones stay visible and labelled ("sold out right now", "no longer in the catalog"); remove. `lib/wishlist.js:22`.
- **Backend:** `resolveWishlist` -> `cardRows` (effective title and image); limit 30 per minute per IP (memory limiter, no origin check); the handle list is cleaned to 100 valid slugs.
- **Where it is controlled from:** nothing; the product's own availability decides the label.
- **States:** empty; resolving; a failed resolve.
- **Proof:** `test:shopper-reads` (route map), `test:effective-read`, `test:w6`.
- **Status:** Working. Verified: suite.
- **Gaps:** the page prints every price with a hard-coded rupee sign (`components/WishlistPage.js:12`), ignoring the currency and the shopper's market. No variant is remembered on the page. No back-in-stock or price-drop alert, no "add all to cart", no share link, no "move to cart" button.

### C13. Wishlist: account copy and the explicit merge
- **Feature:** the signed-in block on `/wishlist`; `GET /api/account?view=wishlist`; `POST /api/account {action:"wishlist_merge"|"wishlist_remove"}`.
- **Who:** signed-in shopper, own rows (`route.js:49,105-118`).
- **What it does:** when signed in, the page offers "Move these into your account so they follow you across devices?" The merge is the only bridge between device and account lists; nothing joins on its own. Duplicates are dropped by product handle. The account list can be removed item by item.
- **Backend:** `mergeWishlist`, `accountWishlist`, `removeWishlistItem` (`lib/wishlist.js:44-71`); table `customer_wishlists`; privacy erase deletes it. No write limit on merge or remove.
- **Where it is controlled from:** nothing.
- **States:** empty account list; merged count; error.
- **Proof:** `test:shopper-reads`, `test:w6`.
- **Status:** Working. Verified: suite.
- **Gaps:** the account wishlist is not linked from `/account`; the explicit merge adds a click that most stores would do on sign-in; no marketing use of the list (back-in-stock mail, "your wishlist item is on offer").

---

## Order status and tracking

### C14. Order status page (token link)
- **Feature:** `/orders/[orderId]?t=<token>` (`app/(storefront)/orders/[orderId]/page.js`). The link is handed to the shopper on the checkout confirmation page (`orderConfirmationPath`/`orderStatusPath`, `lib/orders.js:603-610`) and put in the WhatsApp placed and delivered messages (`lib/plugins/first-party/whatsapp/handlers.js:47`; the shipped one carries the courier link when it is https). There is **no email** carrying it (see C34).
- **Who:** anyone holding the link. Identity is the token only: `verifyOrderStatusToken(orderId, t)` (`page.js:51`, `lib/orders.js:584`): `2.<expiry>.<HMAC-SHA256, first 20 hex>` over `orderId|expiry` with the store's secret, constant-time compare, 30-day life (`ORDER_LINK_TTL_DAYS`), tied to one order and one store. Old bare 20-hex links work until 2027-01-31 (`orders.js:525`). A wrong, expired or other-store token is a 404 with no hint.
- **What it does:** a four-step tracker (Order placed, Payment confirmed, Being prepared, Shipped; COD counts as confirmed), a CANCELLED badge and a cancelled note with the support email, a Shipment card per parcel (courier, AWB as a link, "carrier status updated Xh ago", "cancelled" per parcel), a refund banner, plugin blocks (Tracking timeline, Review links), the lines with images and "Free gift", the total ("paid", "due on delivery", "pending"), support email and phone, "Continue shopping". It shows no name, email, phone or address.
- **Backend:** `getOrder` (`orders.js:629`), `getOrderProjection` and, after the response, `reconcileOrderProjection` for any order pushed to Shopify (`page.js:63`); tables `orders`, `order_items`, `order_events`, `order_fulfillments`, `order_refunds`; `siteSupport()`. `robots noindex`, `referrer: no-referrer`. The whole order row is handed to plugin blocks as context (`page.js:158`); the first-party blocks read only `ctx.id`.
- **Where it is controlled from:** Settings → store details (support email, phone); Apps (Shiprocket, Reviews blocks); operator rotate-secrets kills every link; `ORDER_LINK_TTL_DAYS` is an env var for the whole deployment, not per store.
- **States:** shipment "Preparing shipment" until an AWB exists; stale projection shows "updated 3d ago" instead of failing when Shopify is down; a store with no secret in production shows 404 for every link.
- **Proof:** `test:orders` (tokens, expiry, legacy cutover), `test:privacy` (expiring proofs), `test:shopper-reads` (page run with a forged, other-order and other-store token), `test:order-projection`, `test:copy`.
- **Status:** Working. Verified: suite.
- **Gaps:** the link dies after 30 days and nothing re-issues it; a shopper who lost the page has no "find my order" lookup by order id plus email or phone. No branded tracking page (no store logo, colours, banner or recommended products on the status page), no estimated-delivery date once shipped except the plugin block, no map or progress bar by scan, no "share tracking", no change address or cancel button, no invoice. The tracker's labels are fixed words, not editable by the store. Every view of a pushed order triggers a Shopify read in the background with no per-link rate limit.

### C15. Order link life: expiry and re-issue
- **Feature:** what happens to the link after 30 days, and where else a link comes from.
- **Who:** a guest with an old link; a signed-in shopper.
- **What it does:** an expired link is a 404 (`page.js:51`). A signed-in shopper reaches the same facts through `/account/orders/<id>` (C5), which needs no token. The checkout confirmation page re-mints a fresh link each time it renders (`confirmation/[orderId]/page.js:72`), but it is itself gated by the same token.
- **Backend:** `orderStatusToken` (`orders.js:567`) only mints at order creation, confirmation render and WhatsApp send. Nothing mints on demand.
- **Where it is controlled from:** `ORDER_LINK_TTL_DAYS` (env); no console setting.
- **States:** 404 page; no "your link expired, sign in with your email" text.
- **Proof:** `test:orders`, `test:privacy`.
- **Status:** Partial. Verified: code-read.
- **Gaps:** an expired-link page that offers sign-in or a one-time email of a fresh link; a "claim my order" step; long-lived links for delivered orders (returns window may outlive the link; a 30-day link on a 14-day return window is fine, but a subscription renewal or a slow COD delivery is not).

### C16. Tracking timeline block (Shiprocket)
- **Feature:** the Tracking block in slot `storefront.order.status`, drawn on both the token page and the account order page (`lib/plugins/first-party/shiprocket/block.js:24`, read by `trackingForOrder`, `lib/shipments.js:39`).
- **Who:** whoever the page already let in (token holder or signed-in owner). The block gets only `ctx.id` and reads that order's newest parcel from the store's own table `shipment_tracking`; store B never sees store A's (`test:shiprocket` "the order page block").
- **What it does:** a headline ("Packed, waiting for the courier", "In transit", "Out for delivery", "Delivered", "Returning to the store", "Shipment cancelled", "The courier reported a delay"), "Expected by <day>" or "Delivered <day>", courier, AWB and the scan list (time, hub, activity). No courier call happens while the shopper waits.
- **Backend:** tables `shipment_tracking`, `order_fulfillments`; normalised by `lib/couriers/normalize.js` (scans carry no names or phone numbers, at most 50).
- **Where it is controlled from:** Apps → Shiprocket (install, enable, webhook key, delivery-estimate source); the block's placement switch (starts Off); `ff_plugin-shiprocket`.
- **States:** no parcel row means the block renders nothing; stale data shows the last scan time.
- **Proof:** `test:shiprocket` (about 220 checks), `drill:plugins` stage-shiprocket.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** only Shiprocket. No other courier (Delhivery, Bluedart, India Post links) unless it arrives as Shopify's tracking URL. No branded tracking page on its own address (`/track`). No email or SMS when a parcel is out for delivery or delivered. No delivery OTP, no reschedule, no NDR (failed delivery) action by the shopper, no "report a problem with delivery" button.

### C17. Courier webhook and polling sweep (what keeps tracking fresh)
- **Feature:** `POST /api/parcel-updates` (`app/api/parcel-updates/route.js`) and the Shiprocket sweep (`lib/plugins/first-party/shiprocket/sweep.js`, `lib/couriers/tracking.js:116`).
- **Who:** Shiprocket's server, proved only by the `x-api-key` header, compared in constant time to this store's own hash (`checkWebhookKey`, `tracking.js:176`; the key is hashed with the store id, rotated with a 24-hour overlap). Wrong, missing, another store's or an expired old key: 401. Body over 64 KB: 413.
- **What it does:** the body is only a hint naming an AWB. A `courier_refetch` job asks Shiprocket for that AWB and Shiprocket's answer is what is stored (a body claiming "delivered" while Shiprocket says "in transit" stores "in transit"). The sweep re-polls open parcels every 4 hours and new fulfilments of the last 30 days, at most 50 per run. A move to out for delivery or delivered emits `order.delivery_updated` once (key `delivery:<awb>:<status>`), which drives the WhatsApp "delivered" message (C20). An unknown AWB is ignored with 200.
- **Backend:** tables `shipment_tracking`, `plugin_installs` (encrypted secrets), `jobs`; limit 300 per minute; audit `apps.shiprocket_token_rotate`.
- **Where it is controlled from:** Apps → Shiprocket card: rotate the webhook key (staff cannot, admin can; support reads the state), paste it into Shiprocket.
- **States:** plugin off or no key: 401.
- **Proof:** `test:shiprocket`.
- **Status:** Working. Verified: suite.
- **Gaps:** the "delivered" status that unlocks the review invite and the return window is not used by either (C26, C24); polling is 4-hourly and needs the external job tick; no alert to the merchant when the webhook stops arriving.

### C18. Delivery estimate on the order pages
- **Feature:** `DeliveryEstimate` on the account order page (`account/orders/[orderId]/page.js:67`) and the confirmation page; the estimate was stored with the order.
- **Who:** signed-in owner or confirmation token holder.
- **What it does:** "Expected by <date>" from the estimate the order was placed with, until it ships and until the date passes.
- **Backend:** `orders.snapshot.shipping.estimate`; `lib/delivery-estimate.js`.
- **Where it is controlled from:** Settings → Shipping (estimate rules); Apps → Shiprocket (estimate source).
- **States:** hidden when cancelled, shipped or past.
- **Proof:** `test:shiprocket` (estimate source), `test:shipping`.
- **Status:** Working. Verified: suite. (The guest token page does not draw it; only the account page and the confirmation page do.)
- **Gaps:** the guest status page shows no estimate until the Tracking block has an ETD.

---

## WhatsApp: opt-in, messages, stop

All of this needs the WhatsApp app installed and enabled for the store, templates **approved** by the founder, and a real provider (`WHATSAPP_PROVIDER=meta` plus the store's phone number id, access token and app secret). Without a provider, production sends nothing (`lib/messaging/whatsapp.js:163-171`). Locally the stub only records a `notifications` row.

### C19. WhatsApp opt-in at checkout
- **Feature:** the two boxes in the address step (`components/checkout/WhatsAppConsent.js`, anchor in `AddressStep.js:113`); `GET` and `POST /api/messaging/consent`.
- **Who:** the cart holder. Proof is the cart cookie, never an id in the body; no cart cookie answers 400 (`app/api/messaging/consent/route.js:41`). A signed-in shopper's id is added to the consent.
- **What it does:** "Send my order updates on WhatsApp" (purpose `updates`) and "Also send me offers and cart reminders on WhatsApp" (purpose `marketing`), both off by default, each tickable only with a valid phone. The server records its own words and their version (`lib/messaging/wording.js`), the phone in E.164, a phone hash and the cart. Changing the phone withdraws a consent for another number (`syncCart`). Marketing ticks are capped at 3 per IP per day and one phone may sit on at most 2 carts' marketing consents per week; past either cap the answer looks normal and nothing is written (`route.js:49`, `consent.js:112`).
- **Backend:** `lib/messaging/consent.js` (`grantConsent` :83, `revokeConsent`, `cartState`); table `messaging_consents`. Limits: 10 ticks and 60 syncs per 10 minutes.
- **Where it is controlled from:** Apps → WhatsApp decides whether anything is ever sent. The boxes themselves are always drawn at checkout, whether or not the app is installed (no plugin check in `AddressStep.js:114` or the route).
- **States:** unticked, ticked with masked number, "saved for +91••••", error words; 429.
- **Proof:** `test:whatsapp` (about 170 checks: "nobody else" matrix over 60 carts and orders).
- **Status:** Working. Verified: suite.
- **Gaps:** the boxes appear on stores that have no WhatsApp app, so shoppers opt in to messages that are never sent; the typed phone is not proved by a code, so anyone can put any number on a cart; the checkout form has no email-marketing or SMS box; no double opt-in message ("Reply YES"); no consent receipt; no wording variants per store.

### C20. WhatsApp order messages
- **Feature:** messages on Order placed, Order shipped, Order delivered (`lib/plugins/first-party/whatsapp/handlers.js:57-80`).
- **Who:** the system, for an order whose phone has a live `updates` consent bound to the order's cart or customer. The consent is re-read at send time, so a stop in between cancels the send (`sendGated`, `whatsapp.js:223`).
- **What it does:** a template message with the first name, store, order id, total and a link: the order-status link (placed, delivered) or the courier tracking link when it is https (shipped). Every body must carry the signed `{stop}` link (`templates.js`). One message per order and kind, keyed `wa:<kind>:<order>`. Not held by quiet hours or caps.
- **Backend:** plugin events `order.created`, `order.fulfilled`, `order.delivery_updated` (the last from the Shiprocket line, so "delivered" needs Shiprocket); tables `whatsapp_templates`, `notifications` (type `whatsapp_<kind>`), `messaging_consents`; Meta Cloud API `graph.facebook.com/v27.0/<phone id>/messages` as a template message (`whatsapp.js:134-152`).
- **Where it is controlled from:** Apps → WhatsApp: connect (phone number id, access token, app secret, verify token), edit and **approve** each template (an edit returns it to draft; approval is audited; the Meta template name is required), daily cap, reminder delay. Console shows phones masked for support.
- **States:** skipped with a reason in the log (`not_connected`, `no_consent`, `template_unapproved`, `already_sent`, `capped`, `quiet_hours`); a provider refusal is a failed attempt and retried.
- **Proof:** `test:whatsapp`.
- **Status:** Partial (works end to end only when connected to Meta with approved templates; production not connected today, per `docs/atlas/platform.md` env notes). Verified: suite.
- **Gaps:** no message for order cancelled, refund issued, return approved or rejected, payment failed, COD confirmation, out for delivery; no reply handling beyond STOP (a shopper's "where is my order" goes nowhere); no interactive buttons (track, reorder); templates are plain text with no image; no language per shopper.

### C21. WhatsApp preferences in the account
- **Feature:** the "WhatsApp messages" card on `/account` (`components/account/MessagingPrefs.js`); `GET` and `POST /api/account/messaging`.
- **Who:** signed-in shopper, own consents only (`app/api/account/messaging/route.js:27-50`). Signed out: 401.
- **What it does:** two checkboxes (same words as checkout). Turning one on uses the phone typed here, else the account's profile phone. The covered number is shown masked.
- **Backend:** `grantConsent({customerId, source:"account"})`, `revokeConsent`; table `messaging_consents`; limit 20 per 10 minutes. The card hides itself when the call fails.
- **Where it is controlled from:** Apps → WhatsApp.
- **States:** hidden when not signed in or on error; busy; error text.
- **Proof:** `test:whatsapp` (account route: own only, 401 signed out).
- **Status:** Partial. Verified: suite, code-read. The "offers and cart reminders" box here has no effect: the only marketing message is the cart reminder and its sweep selects consents joined to a cart (`sweep.js:40-52`), while an account consent has no cart. The "updates" box works only when the order's phone equals this phone.
- **Gaps:** it shows even when the store has not turned WhatsApp on (the card appears for every signed-in shopper), so a shopper can opt in to messages that will never be sent; no email or SMS preferences; no per-message-type choice; the typed phone is unproved and not subject to the checkout's marketing caps (`account/messaging/route.js:42` calls `grantConsent` with no cap).

### C22. WhatsApp cart reminder and the restore link
- **Feature:** the cart sweep (`lib/plugins/first-party/whatsapp/sweep.js:37`, every 10 minutes per store) and `GET /cart/r/[token]` (`app/(storefront)/cart/r/[token]/route.js`).
- **Who:** the system, for a cart with a live marketing consent. The link holder (signed token naming only the consent id, 7-day life, `consent.js:204`).
- **What it does:** one reminder per cart, ever, when the cart still has items, has no order, and both cart and consent have been idle for the delay (1 to 24 hours, default 2) and the cart moved in the last 7 days. Held back by quiet hours (21:00 to 09:00 store time) and caps: 1 per phone per day, 2 per week, 200 per store per day (`caps.js:16-19`). The link puts that cart back in this browser's cart cookie and opens checkout; a revoked consent, bad token or a cart already ordered goes to `/`.
- **Backend:** tables `messaging_consents`, `carts`, `cart_items`, `whatsapp_reminders`, `notifications`; counted-in-one-statement cap (`capGuard`, `caps.js:58`).
- **Where it is controlled from:** Apps → WhatsApp (delay, daily cap, template approval); `ff_plugin-whatsapp`.
- **States:** skipped reasons as C20; a send that failed is marked done once and not retried for that cart.
- **Proof:** `test:whatsapp` (caps and quiet hours on a pinned clock, restore link).
- **Status:** Partial (same connection needs as C20). Verified: suite.
- **Gaps:** reminders exist for WhatsApp only: **no abandoned-cart email** and no browse-abandon, back-in-stock or price-drop message; one reminder per cart with no second nudge; the restore link is a bearer link, so a forwarded message hands the cart (not the buyer's details) to the forwarder.

### C23. Stop messages: the link page, the form and the STOP reply
- **Feature:** `/m/stop?t=` (`app/(storefront)/m/stop/page.js`), `POST /api/messaging/stop`, and inbound text through `POST /api/whatsapp/webhook`.
- **Who:** the token holder (signed, 400-day life, names one consent) or the sender of an inbound message verified by Meta's `X-Hub-Signature-256` over the raw body with the install's app secret (constant time; missing signature or secret: 401; over 256 KB: 413; `app/api/whatsapp/webhook/route.js:72-98`).
- **What it does:** the page only shows the choice and a button, so a link scanner changes nothing; the button POST revokes **every** live WhatsApp consent for that phone, both purposes (`revokeById`, `consent.js:147`) and redirects back with "Done". A reply of STOP, STOP ALL, UNSUBSCRIBE or CANCEL does the same by phone (`whatsapp.js:259`). `?t=` is stripped from the address bar; no analytics pixels on `/m/` (`lib/track/no-pixels.js`); referrer origin.
- **Backend:** `verifyStopToken`, `revokeById`, `revokePhone`; table `messaging_consents`. Limit 20 per 10 minutes per IP. `GET /api/whatsapp/webhook` answers Meta's subscribe check with the install's verify token.
- **Where it is controlled from:** Apps → WhatsApp (verify token, app secret).
- **States:** valid link: form; done; bad or expired: "This link has expired or isn't complete. Reply STOP to any of our WhatsApp messages, or turn messages off in your account."
- **Proof:** `test:whatsapp` (stop link, signed webhook, constant time); `test:copy`.
- **Status:** Working. Verified: suite.
- **Gaps:** no confirmation message back on WhatsApp after STOP; no way to stop only marketing and keep order updates from the stop page (it stops both); no re-subscribe by replying START. "CANCEL" is treated as a stop word, which also silences a shopper who meant to cancel an order.

---

## Returns, cancellation and refunds

### C24. Return request (shopper side)
- **Feature:** "Request a return" on the account order detail (`components/account/ReturnRequest.js`); `POST /api/account {action:"request_return"}`.
- **Who:** signed-in owner. `requestReturn` loads the order with `customer_id = caller` (`lib/returns.js:31`); someone else's order id reads as "order not found". Limit 5 per hour per IP (`route.js:95`). Guests cannot request a return: there is no form on the token page.
- **What it does:** the shopper writes what went wrong (10 to 1,000 characters) and submits the whole order. The box then shows a status chip (requested, approved, completed, rejected), the shopper's words, the store's reply note and, once approved, "Approved means we're taking it back; any refund arrives separately to your original payment method." One open return per order. When not allowed the box says why ("this order was never completed", "the 14-day return window has passed", "this order is already fully refunded").
- **Backend:** `returnEligibility` (`returns.js:20`: not `pending_payment` or `cancelled`, within `returns_window_days` of the **order date**, not fully refunded in base money); table `return_requests`; merchant mail `return_requested` to the support email through `notify` (`returns.js:49-60`); automations trigger `return_requested`; merchant decides in Orders → Returns (`app/api/admin/returns/route.js`: `returns.decide`, staff and up; approve, reject, complete; audited). **Approval moves no money** (`returns.js:1-7`): the refund is made in Razorpay or Shopify and mirrored back by the order projection.
- **Where it is controlled from:** the window is the tenant config key `returns_window_days` (default 14, `returns.js:16`); there is **no console setting** for it, nothing in Settings writes it (the returns-policy page template reads it, `lib/content/templates.js:10`, so the written policy and the enforced window can differ). The support email (Settings → store details) receives the request. Console Orders → Returns decides.
- **States:** not eligible (reason text), open request, decided request; the shopper sees decisions only by returning to the page; no support email set: the merchant mail is recorded `failed`.
- **Proof:** `test:shopper-reads` (request path), `test:commerce-exp` and `test:orders-console` (the decide route), `test:copy`; no drill.
- **Status:** Partial. Verified: suite.
- **Gaps:** whole order only (no item or quantity choice, no reason picklist, no photos); window runs from the order date, not delivery; allowed before the parcel ships; **no email, WhatsApp or SMS to the shopper when it is approved, rejected or completed** (`decideReturn`, `returns.js:112-126`, sends nothing); no return label or pickup booking, no drop-off or reverse-pickup choice, no "return received" step, no refund-to-source or store-credit choice, no exchange, no return status on the guest page; refunds are manual in the console. A Shopify-side return flow is not used.

### C25. Cancellation and refunds as the shopper sees them
- **Feature:** the CANCELLED badge and note on the token page (`orders/[orderId]/page.js:107-113`), the "Refunded" lines on both order pages, the account badge "cancelled".
- **Who:** token holder or signed-in owner.
- **What it does:** shows that a store-side cancel or refund happened. The shopper cannot cancel. Only the merchant can: `cancelOrder` (`lib/order-cancel.js:15`) behind `orders.cancel` (admin and up) from Orders → Cancel, which cancels in Shopify first (no customer email there), refuses a paid order until a Razorpay refund id is recorded, and writes the state change. Refund amounts mirror from Shopify (`order_refunds`, `refunded_total`).
- **Backend:** `lib/order-cancel.js`, `lib/order-projection.js`; tables `orders`, `order_refunds`, `order_events`.
- **Where it is controlled from:** Console Orders (cancel dialog), Shopify admin (refunds).
- **States:** "Fully refunded", "Partially refunded · ₹x", cancelled text with the support email.
- **Proof:** `test:orders`, `test:orders-console`, `test:order-projection`.
- **Status:** Partial. Verified: suite.
- **Gaps:** **no self-serve cancel** before dispatch (the most common support request for D2C), no "cancel and refund" rule set (for example until packed), no cancellation or refund confirmation message, no refund-to-source status ("initiated, bank takes 5 to 7 days") and no refund reference shown, no store credit or gift card refund.

---

## Reviews

### C26. Review invites: made on fulfilment, shown on the order page, emailed
- **Feature:** invite rows made when an order is fulfilled; "Review <product>" links on the order pages; an invite email.
- **Who:** the system; the token holder or signed-in owner sees the links (the `links` block uses only `ctx.id`, `lib/plugins/first-party/reviews/manifest.js:60-65`).
- **What it does:** on `order.fulfilled` one invite per distinct product on the order is created (unique per order and product; a replay adds nothing), due `send_after_days` later (default 7, 1 to 30), valid 60 days (`lib/reviews/store.js:64`, `tokens.js:40`). The order-page block lists each unused, unexpired invite as a signed link `/reviews/write?t=...` (recomputed each time; nothing is stored in clear). If the founder turns "Email buyers a review invite" on, the sweep sends **one email per order** listing a link per product and a "Don't ask me for reviews" link, to the order's email; invites due more than 3 days ago are never mailed (turning it on does not mail every past buyer), an opted-out address or an order with no email is skipped and marked handled (`sweep.js:40-82`).
- **Backend:** `lib/reviews/{store,tokens}.js`, `lib/plugins/first-party/reviews/{handlers,sweep}.js`; tables `review_invites`, `review_optouts` (a hash of the email), `notifications` (type `review_invite`, class transactional).
- **Where it is controlled from:** Apps → Reviews (install, enable, invite emails on or off, days to wait, show replies); the three blocks (Stars, Reviews list, Review links) each start Off and are placed in the page editor; `ff_plugin-reviews` kill switch.
- **States:** invites exist whether emails are on or not; link block empty when none left or all used; email text: "Each link works once and stays open for 60 days. The store reads every review before it shows, and your email is never shown."
- **Proof:** `test:reviews` (about 190 checks incl. the sweep: one email per order, opt-out, emails off).
- **Status:** Working. Verified: suite.
- **Gaps:** the trigger is Shopify's "fulfilled", not "delivered"; no second reminder; no reminder by WhatsApp; an order later refunded or returned still gets an invite; no incentive or coupon for a review; no photo or video request; guests with no email get only the order-page link; invite email is plain text with no product image.

### C27. Write a review (verified buyer)
- **Feature:** `/reviews/write?t=<invite token>` (`app/(storefront)/reviews/write/page.js`); `POST /api/reviews`.
- **Who:** the holder of a valid invite link. The token `<rvi_id>.<expiry>.<HMAC>` is checked against the invite row's own order and product, in constant time (`tokens.js:62-71`); a used, expired, tampered, moved or other-store link, or Reviews turned off, gets one sentence: "This review link has already been used or has expired." The review is only ever possible for a product on a fulfilled order, so every review is "Verified buyer".
- **What it does:** a plain HTML form that works with no JavaScript: star radios, optional title (80), review text (20 to 2,000), a display name prefilled "Priya S." from the order name (40). Submitting makes a review in **pending**; "Thanks. Your review will appear once the store has read it." The review row and the invite's `used_at` are written in one batch, so two submits make one review (`store.js:133-156`). The token never stays in the address bar (`StripToken`), referrer policy `origin`, no analytics pixels on `/reviews/*`.
- **Backend:** `submitReview`; tables `reviews` (status pending), `review_invites`; limit 10 posts per hour per IP (memory limiter, `app/api/reviews/route.js:32`); same-origin check; form posts get a 303 back with field errors in the address.
- **Where it is controlled from:** Console Reviews queue (approve, reject with reason, hide, restore, reply, bulk of 50; `reviews.moderate` staff and up; support sees no email or order id; audited; cache tag `plugins` invalidated); Apps → Reviews.
- **States:** refused link, validation errors per field, server error, done.
- **Proof:** `test:reviews`.
- **Status:** Working. Verified: suite.
- **Gaps:** **no photos or video**, no Q&A, no helpful votes, no review of the store or delivery (product only), no edit or delete by the shopper, no "your review was approved" or "the store replied" message, no import from other review tools, no syndication to Google. The shopper cannot see their past reviews in the account.

### C28. Review opt-out
- **Feature:** `/reviews/optout?t=` and `POST /api/reviews {kind:"optout"}`.
- **Who:** the holder of the signed opt-out token (`<sha256 of email>.<HMAC>`, never expires, holds no email, `tokens.js:85-97`).
- **What it does:** the link only opens a page; a button posts the opt-out so a link-scanning mail filter changes nothing. The address hash joins `review_optouts`; the sweep skips it forever. Copy: "You'll still get emails about your orders."
- **Backend:** `recordOptOut`; table `review_optouts`; privacy erase deletes the hash.
- **Where it is controlled from:** nothing; the founder cannot see or edit the list.
- **States:** valid, done, refused ("Use the link in your most recent review email.").
- **Proof:** `test:reviews`.
- **Status:** Working. Verified: suite.
- **Gaps:** covers review emails only, not any other mail; no "opt back in".

### C29. All reviews of a product, and ratings
- **Feature:** `/products/[handle]/reviews` (`app/(storefront)/products/[handle]/reviews/page.js`), the Stars and Reviews list blocks on the product page, schema.org AggregateRating.
- **Who:** anonymous shopper. Only **approved** reviews are ever read, with no email, order id or customer id (`approvedReviews` and `PUBLIC_COLUMNS`, `store.js:194-215`).
- **What it does:** average, count, a star histogram that filters by star, 20 per page newest first with "Verified buyer" and the store's reply. The page is a 404 unless Reviews is on, not killed and its list block is Live, or when the product has no approved review or the page is past the last.
- **Backend:** `productStats` (cached under the store's `plugins` tag, invalidated by every moderation write), `approvedReviews`, `lib/reviews/jsonld.js` (the AggregateRating equals the approved set; "</script>" cannot break out).
- **Where it is controlled from:** Console Reviews; Apps → Reviews (show replies); block placement.
- **States:** empty star filter ("No 3-star reviews yet."); 404 cases above.
- **Proof:** `test:reviews` (the anonymous shopper as least-trusted caller, 200 random sets for JSON-LD).
- **Status:** Working. Verified: suite.
- **Gaps:** one sort order only (newest), no "most helpful" or "with photos" filter, no search in reviews, no pagination indexability controls, no review-request widget on the product page for someone who did buy but lost the email.

---

## Forms, consent and email

### C30. Contact form
- **Feature:** `/contact` (`app/(storefront)/contact/page.js`, `components/ContactForm.js`); `POST /api/contact`. On a marketing host the same URL is the SaaS lead form (see `docs/atlas/platform.md` 9.1).
- **Who:** anonymous. Nothing proves who is writing; the email is whatever is typed. No origin check; 5 per hour per IP (memory limiter, `app/api/contact/route.js:18`); hidden `website` honeypot answers "received" and stores nothing; a store that has never published answers 403 `STORE_CLOSED` except to a founder's preview session.
- **What it does:** name, email, message (10 to 4,000 characters). The message is stored first in `contact_messages`, then a mail "[Store] New message from <name>" goes to the store's support email with "reply directly to the shopper's address above" (it is not set as the reply-to header). The shopper sees "Message received ✓. We'll reply to <email>."
- **Backend:** `submitContactMessage` (`lib/notifications.js:127`), tables `contact_messages`, `notifications` (type `contact_message`); the job runs after the answer.
- **Where it is controlled from:** Settings → store details (support email); Integrations page lists the last 20 messages and mails with their delivery state; the contact CMS page body (the form is appended under it).
- **States:** sending, received, validation errors, 429 "Too many messages from this connection", network error. With **no support email** the message is stored but the mail is recorded `failed` with "no recipient configured".
- **Proof:** `test:commerce` (the route), `test:preview-frame` (closed store). No test of the notification text or of a missing support email.
- **Status:** Working. Verified: suite.
- **Gaps:** no acknowledgement email to the shopper, no ticket number, no order-id field or "pick your order" for a signed-in shopper, no attachment, no live chat, no help-centre search, no category routing, no auto-reply with business hours; the merchant can reply only from their own mailbox; the console shows a message list but no thread or status (read, replied).

### C31. Newsletter form
- **Feature:** the Newsletter section on any page (`components/sections/NewsletterSection.js`, `NewsletterClient.js`).
- **Who:** anonymous.
- **What it does:** one email box and a button. It **posts to `/api/contact`** as a message from "Newsletter subscriber" with the text "Storefront newsletter subscription request" (`NewsletterClient.js:20-24`) and shows "You are on the list. Watch your inbox for upcoming releases."
- **Backend:** the contact route above. There is **no subscriber list**, no consent record, no confirmation (double opt-in) mail, no unsubscribe, no export and no campaign sender anywhere in the code. The only effect is a mail and an inbox row for the merchant for each sign-up.
- **Where it is controlled from:** the section's title, subtitle, placeholder, button text and layout in the page editor. Nothing else.
- **States:** invalid email (client check for "@" only), sending, success, server error. Shares the contact form's 5-per-hour limit.
- **Proof:** none for the newsletter; `test:commerce` covers the contact route.
- **Status:** Stub. Verified: code-read.
- **Gaps:** everything a newsletter needs: a list, consent wording and time stamp, double opt-in, unsubscribe link, segments, campaigns or a hand-off to Klaviyo, Mailchimp or Shopify Email. The success message promises releases that nothing can send. The sign-up is not a consent for marketing mail under the app's own rules (`notify` requires a consent reference for marketing, `notifications.js:28`).

### C32. Privacy requests: data access and erasure
- **Feature:** there is **no shopper-facing form or page**. The only inputs are Shopify's compliance webhooks (`customers/data_request`, `customers/redact`, `shop/redact`) through `handlePrivacyWebhook` (`lib/privacy.js:199`) and a platform operator acting on a merchant's ask (`app/api/platform/privacy/route.js`). The merchant console shows the request list read-only (`app/api/admin/privacy/route.js`, `settings.read`).
- **Who:** Shopify (signed webhook), an operator. A shopper cannot start one.
- **What it does:** a data request is recorded (status `manual`) and an alert is sent: the export is compiled by hand. A customer redaction runs `redactCustomer` (`privacy.js:76`): matching orders (by email or last 10 phone digits) lose name, email, phone and address and the snapshot's contact and address; matching events are deleted; notifications to that address or phone lose their recipient and text; the person's reviews, invites and review opt-out are deleted; WhatsApp consents and cart reminders are erased; the account, sessions, wishlist, addresses and sign-in codes are deleted; subscriptions are cancelled and unlinked. Money rows and ids stay.
- **Backend:** `lib/privacy.js`, `lib/messaging/consent.js eraseConsents`, `lib/subscriptions/store.js anonymizeSubscriptionsOf`; tables `privacy_requests`, `orders`, `events`, `notifications`, `reviews`, `review_invites`, `customers`, `customer_*`.
- **Where it is controlled from:** Operator console Operations → privacy (execute a pending redaction, audited); Settings → Privacy in the store console (read-only list and consent summary).
- **States:** `pending`, `manual`, `done`.
- **Proof:** `test:privacy` (about 70 checks), plus the erase sections of `test:addresses`, `test:reviews`, `test:subscriptions`, `test:whatsapp`.
- **Status:** Partial. Verified: suite.
- **Gaps:** **no self-serve "download my data" or "delete my account"** in the account or on a public page, though the stack serves Indian DPDP law; the data export is manual and unbuilt; the erase leaves some personal data behind (see defects D3); no request acknowledgement or completion email; no 30-day clock or tracking for the shopper; the platform marketing host has legal pages but the store has none that tells a shopper how to ask.

### C33. Marketing consent, unsubscribe and automation mail
- **Feature:** the consent classes in `notify` (`lib/notifications.js:26-29`), the merchant automation rules (`lib/automations.js`, trigger `order_placed`, action `email_customer`), the shopper cookie banner (analytics and marketing purposes), the WhatsApp boxes (C19).
- **Who:** the system, on a placed order, for stores that created an automation rule. Each rule has quiet hours, a per-day cap (default 25) and conditions (minimum total, payment method).
- **What it does:** an `email_customer` rule mails the buyer the merchant's text plus the order id, as a **marketing** message needing a consent reference. The "consent" it checks is the **cookie banner's marketing choice** stored on the order (`snapshot.consent`, `automations.js:215-219`), which the banner defines as permission for Meta pixel and conversions (`lib/track/names.js:41-42`), not permission to send marketing email.
- **Backend:** `runAutomationsFor("order_placed")` after an order commits; table `automations`, `automation_runs`; `notify({consentClass:"marketing"})`.
- **Where it is controlled from:** Console Automations (rules, quiet hours, cap, dry run, retry failed run).
- **States:** skipped with a reason in the run log ("no marketing consent on this order", "quiet hours", "frequency cap").
- **Proof:** `test:copy`, `test:w6` mention the action; no suite proves the consent rule or the absence of an unsubscribe link.
- **Status:** Partial. Verified: code-read.
- **Gaps:** **no unsubscribe link or footer on any email** the store sends (`mail.js` adds none) and no `/unsubscribe` or email-preference route exists (`grep` finds only the review opt-out and the WhatsApp stop); no email-marketing checkbox at checkout or in the account; no suppression list, no bounce or complaint handling, no one-click `List-Unsubscribe` header. The only unsubscribe paths today: `/m/stop` (WhatsApp) and `/reviews/optout` (review invites).

### C34. Order confirmation email
- **Feature:** the email a shopper expects after paying. **It does not exist.** No code path sends one: `notify` is called only for sign-in codes, COD codes, quiz results, review invites, subscription reminders, automation rules and the merchant-facing alerts (table below).
- **Who:** n/a.
- **What it does:** the checkout confirmation page says "A confirmation was sent to <email>" (or "We'll email <email> once it's confirmed", `app/(storefront)/checkout/confirmation/[orderId]/page.js:70`) and the payment-pending message says "We'll email you once it's confirmed" (`components/checkout/placeOrder.js:147`). The sample returns FAQ says "Start a return by replying to your order confirmation email" (`lib/content/templates.js:110`). Whether Shopify itself emails the buyer when the pushed draft order completes is **not verifiable from this repo**: the push passes the buyer's email (`lib/shopify-push.js:123`) and sets no receipt flag, and the cancel path switches Shopify's customer mail off (`lib/order-cancel.js:46`). Check Shopify's notification settings on a test order.
- **Backend:** none.
- **Where it is controlled from:** nothing.
- **States:** the promise appears; no mail arrives. A merchant automation `order_placed` rule can send a custom mail but only when the cookie banner's marketing choice was yes (C33).
- **Proof:** none.
- **Status:** Broken (copy promises a mail that no code sends). Verified: code-read.
- **Gaps:** order confirmation, payment received, shipped with tracking link, out for delivery, delivered, cancelled, refunded, return decided, back-in-stock; invoice PDF; email templates the merchant can edit; HTML layout with the store's logo; a text mirror in WhatsApp is the only lifecycle channel and only when connected.

### C35. Mail transport and the notification trail
- **Feature:** `notify()` and `sendMail()` (`lib/notifications.js`, `lib/mail.js`); the console list on Integrations.
- **Who:** the system. The merchant (`settings.read`, admin and up) reads the last 20 notifications on Integrations.
- **What it does:** every message becomes a `notifications` row (queued, sent, failed), is deduplicated by an idempotency key, delivered by the job queue with retry, and sent from "<Store name> <MAIL_FROM address>" over Resend. Missing recipient fails at once with an honest error. Production without a mail key sends nothing and prints nothing. WhatsApp rows share the table (`type whatsapp_*`).
- **Backend:** tables `notifications`, `contact_messages`, `jobs`; `lib/platform/worker.js` `send_notification`.
- **Where it is controlled from:** environment (`RESEND_API_KEY`, `MAIL_FROM`); Settings → store details (store name = sender name; support email); Integrations page (status, mock flag). One verified sender domain for every store: a store cannot send from its own domain.
- **States:** queued, sent, failed with error; "Not really sent" badge for the dev mock.
- **Proof:** `test:customers`, `test:subscriptions`, `test:reviews`, `test:whatsapp` each read their own rows; no suite for `lib/mail.js` alone.
- **Status:** Partial. Verified: suite.
- **Gaps:** no custom sending domain per store (SPF, DKIM, DMARC set per store), no bounce, complaint or open handling, no HTML templates or per-store branding, no reply-to, no unsubscribe header, no delivery log the shopper can see, no SMS provider (only a stub; COD codes therefore go by email), no push or in-app notification. Sign-in codes and their subject lines are kept in clear in `notifications` (D1).

### C36. Messages owned by other sections that a shopper receives
- **Feature:** COD order code (`lib/checkout/cod-otp.js:136`, email; SMS stub is never used in production), quiz result email (`app/api/quiz/[slug]/route.js:57-69`, once per address per 24 hours, "no list and no follow-ups").
- **Status:** covered in the checkout and quizzes sections; listed in the message table so the shopper's inbox is complete.

### C37. Marketing-host pages (pointer only)
- **Feature:** `/`, `/pricing`, `/signup`, `/contact` (lead form), `/templates`, `/customers`, `/integrations`, `/trust`, `/verticals/*`, `/legal/*`.
- **Status:** see `docs/atlas/platform.md` section 9 and 9.1.

---

## Every message a shopper can receive

Plain text everywhere. "Consent needed" is what the code checks before sending, not what the law needs. No email carries an unsubscribe link or header.

| # | Message | Trigger | Channel | Template and file | Consent the code checks | Stop path | Sent when |
|---|---|---|---|---|---|---|---|
| 1 | Sign-in code, "Your sign-in code: NNNNNN" | `request_otp` on `/account` | Email | inline text, `lib/customers.js:104` (type `customer_otp`, key `otp_<id>`) | none (the shopper asked); 3 codes per email per hour | none needed | at once; code valid 10 minutes |
| 2 | COD order code, "Your <store> order code" | COD checkout confirmation step | Email (SMS only through a stub that never runs in production) | `lib/checkout/cod-otp.js:136`, 5-minute code, text redacted after send | none | none | at once |
| 3 | Quiz picks, "Your picks from the <quiz>" | the shopper gives an email to a quiz | Email | `app/api/quiz/[slug]/route.js:57-65` (type `quiz_result`) | none; once per address per 24 hours | none; text says there is no list | after the answer |
| 4 | Review invite, "How was your order from <store>?" | sweep: invite due (7 days after fulfilment by default), and **Email buyers a review invite** is on | Email | `inviteEmail`, `lib/plugins/first-party/reviews/sweep.js:22` | class transactional; skipped if the address hash is in `review_optouts` | `/reviews/optout?t=` link in the mail | within the sweep window, never older than 3 days past due |
| 5 | Subscription reminder, "Your next delivery is due on <date>" | sweep: delivery within the reminder window | Email | `remind`, `lib/plugins/first-party/subscriptions/sweep.js:46` (key `subrem:<sub>:<cycle>`) | none (a subscriber) | cancel or pause in the account; no link in the mail | once per cycle |
| 6 | Subscription paused, "Your subscription is paused" | second missed delivery in a row | Email | `pausedEmail`, same file :68 | none | resume in the account | once |
| 7 | Merchant's automation mail (custom subject and text) | an `order_placed` rule with action `email_customer` | Email | the rule's own text plus "Order <id>", `lib/automations.js:226-247` | class **marketing**; needs the order's cookie-banner "marketing" choice (a Meta purpose, not an email consent) | **none** | on order, outside the rule's quiet hours and under its daily cap |
| 8 | WhatsApp "Order placed" | `order.created` | WhatsApp template | `order_confirmed`, `lib/plugins/first-party/whatsapp/templates.js:8` | live `updates` consent for the order's phone, bound to its cart or customer | `{stop}` link, reply STOP | at once; once per order |
| 9 | WhatsApp "Order shipped" | `order.fulfilled` | WhatsApp template | `order_shipped`, same file :9 | same | same | once per order |
| 10 | WhatsApp "Order delivered" | `order.delivery_updated` with status delivered (needs Shiprocket) | WhatsApp template | `order_delivered`, same file :10 | same | same | once per order |
| 11 | WhatsApp cart reminder | cart sweep, 1 to 24 hours idle (default 2) | WhatsApp template | `cart_reminder`, same file :11 | live `marketing` consent bound to that **cart**; quiet hours 21:00 to 09:00; 1 per phone a day, 2 a week, 200 a store a day | same | once per cart |
| 12 | (inbound) STOP, STOP ALL, UNSUBSCRIBE, CANCEL | the shopper replies | WhatsApp | `app/api/whatsapp/webhook/route.js:92` | n/a | n/a | revokes every WhatsApp consent for the number; **no reply is sent** |

Messages that go to the **merchant** because a shopper acted (so the shopper's words sit in the store's mail and `notifications` table): contact message and newsletter sign-up (`contact_message`), return requested (`return_requested`), and the automation `notify_merchant` kind. The late-payment alert and app-webhook-paused mails go to the merchant only.

**Not sent by anything today:** order confirmation, payment failed or pending reminder, order shipped or delivered by email, out for delivery, cancelled, refund issued, return approved or rejected or received, back in stock, price drop, wishlist alert, abandoned-cart email, welcome mail after first sign-in, address or profile change notice, new-device sign-in notice, subscription skipped, resumed, swapped or cancelled, review approved or replied to, contact auto-reply, newsletter welcome, any SMS.

---

## Every page and route in this area

Pages (`page.js` unless noted), all under `app/(storefront)/`:

| Path | URL | Proof of identity |
|---|---|---|
| `account/page.js` | `/account` | cookie (sign-in form when none) |
| `account/orders/[orderId]/page.js` | `/account/orders/<id>` | cookie, owner only; 404 otherwise |
| `orders/[orderId]/page.js` | `/orders/<id>?t=` | signed order link |
| `wishlist/page.js` | `/wishlist` | none (browser list); cookie for the account list |
| `contact/page.js` | `/contact` | none |
| `m/stop/page.js` | `/m/stop?t=` | signed stop token |
| `reviews/write/page.js` | `/reviews/write?t=` | signed invite link |
| `reviews/optout/page.js` | `/reviews/optout?t=` | signed opt-out token |
| `products/[handle]/reviews/page.js` | `/products/<handle>/reviews` | none (approved reviews only) |
| `cart/r/[token]/route.js` | `/cart/r/<token>` (GET, route) | signed cart token |
| `checkout/confirmation/[orderId]/page.js` | `/checkout/confirmation/<id>?t=` | signed order link; belongs to checkout, shows name, email, address |
| `policies/[slug]/page.js` | `/policies/<slug>` | none; where a store's returns and privacy text lives |

Routes (`route.js`), under `app/api/`:

| Route | Methods | Proof of identity | Limit |
|---|---|---|---|
| `account/route.js` | GET (me, orders, addresses, wishlist, reorder), POST (request_otp, verify, logout, profile, address_*, wishlist_*, request_return) | cookie; none for sign-in | OTP 5/15 min, verify 10/15 min, return 5/hour, address 30/10 min |
| `account/subscriptions/route.js` | GET, POST | cookie | 30 writes/10 min |
| `account/messaging/route.js` | GET, POST | cookie | 20/10 min |
| `messaging/consent/route.js` | GET, POST | cart cookie | 10 ticks, 60 syncs per 10 min; marketing 3/IP/day |
| `messaging/stop/route.js` | POST (form) | signed stop token | 20/10 min |
| `whatsapp/webhook/route.js` | GET, POST | Meta verify token; HMAC of the raw body | body 256 KB |
| `parcel-updates/route.js` | POST | `x-api-key` | 300/min, body 64 KB |
| `wishlist/route.js` | POST | none | 30/min (memory) |
| `reviews/route.js` | POST (form or JSON) | signed invite or opt-out token | 10/hour (memory) |
| `contact/route.js` | POST | none | 5/hour (memory) |
| `quiz/[slug]/route.js` | POST | none (sends the quiz email) | see quizzes section |
| `jobs/tick/route.js` | GET, POST | `CRON_SECRET` | runs mail, sweeps, courier refetch |

Merchant and operator counterparts that change what a shopper sees: `api/admin/returns`, `api/admin/subscriptions`, `api/admin/reviews`, `api/admin/orders` and `orders/[id]` (cancel), `api/admin/apps/[id]/whatsapp`, `api/admin/apps/[id]/parcel-key`, `api/admin/privacy`, `api/platform/privacy`.

---

## UI with no working backend, or backend with no UI

**UI the shopper sees that does nothing real**
- **Newsletter form** (C31): the UI says "You are on the list"; the backend files a contact message. No list exists.
- **Order confirmation promise** (C34): "A confirmation was sent to <email>" with no sender.
- **WhatsApp boxes at checkout and in the account** (C19, C21): drawn on every store, whether or not WhatsApp is connected.
- **Account "offers and cart reminders" toggle** (C21): stores a consent that no sender reads, because the only marketing message needs a cart-bound consent.
- **Delivery messages promise "Track it"** to a courier link on a store with no Shiprocket and no tracking URL: the link falls back to the status page.

**Backend with no shopper UI**
- Data access and erasure (C32): webhooks and operator only.
- `GET /api/account?view=wishlist` and `view=orders` JSON: used by pages only.
- `returnsForCustomer` (`lib/returns.js:72`): a list of a shopper's returns, called by nothing.
- `clearWishlist` (`lib/wishlist.js:73`): no caller.
- `cancelOrder`: console only (C25).
- Session list and revoke-all: no function.
- `returns_window_days`: config key with no console field (C24).

---

## Biggest gaps, ranked

1. **No transactional email lifecycle** (C34): no order confirmation, shipping, delivery, cancellation, refund or return-decision mail; the confirmation page promises one. WhatsApp is the only lifecycle channel and is not connected in production.
2. **No self-serve post-purchase actions**: no cancel before dispatch, returns are whole-order and manual with no label, status mail or refund tracking, no exchange, no invoice download, no change of address (C5, C24, C25).
3. **No real newsletter or email consent system** (C31, C33): sign-ups are inbox rows; no list, double opt-in or unsubscribe anywhere; no preferences centre.
4. **Weak identity and account model**: email code only (no password, passkey, social or phone OTP), one 30-day session with no device list, no "delete my account" or "download my data" for a shopper (C1-C3, C32).
5. **Guest order access dies at 30 days and has no lookup** (C14, C15): the only link is on the confirmation page or a WhatsApp message.
6. Subscriptions never charge automatically; no loyalty, referral, store credit or gift cards; no review photos, video or Q&A; one courier.

---

## Possible defects

Privacy first, then money and promises, then the rest. Each is from reading code; none was reproduced.

**Privacy**
- **D1. Live sign-in codes sit in clear text in the store's `notifications` table, and an admin can read them.** The code is in the subject and body (`lib/customers.js:106-108`); COD codes are scrubbed after sending (`redactSentCodes`, `lib/checkout/cod-otp.js:125`) but sign-in codes are not. The Integrations page lists the latest 20 notifications with subject and recipient (`app/(console)/admin/(authed)/integrations/page.js:26`, `components/admin/integrations/IntegrationsList.js:202`) for `settings.read` (admin and owner; not support or staff). Within the 10-minute life of a code an admin can request one for any email and read it, then sign in as that shopper (see their orders, addresses, WhatsApp consents, subscriptions). The platform export also carries the table (`lib/platform/export.js:48`). Fix idea: stop putting the code in the stored row, or scrub it on send as COD does.
- **D2. A privacy erase leaves personal data behind.** `redactCustomer` (`lib/privacy.js:76-195`) never touches `contact_messages` (name, email, message), `return_requests.reason` (free text), or the merchant-addressed `notifications` rows for contact messages and return requests, whose body holds the shopper's name, email and words (the scrub matches by recipient, and the recipient there is the store). `orders.customer_id` also keeps pointing at the deleted account id.
- **D3. The newsletter stores an email with no consent record or purpose** (C31): it sits in `contact_messages` and in the support inbox, and is erased by nothing (D2).
- **D4. Account WhatsApp opt-in accepts any typed number with no proof and without the checkout's marketing caps** (`app/api/account/messaging/route.js:42` against `app/api/messaging/consent/route.js:49`). Only the shopper's own later orders and the STOP link limit the harm, and the account marketing consent does not send at all today (C21), so impact is low. It becomes real the moment account-bound reminders are built.
- **D5. The "marketing" consent that lets automation mail go out is the cookie banner's Meta-advertising choice** (`lib/automations.js:215-219`, `lib/track/names.js:41-42`), not consent to receive marketing email, and the mail has no unsubscribe link (C33).
- **D6. The order link in the page address and the WhatsApp text is a bearer link.** Anyone who gets it sees items, totals, parcel and refund state; it shows no name or address, which is the right limit. The confirmation page uses the same link and **does** show name, email and address (`checkout/confirmation/[orderId]/page.js`), so a forwarded confirmation link is a bigger leak than a forwarded status link. One secret signs both.
- **D7. A new sign-in code request can be used to lock a victim out.** Three requests for an email in an hour (from any IP, 5 per 15 minutes each) stop any further code for that email until the oldest unconsumed code is over an hour old, and the shopper is still told "Code sent" (`lib/customers.js:88-91`, `route.js:69`). Unconsumed expired codes keep counting.
- **D8. Email claiming binds past guest orders to whoever verifies that address.** By design and tested. An order placed with a mistyped email shows that order's items and totals (not address) to the stranger who owns the typo address. Low.

**Promises and money**
- **D9. "A confirmation was sent" with no mail sent** (`checkout/confirmation/[orderId]/page.js:70`, `components/checkout/placeOrder.js:147`, `lib/content/templates.js:110`).
- **D10. Newsletter says "You are on the list. Watch your inbox for upcoming releases."** while nothing can send to the list (`components/sections/NewsletterClient.js:30`).
- **D11. Returns window counts from the order date and allows a return on an unshipped order** (`lib/returns.js:23`), so a slow delivery eats the window and a shopper can start a return on something not yet delivered; the window cannot be changed in the console and may disagree with the returns-policy page text.
- **D12. Two parallel return requests can create two open returns** for one order: the check is a read then an insert with only a plain index (`lib/returns.js:36-44`, `migrations/tenant/0011_commerce_expansion.sql:53`).
- **D13. The shopper is never told a return was approved, rejected or completed** (`decideReturn`, `lib/returns.js:112-126`).
- **D14. Wishlist prices always print with a rupee sign** (`components/WishlistPage.js:12`), wrong for markets and other currencies.
- **D15. Order list shows only the latest 25** with no way to page (`lib/customers.js:201`).

**Smaller**
- **D16. "CANCEL" is a WhatsApp stop word** (`lib/messaging/whatsapp.js:259`) although the webhook comment says STOP and UNSUBSCRIBE only (`app/api/whatsapp/webhook/route.js:16`), so a shopper replying CANCEL to cancel an order silently unsubscribes and nothing replies.
- **D17. WhatsApp checkout boxes and the account card appear on stores with no WhatsApp app**, collecting consents nothing uses.
- **D18. Reviews and contact rate limits use per-instance memory** (`app/api/reviews/route.js:32`, `app/api/contact/route.js:18`, `app/api/wishlist/route.js:15`): on serverless the real limit is higher than stated. The contact form and wishlist resolver also skip the same-origin check.
- **D19. A database error on the account page reads as "signed out"** (`customerFromToken` returns null on any error, `lib/customers.js:178`), so an outage shows the sign-in form to a signed-in shopper and sends them to request a code.
- **D20. `tracking_url` from Shopify goes into an `href` unchecked** on both order pages (`lib/order-projection.js:91`, `orders/[orderId]/page.js:127`), while the WhatsApp handler insists on https (`handlers.js:62`). Merchant-controlled, so low.
- **D21. The expired sign-in codes and sessions are never deleted** except by privacy erase.
- **D22. The account-page "claimed orders" count is returned but never shown** (`components/account/AccountAuth.js:75`).


---

## File index: paths the sections cite by URL or that live in another atlas file

The sections above cite some files by URL, and a few routes under `app/(storefront)` and `app/api` belong to another surface. This index maps each one, so the coverage check (`node docs/atlas/coverage.mjs storefront`) can confirm that no page or route is missing.

| File | Where it is covered |
|---|---|
| `app/(storefront)/about/page.js` | A (content pages: about, campaigns, journal, policies) |
| `app/(storefront)/campaigns/[slug]/page.js` | A (content pages: about, campaigns, journal, policies) |
| `app/(storefront)/customers/[slug]/page.js` | Marketing host only: see platform.md section 9 |
| `app/(storefront)/customers/page.js` | Marketing host only: see platform.md section 9 |
| `app/(storefront)/integrations/page.js` | Marketing host only: see platform.md section 9 |
| `app/(storefront)/journal/[slug]/page.js` | A (content pages: about, campaigns, journal, policies) |
| `app/(storefront)/journal/page.js` | A (content pages: about, campaigns, journal, policies) |
| `app/(storefront)/legal/[doc]/page.js` | Marketing host only: see platform.md section 9 |
| `app/(storefront)/policies/[slug]/page.js` | A (content pages: about, campaigns, journal, policies) |
| `app/(storefront)/pricing/page.js` | Marketing host only: see platform.md section 9 |
| `app/(storefront)/quiz/[slug]/page.js` | A (quizzes, shopper side) |
| `app/(storefront)/reviews/optout/page.js` | C (unsubscribe and opt-out paths) |
| `app/(storefront)/templates/page.js` | Marketing host only: see platform.md section 9 |
| `app/(storefront)/trust/page.js` | Marketing host only: see platform.md section 9 |
| `app/(storefront)/verticals/[vertical]/page.js` | Marketing host only: see platform.md section 9 |
| `app/api/[...unmatched]/route.js` | Catch-all that answers 404 JSON for unknown API paths; no feature |
| `app/api/apps/v1/collections/route.js` | The apps API for merchant custom apps: see admin.md section E |
| `app/api/apps/v1/me/route.js` | The apps API for merchant custom apps: see admin.md section E |
| `app/api/apps/v1/offers/route.js` | The apps API for merchant custom apps: see admin.md section E |
| `app/api/apps/v1/orders/[id]/route.js` | The apps API for merchant custom apps: see admin.md section E |
| `app/api/apps/v1/orders/route.js` | The apps API for merchant custom apps: see admin.md section E |
| `app/api/apps/v1/products/[handle]/route.js` | The apps API for merchant custom apps: see admin.md section E |
| `app/api/apps/v1/products/route.js` | The apps API for merchant custom apps: see admin.md section E |
| `app/api/messaging/stop/route.js` | C (unsubscribe and opt-out paths) |
| `app/api/shopify/webhooks/route.js` | Shopify webhook receiver: see admin.md section B (catalog sync) and platform.md section 6 (webhook inbox) |
