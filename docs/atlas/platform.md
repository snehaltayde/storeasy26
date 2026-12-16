# Feature Atlas: platform

The operator console (`/platform`), the platform APIs, the job system and the marketing site. Traced from code on 2026-12-16 at commit `f65315ca` (version 1.2.1) by three read-only passes. Paths are relative to the repo root.

**Nothing here has been run on the local harness yet.** Every status says how it was checked: `code-read`, `suite` or `drill`. See [README.md](README.md) for the template and the status words.

Contents: [Facts](#facts-that-apply-everywhere) · [Access](#1-access) · [Stores](#2-stores) · [Onboarding](#3-onboarding) · [Billing](#4-billing) · [Controls](#5-controls) · [Operations](#6-operations) · [Support access](#7-support-access) · [Observability](#8-observability) · [Marketing site](#9-marketing-site) · [Routes with no UI](#routes-with-no-ui) · [UI with no working backend](#ui-with-no-working-backend) · [Enterprise gaps](#enterprise-gaps-ranked) · [Possible defects](#possible-defects-to-verify)

---

## Facts that apply everywhere

- **Operators have no roles.** `lib/platform/nav.js:4` says so. The `users` table has one `is_operator` flag (`lib/platform/schema.sql:36`). Every signed-in operator can do everything: suspend, offboard, erase shopper data, cancel subscriptions, kill checkout fleet-wide. So "Who" is **any operator** unless a record says otherwise.
- **Two kinds of operator.** `operator` is a real user with a password and TOTP. `bootstrap` is the shared `PLATFORM_ADMIN_PASSWORD`, accepted only while no active operator user exists (`lib/platform/admin-auth.js:66-79`). Bootstrap can do everything except enter a store's console across hosts (`lib/platform/support.js:268-270`).
- **One gate on APIs:** `requireOperator(request, {write})` (`lib/platform/require-operator.js:41-46`).
  - A write, or any mutating method, from another origin gets 403 before auth is checked.
  - No valid operator session gets 401.
  - `write: true` adds only the same-origin check. It is not a permission tier.
- **One gate on pages:** `platformOperator()` in the page, then a redirect to `/platform`. `/platform` itself shows the sign-in.
- **Host gate:** `app/(console)/platform/layout.js:19` answers not-found when `PLATFORM_SITE_HOSTS` is set and the host is not in it.
- **Audit is best effort.** `audit()` swallows write failures unless `strict` is passed (`lib/platform/audit.js:64-67`). No platform route passes `strict`. The one exception is the export download, whose audit row is written in the same batch as the spend (`lib/platform/export.js:229-257`).
- **Errors shown to operators** go through `operatorError`: fixed words, with the store's database URL and token scrubbed from logs.
- **Status changes reach other servers within 30 s**, the host cache TTL (`lib/platform/control.js:34`).
- **Env-gated parts:**
  - Everything needs `PLATFORM_DB_URL`; the marketing site and console host gate need `PLATFORM_SITE_HOSTS`.
  - Paid billing needs `PLATFORM_RAZORPAY_KEY_ID` and `PLATFORM_RAZORPAY_KEY_SECRET`; its webhooks need `PLATFORM_RAZORPAY_WEBHOOK_SECRET`. None of the three is set in production today.
  - Store creation needs `SIGNUP_STORE_DOMAIN`, `TURSO_API_TOKEN` and `TURSO_ORG`.
  - Export links need `PLATFORM_SECRET`.
  - Mail needs `RESEND_API_KEY` and `MAIL_FROM`; lead copies need `PLATFORM_SUPPORT_EMAIL`.
  - Alerts need `ALERT_WEBHOOK_URL` (not set in production).
  - Cron routes need `CRON_SECRET` as a Bearer header in production.
- **Shared files** not tied to one feature: `app/(console)/platform/layout.js`, `app/(console)/platform/page.js`, `app/(console)/platform/error.js`, `app/(console)/platform/loading.js`.

---

## 1. Access

### 1.1 Operator sign-in
- **Feature:** `/platform` when signed out (`app/(console)/platform/page.js:29-32`), form `components/platform/PlatformLogin.js`, words `components/platform/loginWords.js`.
- **Who:** anyone may try. Only users with `is_operator = 1` and `status = 'active'` get in (`app/api/platform/login/route.js:74-79`).
- **What it does:** email, password and a 6-digit code. A correct password with confirmed TOTP and a valid code sets the `_platform` cookie (httpOnly, sameSite lax, secure in production, 12 h). A wrong password answers 401 "Wrong email or password"; a dummy scrypt hash keeps the timing the same.
- **Backend:**
  - `POST /api/platform/login`.
  - Throttles: 5 per minute per IP (`rateLimitAsync`, Upstash if configured, else per-instance memory); 10 per 15 minutes per email in `login_limits` (`lib/platform/identity.js:502-521`).
  - `createSession` inserts into `sessions` (kind `operator`, ip, ua) (`lib/platform/sessions.js:37-55`).
  - Audit `auth.operator_login`, tenant null. Failures log `platform_login_failed` with a reason.
- **Frontend effect:** the console shell and the Stores list appear. Nothing changes for any store.
- **States:** busy spinner; "We couldn't reach the server"; plain words for 429, 503, 403 and 400 (`loginWords.js:25-38`); a "not set up" card when there is no bootstrap password and no operator.
- **Proof:** `test:identity`, `test:platform-shell`, `test:platform-permissions`; `drill:platform-shell` steps 1–3.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no SSO (OIDC or SAML), no passkeys, no recovery codes, no "forgot password"; a TOTP code can be reused inside its ±30 s window (`identity.js:334-341`); no view of lockouts or throttles.

### 1.2 TOTP enrolment (first sign-in)
- **What it does:** an operator with `totp_confirmed = 0` who sends a correct password and no code gets the base32 key and an otpauth link (`login/route.js:86-96`, `PlatformLogin.js:120-147`). The next submit with a valid code confirms TOTP and signs in.
- **Backend:** `ensureTotpSecret` writes `users.totp_enc`, encrypted through `lib/platform/crypto.js` (`identity.js:348-358`). Audit `auth.operator_login {enrolled: true}`.
- **Proof:** `test:identity`; `drill:platform-shell`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** the screen says "We show this key once", but the server returns the same key on every password-only attempt until enrolment is confirmed; no QR code; **no way to reset 2FA** anywhere (no UI, no CLI).

### 1.3 Bootstrap (setup) password
- **What it does:** while no active operator exists, `PLATFORM_ADMIN_PASSWORD` signs in with the password alone. The cookie is `sha256("storeasy-platform|" + password)`, 24 h (`login/route.js:120-152`, `admin-auth.js:31-40`). The shell shows a "Setup password" pill and a note to create an account (`components/platform/shell/PlatformShell.js:106-113`).
- **Backend:** accepted only when `operatorsExist()` is false; a failed lookup denies (`admin-auth.js:42-80`, `sessions.js:147-152`). Audit `auth.operator_login {method: "bootstrap"}`, actor kind `bootstrap`.
- **Status:** Working as a bootstrap. Verified: suite (`test:identity`, `test:platform-permissions`). In production it is already off: an operator exists.
- **Gaps:** the token is deterministic and cannot be revoked server-side; there is no UI to create the first operator.

### 1.4 Sessions and sign-out
- **What it does:** Sign out in the account menu (`PlatformShell.js:46-52`) calls `POST /api/platform/logout` (`app/api/platform/logout/route.js`). It revokes this session and all of this operator's `support` and `support_entry` sessions on every device, and clears `_platform`, the preview cookie and the maintenance-pass cookie.
- **Backend:** every request re-reads `sessions JOIN users` (kind, revoked, expiry, active, `is_operator`) (`sessions.js:66-89`), so a revoke takes effect at once.
- **Proof:** `test:identity`, `test:support-access`; `drill:platform-shell` step 6.
- **Status:** Working for "sign out this browser". Verified: suite, drill.
- **Gaps:** no session list (ip and ua are stored but never shown); no "sign out everywhere"; no revoke of another operator's sessions; sign-out writes no audit row; fixed 12 h lifetime with no idle timeout; the cookie is not `__Host-` prefixed.

### 1.5 Operator accounts
- **Feature:** CLI only: `pnpm operator:create -- --email … [--name …]` with the password in `USER_PASSWORD` (`scripts/operator-create.js`).
- **What it does:** `createOperator` (`identity.js:265-281`) promotes an existing user or creates one. The first operator switches the bootstrap password off. No audit row.
- **Status:** Partial (CLI-only). Verified: code-read.
- **Gaps:** no operator list, invite, disable, remove, password reset, 2FA reset or roles. `setUserStatus` (`identity.js:102-109`) has no caller outside tests, and nothing clears `is_operator`.

### 1.6 Console shell and navigation
- **Feature:** `app/(console)/platform/layout.js`, `components/platform/shell/PlatformShell.js`, `components/platform/shell/PlatformNav.js`, `lib/platform/nav.js`.
- **What it does:** sidebar (state in the `sidebar_state` cookie, ⌘/Ctrl+B), sticky top bar, skip link, account menu, content capped at 1200 px. Nav items in order (`nav.js:10-19`): Stores, Signups & onboarding, New store, Flags, Incidents, Billing, Operations, Support access. On phones the nav is a sheet.
- **States:** `app/(console)/platform/loading.js` is the Stores skeleton; `app/(console)/platform/error.js` shows "This page couldn't load" with a digest and Try again. It does not report the error anywhere.
- **Proof:** `test:platform-shell`; `drill:platform-shell` steps 4–5.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no global search or command palette; no environment badge; no notification or alert centre; no link to health or status.

---

## 2. Stores

### 2.1 Stores list — `/platform`
- **Feature:** `app/(console)/platform/page.js`, `components/platform/stores/StoresTable.js`.
- **What it does:**
  - Lists every store, 50 a page: name and id, status, live health, plan and subscription state, onboarding progress, flags (Support access open, Open incident, Shopify app uninstalled, Onboarding has a problem, Billing lapsed), Created, Last updated.
  - Search by name, id or domain (LIKE), or exact owner email.
  - Filters: status (Active, Suspended, Maintenance), plan (including "No plan"), "Needs attention".
  - Sort by Name, Created or Last updated. Paging, Refresh, "New store". A row opens the store page.
  - Search, filters, sort and offset live in the URL.
- **Backend:** `GET /api/platform/tenants` (`app/api/platform/tenants/route.js:20`) → `listStores` (`lib/platform/stores-list.js:152-180`). Reads control-plane tables only: `tenants`, `subscriptions`, `plans`, `onboarding_progress`, `support_grants`, `incidents`, `memberships`, `users`. "Needs attention" = uninstalled, or an onboarding problem, or an open incident, or a subscription halted, cancelled or expired (lines 87-90). No writes.
- **States:** skeleton; error Alert with Try again (old data stays); 401 → `/platform`; empty fleet "No stores yet"; empty filter "No store matches…" with Clear filters; stale answers dropped.
- **Proof:** `test:platform-stores`, `test:platform-permissions`, `test:platform-shell`; `drill:platform-stores` steps 1–3, 6–7.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no "Offboarded" filter or badge (see 2.11); no CSV export; no bulk actions; no sort by health or plan; no filter by support access, incident or date; Created and Last updated hide below the xl breakpoint. `/platform/stores` has no page and answers 404.

### 2.2 Fleet strip
- **Feature:** `components/platform/stores/FleetStrip.js`, above the list.
- **What it does:** four figures: stores by status, 30-day net revenue (naming the stores it could not count), MRR, stores behind on migrations.
- **Backend:** `GET /api/platform/overview` (`app/api/platform/overview/route.js:23-95`). `mapStores` opens **every store's database** (10 at a time, 5 s each, 15 s overall) for `salesRollup({days:30})`, `schema_migrations` and the live release; `billingOverview()` gives MRR.
- **States:** skeleton; "Couldn't load" with Try again; unreachable stores are listed, never counted as zero.
- **Proof:** `test:platform-permissions`, `test:agency-removed`; `drill:platform-stores` step 1.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** currency hard-coded to INR; no trend or drill-down; opens every store's database on each page load; the per-store `release`, `kit` and `migrationHead` it returns are never shown.

### 2.3 Live health
- **Feature:** `components/platform/stores/HealthMark.js` (rows), `HealthCard.js` (store page).
- **What it does:** Healthy, Needs attention (sync failed, Shopify uninstalled, pushes failing, migrations behind), Can't reach the store's database, or No such store. The card adds products, last synced, orders in flight and failed pushes.
- **Backend:** `GET /api/platform/tenants?health=id,id` → `storeHealth` (`stores-list.js:249-307`). Reads the store's `products`, `orders`, `sync_runs`, `schema_migrations` with a 5 s timeout. A failure reads as unreachable, never as healthy.
- **Proof:** `test:platform-stores`; `drill:platform-stores` steps 1, 4.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** health is not stored (no history, no alert); not sortable or filterable.

### 2.4 Store page — `/platform/stores/[id]`
- **Feature:** `app/(console)/platform/stores/[id]/page.js`, `components/platform/stores/StoreDetail.js`.
- **What it shows:** header (id, status, owner emails, Open storefront); cards for Health, Store controls (2.5–2.11), Onboarding steps, Shopify (shop, connection, app state, redirect URLs to copy), Plan and subscription ("Open in billing"), Release and migrations with theme pin, Secrets by name only, Support access (7.1), Open incidents, last 5 operator notes, last 10 provisioning runs, Recent activity (last 20 audit rows).
- **Backend:** server-side `storeDetail(id)` (`stores-list.js:358-446`) and `lifecycleView(id)` (`lib/platform/store-lifecycle.js:146-168`). `GET /api/platform/tenants/[id]` (`app/api/platform/tenants/[id]/route.js:21-28`) returns the same model, but no UI calls it.
- **States:** loading, error with Try again, not-found ("No store with that id… It may have been offboarded", which is wrong: offboarded stores still exist).
- **Proof:** `test:platform-stores`; `drill:platform-stores` steps 4–5.
- **Status:** Working for reading. Verified: suite, drill.
- **Gaps:** runs here cannot be resumed (only on Operations); notes are read-only here and capped at 5; activity capped at 20, raw action codes, no diff; no "Connect Shopify" button (2.14); no Domains card (2.15).

### 2.5 Suspend and resume
- **Feature:** Store controls card, `components/platform/stores/LifecycleCard.js:53-139`.
- **What it does:** a dialog lists the effects, needs a reason of 5–300 characters, and says whether the owner will be emailed.
- **Backend:** `PATCH /api/platform/tenants/[id] {status, reason}` → `setStoreStatus` (`store-lifecycle.js:91-104`). Writes `tenants.status`; on resume, `releaseSuspendedJobs`. Audit `tenant.status {status, reason}`. Mails every owner (`store_suspended` / `store_resumed`, logged in `platform_mail`).
- **Frontend effect:** see the cross-surface map: store admin and storefront answer not-found or 503; jobs are held and die after 7 days (`lib/platform/worker.js:264-284`).
- **States:** 409 if already in that state; 400 short reason; 404; errors inline; the dialog cannot close while busy.
- **Proof:** `test:store-lifecycle`, `test:platform-permissions`, `test:tenant-boundary`; `drill:store-lifecycle` steps 2–4, 8.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no scheduled or bulk suspend; the reason is not shown on the store page afterwards; the owner mail cannot be previewed.

### 2.6 Maintenance mode
- **What it does:** a switch, a shopper message (300 characters, empty uses the default) and a live preview (`LifecycleCard.js:141-228`).
- **Backend:** `PATCH {maintenance:{enabled,message}}` → `setMaintenance` (`store-lifecycle.js:106-114`) writes `tenants.config.maintenance`. Audit `tenant.maintenance {enabled}`; the message text is not audited.
- **Frontend effect:** storefront curtain (`app/(storefront)/layout.js:328-362`), team members and `_mx` pass holders see the real site; checkout closed for everyone (`lib/commerce/adapter.js:47-50`); admin keeps working. A never-published store shows "Opening soon" instead.
- **Proof:** `test:store-lifecycle`, `test:tenant-ops`, `test:maintenance`; `drill:store-lifecycle` step 5, `drill:maintenance-edge`.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no scheduled window or auto-off; no owner notice; no fleet-wide maintenance.

### 2.7 Rotate secrets
- **Feature:** `components/platform/stores/RotateSecretsDialog.js`.
- **What it does:** checkboxes for the order-link signing key and the store console password (disabled once the store has members). A new password is shown once.
- **Backend:** `PATCH {rotate:{keys}}` → `operatorRotate` (`store-lifecycle.js:133-142`). Writes `tenants.secrets_enc`. Audit `tenant.secrets_rotate {rotated}`, never values.
- **Frontend effect:** shoppers are signed out; old order links, sign-in codes, preview links and maintenance passes stop working.
- **Proof:** `test:store-lifecycle`. The drill only opens and cancels the dialog.
- **Status:** Working. Verified: suite.
- **Gaps:** no dual-key grace window; no "last rotated" record; Shopify and merchant keys cannot be rotated here.

### 2.8 Edit store details
- **Feature:** `components/platform/stores/EditStoreDialog.js`.
- **What it does:** name, domains (one per line), Shopify store domain, app client id, app client secret (write-only), order-id prefix, support email. Only changed fields are sent.
- **Backend:** `PATCH {update}` → `applyUpdate` (`tenants/[id]/route.js:44-117`). Validates hosts, checks clashes against other tenants' `tenants.domains`, `*.myshopify.com`, prefix 2–4 characters. Audit `tenant.update {changed}` (field names only).
- **Proof:** `test:store-lifecycle`. No drill.
- **Status:** Working, but it bypasses the domain registry. Verified: suite.
- **Gaps:** **domains added here are never DNS-verified** and get no `domains` row (see 2.15); no before/after history; no warning that changing domains breaks the Shopify redirect URLs.

### 2.9 Sync catalog now
- **What it does:** starts, joins or resumes a full catalog sync (`LifecycleCard.js:245-257`). Disabled while suspended.
- **Backend:** `POST /api/platform/tenants/[id]` (`route.js:150-174`) → `startCatalogSync` (`lib/platform/sync-jobs.js`). Writes a `sync_runs` row in the store database and a `catalog_sync` job. Calls Shopify Admin GraphQL. Audit `tenant.sync`. Answers 202.
- **Proof:** `test:store-lifecycle`, `test:platform-permissions`, `test:sync-generations`. No drill.
- **Status:** Working, minimal. Verified: suite.
- **Gaps:** no progress, completion notice, cancel or sync history on the page.

### 2.10 Export store data
- **What it does:** mints a single-use link that expires in 15 minutes and works for this store only (`LifecycleCard.js:259-271`).
- **Backend:**
  - `POST /api/platform/tenants/[id]/export` (`app/api/platform/tenants/[id]/export/route.js:23`) needs `PLATFORM_SECRET` (503 without). `mintExportToken` (`lib/platform/export.js:191-201`) inserts into `export_links`. Audit `tenant.export`.
  - `GET` on the same route is token-authenticated. `spendExportToken` (229-257) spends the link and writes `tenant.export_downloaded` in one batch; if the audit insert fails, the download is refused.
  - `buildTenantExport` (119-170) dumps about 60 tables as JSON. Blobs and secrets are excluded.
- **Proof:** `test:store-lifecycle`, `test:tenant-ops`, `test:platform-permissions`, `test:audit-hotfixes`. No drill.
- **Status:** Working. Verified: suite.
- **Gaps:** built synchronously in one 60 s request (will time out on large stores); JSON only; no list of past exports; the link is a bearer URL; media bytes excluded.

### 2.11 Offboard
- **Feature:** `components/platform/stores/OffboardDialog.js`; the operator types the store id.
- **Backend:** `POST /api/platform/tenants/[id]/offboard` (`app/api/platform/tenants/[id]/offboard/route.js:16`) → `offboardTenant` (`export.js:261-310`): set `status = suspended`; rotate both keys; cancel `subscriptions` in the control plane only; delete this store's `jobs`, `webhook_inbox` and `usage_events`. Audit `tenant.offboard`. The store database, tenant row, memberships, ledger and audit rows are kept.
- **Frontend effect:** same as suspended. The console shows **Suspended**, not "Offboarded".
- **States:** 400 if the typed id is wrong; a failure part-way says "Offboarding stopped part way" (no transaction; a retry is safe).
- **Proof:** `test:store-lifecycle`, `test:tenant-ops`, `test:provision`, `test:platform-permissions`. No drill.
- **Status:** Partial. Verified: suite.
- **Gaps:** **no offboarded state**, so the card still offers **Resume** on a store whose subscription is cancelled and keys rotated; no final deletion (`turso-api.deleteDatabase` exists but nothing calls it) and no retention timer; no owner notice; the payment-provider subscription is not cancelled; the steps taken are not shown.

### 2.12 New store — `/platform/stores/new`
- **Feature:** `app/(console)/platform/stores/new/page.js`, `components/platform/stores/CreateStoreForm.js`.
- **What it does:** owner email, founder name, store name, address slug, Shopify store, optional app client id and secret (both or neither). Live checks (400 ms debounce): address free, Shopify store unused, email already has an account.
- **Backend:** `GET /api/platform/stores?check=1…` → `checkOperatorStore` (`lib/platform/operator-stores.js:97-117`). `POST /api/platform/stores` (`app/api/platform/stores/route.js:38`) → `createOperatorStore` (119-169): 503 without `SIGNUP_STORE_DOMAIN` or a database driver; 20 creates per operator per hour; inserts a `signups` row (`source='operator'`); queues `provision_store`. Audit `tenant.provision {via:"operator-form"}`.
- **Proof:** `test:operator-create-store`, `test:platform-permissions`; `drill:operator-create-store` steps 1, 5, 6.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no plan choice (starts on Free); no custom domain; no bulk create; the back link reads "Platform operations" but goes to Stores.

### 2.13 New store progress and done screen — `?signup=sgn_…`
- **Feature:** `components/platform/stores/CreateStoreProgress.js`.
- **What it does:** polls every 1.5 s; shows the steps; on failure offers Try again and the store's row; when done shows invite state, address, app state, the redirect URL to copy, Resend invite, Create another.
- **Backend:**
  - `GET /api/platform/stores?signup=` → `operatorStoreStatus` (`operator-stores.js:180-214`). **A GET with a side effect:** it runs the due job inline for up to 50 s.
  - The job (`lib/platform/signup-provision.js`) runs `runProvision` (`lib/platform/provision.js:402-575`): `create_db` → `apply_schema` → `content_mode` → `seed_defaults` → `register_tenant` → `init_billing` → `record_onboarding`. Turso Platform API (`lib/platform/turso-api.js`). Retries at 5 s, 15 s, 45 s, 2 min, 5 min; a needs-operator failure sends one alert.
  - On finish: a 7-day owner invite by mail, an `invitations` row, audit `tenant.provisioned` and `team.invite_created`.
- **Frontend effect:** the founder gets the invite and lands in `/admin/onboarding`; the storefront shows "Opening soon" until first publish.
- **Proof:** `test:operator-create-store`, `test:signup-provision`, `test:provision`, `test:turso-api`; `drill:operator-create-store` steps 2–4.
- **Status:** Working. Verified: suite, drill. (Production hit one real failure on 2026-11-27: an old database with the same name; see `docs/SOP-NEW-STORE.md`.)
- **Gaps:** the failure words do not name the failed step; the invite email cannot be changed before resending.

### 2.14 Operator Shopify connect
- **Feature:** `GET /api/connect/shopify/start?tenant=<slug>` (`app/api/connect/shopify/start/route.js`) → `GET /api/connect/shopify/callback` (`app/api/connect/shopify/callback/route.js`).
- **Who:** start accepts a platform cookie through `verifyPlatformToken` (not `requireOperator`) or `CRON_SECRET` (`start/route.js:19-22`). The callback has no session; it is protected by a signed state, Shopify's HMAC and a shop match (`callback/route.js:77-99`).
- **What it does:** redirects to the store's custom-app authorise URL; the callback exchanges the code, stores the token pair, registers webhooks, queues the first sync, and renders a result page.
- **Backend:** `completeConnection` (`lib/platform/shopify-connect.js`). **No audit row.**
- **Proof:** `test:shopify-connect` §6, `test:platform-sync`, `test:first-sync`. `drill:connect` covers the founder flow, not this one.
- **Status:** Stub: an API with **no button** in the console. Verified: suite.
- **Gaps:** no UI; no audit row; the fail page renders `String(e.message)` (137-139); it skips the gate used everywhere else.

### 2.15 Domain registry
- **Feature:** API and CLI only: `app/api/platform/domains/route.js` (GET, POST), `lib/platform/domains.js`, `pnpm domain` (`scripts/domain.js`).
- **What it does:** claim a host (returns a DNS TXT challenge, or activates at once with `preVerified`), verify (real TXT lookup), remove, set primary.
- **Backend:** writes the `domains` table and `tenants.domains`; primary also writes `config.primary_host`. Audit `domain.claimed`, `domain.verified`, `domain.removed`, `domain.primary`.
- **Frontend effect:** an activated host serves the storefront. The merchant's `/admin/settings/domains` shows the rows and can run verify for its own hosts.
- **Proof:** `test:platform-core`, `test:tenant-ops`, `test:security`, `test:platform-permissions`. No drill.
- **Status:** Stub on the operator side. Verified: suite.
- **Gaps:** no operator UI (the route says "Console UI arrives with MC21/OP03"); the primary-host redirect is deferred; **two write paths**: Edit details (2.8) writes `tenants.domains` directly and skips verification; no TLS status; **nothing attaches the domain to Vercel**, so a verified custom domain still needs a manual Vercel step.

---

## 3. Onboarding

### 3.1 Signups & onboarding list — `/platform/onboarding`
- **Feature:** `app/(console)/platform/onboarding/page.js`, `components/platform/onboarding/OnboardingOps.js`, `OnboardingTable.js`.
- **What it does:** tabs with counts (Needs attention, In signup, Closed stores, Open stores, Lapsed or freed, All); "Stuck more than" 1, 6, 24 or 72 hours; search by exact email, store name, address or founder; sort Stuck longest or Newest; keyset paging; rows open the sheet.
- **Backend:** `GET /api/platform/onboarding` (`app/api/platform/onboarding/route.js:21`) → `listOnboarding` (`lib/platform/onboarding-ops.js:137`). Reads `signups`, `tenants`, `memberships`, `users`, `provision_runs`, `onboarding_progress`, `operator_notes`, `support_grants`. The progress snapshot is filled by the `onboarding_sweep` job.
- **Proof:** `test:operator-onboarding`, `test:platform-permissions`; `drill:operator-onboarding` steps 2, 8.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no total while searching; no CSV; no bulk actions; no date range; the table needs 960 px and scrolls sideways on phones.

### 3.2 Signup and store sheet, with help actions — `?s=signup:<id>|tenant:<id>`
- **Feature:** `components/platform/onboarding/SubjectSheet.js`.
- **What it shows:** status, the help actions that apply, signup facts, setup steps, live onboarding steps, team and pending invites, mail log, support history, notes, recent activity.
- **Backend:** `GET ?subject=` → `onboardingSubject` (`onboarding-ops.js:292`). `POST {action, subject}` dispatches to `ACTIONS` (737):

| Action | Lib (line) | Writes | Audit | Outside |
|---|---|---|---|---|
| Resume provisioning | `resumeForSubject` 408 | `signups`, `jobs`, `provision_runs` | `tenant.provision {resumed}` | Turso |
| Resend the email code | `resendSignupCode` 443 | `signups`, `platform_mail` | `signup.code_resent` | mail |
| Send sign-in help | `sendSigninHelp` 473 | `invitations` (reset, 1 h), `platform_mail` | `founder.signin_help_sent` | mail |
| Email an owner invite | `sendOwnerInvite` 548 | `invitations` (7 days), `signups.invite_status` | `team.invite_created` | mail |
| Open support access | `openSupportAccess` 569 | `support_grants` | `support.grant_created` | — |
| Close support access | `revokeSupportAccess` 582 | `support_grants.revoked_at` | `support.grant_revoked` | — |
| Free this address | `releaseSignupAddress` 656 | `signups` released, `provision_runs` superseded | `signup.address_released` | Turso (proves the database is gone) |
| Cancel this store setup | `cancelOperatorStore` 701 | `signups` released, `provision_runs` superseded | `signup.store_cancelled` | — |
| Add note | `addOperatorNote` 722 | `operator_notes` | `operator.note_added` | — |

- **Limits:** 5 help emails per store per hour. A mail that fails answers 502 "The email didn't go out".
- **Proof:** `test:operator-onboarding`, `test:operator-create-store`, `test:support-access`; `drill:operator-onboarding` steps 3–7.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** refusal texts point to a "Tenants panel" and "Provisioning panel" that no longer exist (`onboarding-ops.js:429, 483, 557, 700, 708, 709`); notes cannot be edited or deleted; raw action codes in the activity list; no undo for freeing an address; an orphaned database stays at Turso with no tool to remove it.

### 3.3 Self-serve signup (founder side)
- **Feature:** `app/(console)/signup/page.js` on the marketing host; `app/api/signup/route.js`, `app/api/signup/verify/route.js`, `app/api/signup/status/route.js`, `app/api/signup/resend/route.js`; `lib/platform/signup.js`.
- **Who:** anonymous founders, gated by `ff_self-signup` (off by default), the marketing host, configured mail and a store domain (`signupClosedAnswer`, `signup.js:492-508`). 5 per hour per IP.
- **What it does:** form → emailed 6-digit code → verify (queues `provision_store`) → status page → handoff into `/admin/onboarding`.
- **Proof:** `test:signup`, `test:signup-provision`; `drill:signup`.
- **Status:** Working. Verified: suite, drill. Closed in production until the flag is turned on.
- **Gaps:** always starts on Free (the plan picked on `/pricing` is dropped); no signup funnel figures.

### 3.4 Provisioning runs — `/platform/operations?tab=provisioning`
- **Feature:** `components/platform/operations/ProvisionRuns.js`.
- **What it does:** the last 20 runs with step pipelines; a failed run offers Resume, and Abandon behind a typed run id.
- **Backend:** `GET`/`POST /api/platform/provisions` (`app/api/platform/provisions/route.js:37, 45`). Abandon runs `compensateProvision` (`provision.js:659`): removes the tenant row and free subscription the run created; never deletes a database. Audit `tenant.provision {resumed | compensated}`.
- **Proof:** `test:platform-operations`, `test:signup-provision`, `test:provision`; `drill:platform-ops` step 4.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** last 20 only, no search or paging; no link from a run to its store; the API accepts `dbToken` but no UI sends it.

---

## 4. Billing

One screen, `/platform/billing` (`app/(console)/platform/billing/page.js`, `components/platform/billing/BillingConsole.js`), with six tabs. The tab and filters live in the URL. `GET /api/platform/billing` (`app/api/platform/billing/route.js`) runs `ensureDefaultPlans()` on **every read** (line 48): a write on a GET.

Plans today (`lib/platform/billing.js`): Free ₹0 (hidden from the public), Launch ₹9,999, Growth ₹24,999, Scale ₹60,000 a month; Enterprise is a contact card with no catalog row.

### 4.1 Overview tab
- **What it does:** MRR, live subscriptions, "Needs attention", whether Razorpay is set up; the exception queue; revenue by month (6 months).
- **Backend:** `billingOverview()` (`billing.js:702-747`). Exception kinds: `payment_trouble` (halted or paused), `past_grace`, `orphan_event` (ledger rows with no store), `cancel_failed`.
- **Proof:** `test:platform-billing`, `test:billing`; `drill:platform-billing` step 1.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no ARR, churn, cohorts or failed-payment rate; 6 months only, no export; exceptions cannot be acknowledged or assigned; "Razorpay set up" ignores the webhook secret (`lib/platform/razorpay-billing.js:10-11` vs `73-74`); no dunning view.

### 4.2 Subscriptions tab
- **What it does:** paged table (50), search by store, filter by status and plan; `?store=` pins one store and opens Start if it has no live row.
- **Backend:** `GET ?view=subscriptions` → `listSubscriptions()` (`billing.js:411-453`).
- **Proof:** `test:platform-billing`; drill step 3.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no CSV, sort or MRR per row; no billing contact; no link to the Razorpay dashboard.

### 4.3 Start a plan / change plan
- **What it does:** pick a store and a plan. Free is active at once. Paid creates a Razorpay subscription and shows the founder's payment link **once**. On a change, a local row ends now; a Razorpay row is cancelled at cycle end (or now if never paid).
- **Backend:** `POST {action:"start"}` → `startSubscription()` (`billing.js:254-338`). Mirrors the plan into Razorpay once per version; one batch ends old rows and inserts the new one; a unique index (migration 0016) makes a double-click answer 409 `BILLING_CONFLICT`. Audit `billing.start`, `billing.start_failed`, `billing.cancel_failed`. Razorpay `/v1/plans`, `/v1/subscriptions`.
- **States:** 422 unknown or same plan; 503 `BILLING_UNCONFIGURED`; 502 `PROVIDER_ERROR` (nothing written).
- **Proof:** `test:platform-billing`, `test:billing`; drill step 3 (free only).
- **Status:** Working for free plans. Paid paths are proven only against a Razorpay stand-in. Verified: suite.
- **Gaps:** **no proration, and an upgrade between paid plans can bill twice** (old runs to cycle end while the new one charges) (`billing.js:334`); no trials, coupons or per-store price; no resend of the payment link; no email to the founder; no GST fields.

### 4.4 Extend grace
- **What it does:** 1–30 days from the later of now and the current grace end; a reason is required. Only on the store's newest row, for halted, cancelled or expired.
- **Backend:** `extendGrace()` (`billing.js:363-376`). Audit `billing.grace`. Default grace 7 days (`lib/billing-state.js:10`; env `PLATFORM_BILLING_GRACE_DAYS`).
- **Proof:** `test:platform-billing`; drill step 3.
- **Status:** Working. Verified: suite, drill.

### 4.5 Cancel subscription
- **What it does:** Razorpay: at cycle end or now. Local: ends now and starts grace. Reason optional.
- **Backend:** `cancelSubscription()` (`billing.js:384-403`). Audit `billing.cancel` or `billing.cancel_failed`.
- **Proof:** `test:platform-billing`; drill step 3.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no undo or reactivate; no refunds from the console; **no merchant-side cancel** (4.11).

### 4.6 Plans tab
- **What it does:** every version with price, features, subscriber count. New version (new id or from an existing plan); Retire.
- **Backend:** `createPlanVersion()` (`billing.js:114-130`) inserts version+1 and retires every earlier version; `retirePlanVersion()` (134-140). Audit `billing.plan_version`, `billing.plan_retired`.
- **Frontend effect:** `/pricing` and the landing page read `listPublicPlans()` live, so a new version shows **immediately**.
- **Proof:** `test:platform-billing`, `test:billing`, `test:marketing`; drill step 2.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no public/private flag per plan (an operator-made enterprise plan would appear on `/pricing`); no draft or scheduled launch; no bulk move of pinned subscribers; INR only; feature keys are free text tied to nothing.

### 4.7 Billing events tab
- **What it does:** the ledger, 50 a page; filters for store, "No store", type, month.
- **Backend:** `listBillingEvents()` (`billing.js:457-489`). Rows are written only by the webhook.
- **Proof:** `test:platform-billing`; drill step 4.
- **Status:** Working, read-only. Verified: suite, drill.
- **Gaps:** no CSV; no raw payload; an orphan event cannot be attached to a store; no invoice or receipt per charge.

### 4.8 Overrides tab
- **What it does:** per-store entitlement overrides with a reason and an expiry; set, edit, clear.
- **Backend:** `setOverride()` / `clearOverride()` (`billing.js:607-628`). Audit `billing.override`, `billing.override_cleared`. `entitlementsFor()` merges them (633-645).
- **Proof:** `test:platform-billing`, `test:billing`; drill step 5.
- **Status:** Working as data. **Its effect is cosmetic**, because limits are not enforced (4.11). Verified: suite, drill.

### 4.9 Platform Razorpay webhook
- **Feature:** `POST /api/platform/billing/webhook` (`app/api/platform/billing/webhook/route.js`), public, HMAC against `PLATFORM_RAZORPAY_WEBHOOK_SECRET`.
- **What it does:** stores the receipt, queues `billing_apply`. `applyBillingEvent` (`billing.js:512-584`) dedupes, appends to `billing_events`, maps the status, guards against out-of-order events, starts or clears the grace clock, matches refunds, then `syncTenantBillingSnapshot`.
- **Proof:** `test:billing` (lifecycle, replay, refund, out-of-order, grace, orphans).
- **Status:** Working against the stand-in; not live (no keys). Verified: suite.
- **Gaps:** no webhook health view; `payment.failed` and `invoice.*` ignored; no dunning email.

### 4.10 Costs tab
- **Feature:** `GET`/`POST /api/platform/costs` (`app/api/platform/costs/route.js`), `lib/platform/costs.js`.
- **What it does:** enter the month's bills (compute, db, mail, ai, other); see bills total, unallocated amount, per-store allocated cost against a budget.
- **Backend:** `costReport()` (`costs.js:127-171`) opens **every active store's database** to measure orders, events, notifications, media bytes and products; reads `jobs` and `usage_events`. Audit `costs.inputs`, `costs.budget`.
- **States:** the GET has **no try/catch** (`costs/route.js:18-24`): a control-plane error is an unhandled 500.
- **Proof:** `test:platform-billing`; drill step 6.
- **Status:** Partial (will not scale). Verified: suite, drill.
- **Gaps:** no margin per store (revenue minus cost); no trend; a budget only shows a badge; no export.

### 4.11 How billing reaches stores
- The snapshot `tenants.config.billing` is pushed after every change (`billing.js:651-666`) and read by `lib/billing-state.js`.
- **No snapshot:** full service. New stores start on Free (`provision.js:540-555`).
- **Grace:** full service; a warning on the store's Billing page only.
- **Degraded:** checkout paused (`lib/commerce/adapter.js:37-46`, `app/api/checkout/route.js:331-336`); first publish blocked (`lib/documents/publish.js:116, 436`).
- **Plan limits (`orders_per_month`, `staff_seats`, `campaigns`) are not enforced anywhere.** They are meters with an 80% warning (`lib/billing-state.js:38-56`, `components/admin/billing/BillingPanel.js:121`: "Going over a limit warns you; it never stops a sale").
- **Merchants can only subscribe or change plan** (`app/api/admin/billing/route.js:26-61`). They cannot cancel, although the Terms say "Cancel any time from billing" and `/pricing` says "cancellable any time".
- No invoices, receipts, dunning emails, coupons or trials exist anywhere.

---

## 5. Controls

### 5.1 Feature flags — `/platform/flags`
- **Feature:** `app/(console)/platform/flags/page.js`, `components/platform/flags/FlagsScreen.js`, `app/api/platform/flags/route.js`, `lib/platform/flags.js`.
- **What it does:**
  - **List and search:** key, description, state in words, critical badge, expiry, last change.
  - **Create or edit:** key (`ff_` + slug), description, default, critical, expiry. `ff_checkout` and `ff_self-signup` refuse an expiry.
  - **Store overrides** (side sheet): per-store on/off.
  - **History** (side sheet): the last 50 audit rows for the flag.
  - **Emergency disable:** default off and **every store override cleared**.
  - **Delete:** states what the code falls back to.
- **Backend:** `setFlag()` (115-142), `setFlagOverride()` (168-184), `emergencyDisable()` (145-156), `deleteFlag()` (158-164), `flagHistory()` (187-195). Table `feature_flags`. Audit `flags.set`, `flags.override`, `flags.emergency_disable`, `flags.delete`. Non-critical flags are cached up to 30 s per process; critical ones are re-read each time.
- **Proof:** `test:flags-incidents`; `drill:flags-incidents` step 5.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** **no catalog of the flags the code reads**: a kill switch does not exist on the screen until someone types its exact key; per-store targeting only (no percentage or segment); no scheduled change; emergency disable cannot be undone; no typed confirmation for critical kills.

**Every flag the code reads:**

| Flag | When missing | What it gates | Where |
|---|---|---|---|
| `ff_checkout` | on | `POST /api/checkout` answers 503. The checkout page still renders. | `app/api/checkout/route.js:338-349` |
| `ff_self-signup` | **off** | Self-serve signup; `/pricing` "Get started" target | `lib/platform/signup.js:46, 497-503` |
| `ff_theme-packages` | on | Uploaded theme packages (flagships keep rendering) | `lib/themes/live-package.js:29-35` |
| `ff_plugin-<id>` | on | Per-app kill switch: install refused, blocks hidden, deliveries and sweeps skipped | `lib/plugins/catalog.js:52`, `installs.js:65-84`, `placement.js:46` |
| `ff_plugin-reviews` | **off when unreadable** | Reviews write page, `POST /api/reviews`, all-reviews page | `lib/reviews/store.js:51-58` |
| `ff_plugin-subscriptions` | on | Subscription pricing on products | `lib/subscriptions/pricing.js:58` |
| `ff_plugin-whatsapp` | on | WhatsApp deliveries | first-party manifest |
| `ff_plugin-shiprocket` | on | Shiprocket sweep and app | `lib/plugins/first-party/shiprocket/sweep.js:39` |
| `ff_plugin-ai-copilot` | on | AI copilot (403 when off) | `lib/ai/copilot.js:13, 85` |
| `ff_plugin-trust-badges` | on | Trust badges app | first-party manifest |
| `ff_plugin-custom-<16hex>` | on | Each merchant custom app | `lib/plugins/catalog.js:47-52` |

### 5.2 Incidents — `/platform/incidents`
- **Feature:** `app/(console)/platform/incidents/page.js`, `components/platform/incidents/IncidentsScreen.js`, `app/api/platform/incidents/route.js`, `lib/platform/incidents.js`.
- **What it does:**
  - **List:** open first, then resolved; filter by scope (all, platform-wide, one store).
  - **Open:** title, scope, optional public message (with a live banner preview), internal note.
  - **Post update:** replaces the public message.
  - **Edit internal note.**
  - **Resolve:** optional closing message; cannot be reopened.
  - **Timeline:** built from the audit log.
- **Backend:** `openIncident()` (77-97), `postIncidentUpdate()` (100-109), `editInternalNote()` (112-118), `resolveIncident()` (121-132), `incidentTimeline()` (145-163). Table `incidents`. Audit `incident.open`, `incident.update`, `incident.resolve`; the internal note text is never audited.
- **Frontend effect:** a banner in every affected store console, including sign-in and invite pages (`lib/admin/notices.js:23-30`); an "Open incident" badge on the Stores list. Shoppers see nothing.
- **Proof:** `test:flags-incidents`; `drill:flags-incidents` steps 1–4.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** **no public status page**; no email or webhook to merchants; no severity or lifecycle states; no reopen, search or export; not linked to maintenance mode.

---

## 6. Operations

`/platform/operations` (`app/(console)/platform/operations/page.js`, tabs in `components/platform/operations/OperationsTabs.js:16-22`): Queues, Provisioning runs (3.4), Privacy, Themes, Case studies.

### 6.1 Queues tab
- **Feature:** `components/platform/operations/Queues.js`, `app/api/platform/queues/route.js`.
- **What it does:** four stat cards (jobs waiting with the oldest wait, running, dead, webhooks waiting); tables of unfinished jobs and webhook-inbox rows, dead first; "Dead letters only"; Refresh; **Retry** and **Discard** on dead rows; **Run due jobs now**.
- **Backend:** `GET /api/platform/queues?limit=50`; `POST {action: replay | discard | tick}`. `replayJob` (`lib/platform/jobs.js:273-283`), `replayInbox` (325-348), `discardJob` (353-362), `discardInbox` (364-373), `runDueJobs({limit:25, budgetMs:50000})`. Tables `jobs`, `webhook_inbox`. Payloads are never selected; `last_error` is scrubbed. Audit `queue.replay`, `queue.discard`, `queue.tick`.
- **Proof:** `test:jobs`, `test:platform-operations`, `test:platform-permissions`; `drill:platform-ops` step 3.
- **Status:** Working for basic inspection and retry. Verified: suite, drill.
- **Gaps:** no job detail (payload, history, full error); no filter by type or store (the API takes `tenant`, the UI never sends it); no bulk actions; stuck leased or long-pending jobs cannot be forced or cancelled; **the newest 50 rows are fetched then filtered in the browser, so older unfinished jobs can be hidden**; discarded rows are not viewable; no tick-lag indicator.

### 6.2 Job system
- **Worker:** `lib/platform/worker.js`. Each job runs inside its store's context. Failure backs off from 60 s to 1 h with jitter; after 5 attempts the job is dead and a critical alert fires (`jobs.js:251-270`). Leases are atomic, 120 s (`jobs.js:95-112`). A suspended store's jobs are held and die after 7 days.
- **Tick:** `app/api/jobs/tick/route.js`, authorised by `cronAuthorized` (`lib/cron-auth.js:16-26`): Bearer `CRON_SECRET` in production. Each tick queues `onboarding_sweep` and `plugin_sweep` (once per 10 minutes), runs due jobs (25, 50 s budget), and prunes old rows on about 5% of ticks.
- **Schedules (`vercel.json`):** tick every minute; `app/api/jobs/sync-shopify/route.js` daily at 03:00; `app/api/jobs/forward-events/route.js` daily at 03:30. `app/api/jobs/sync-catalog/route.js` has no cron.
- **Proof:** `test:jobs`, `test:platform-ops`, `test:plugin-sweeps`, `test:plugin-webhooks`.
- **Status:** Working backend. Verified: suite.
- **Gaps:** no view of tick health; the janitor routes are curl-only.

**Every job type:**

| Type | Queued by | Handler (`worker.js`) |
|---|---|---|
| `shopify_push` | `lib/shopify-push.js:331` | 118 |
| `forward_event` | `lib/events.js:428` | 122 |
| `webhook_apply` | `app/api/shopify/webhooks/route.js:77`, `app/api/razorpay/webhook/route.js:143`, `replayInbox` | 131 |
| `payment_confirm` | `lib/payment-settle.js:115` | 133 |
| `send_notification` | `lib/notifications.js:56` | 139 |
| `cod_otp_redact` | `lib/checkout/cod-otp.js:223` | 144 |
| `billing_apply` | `app/api/platform/billing/webhook/route.js:35` | 151 |
| `catalog_sync` (long) | `lib/platform/sync-jobs.js:44` | 168 |
| `document_schedule` | `lib/documents/schedule.js:225` | 195 |
| `search_reindex` | `lib/sync.js:379`, `lib/catalog/search-reindex.js:386` | 200 |
| `provision_store` (long) | `lib/platform/signup-provision.js:248` | 204 |
| `plugin_fanout` | `lib/plugins/events.js:59` | 212 |
| `plugin_delivery` (budgeted) | `lib/plugins/events.js:47` | 216 |
| `onboarding_sweep` (long) | `lib/onboarding/snapshot.js:122` (tick) | 220 |
| `plugin_sweep` (long) | `lib/plugins/sweeps.js:132` (tick) | 224 |
| `courier_refetch` | `app/api/parcel-updates/route.js:75` | 229 |

### 6.3 Privacy requests tab
- **Feature:** `components/platform/operations/Privacy.js`, `app/api/platform/privacy/route.js`.
- **What it does:** every active store's privacy requests, newest first, with no shopper PII; "Open only"; "Carry out" needs the store's name typed.
- **Backend:** GET reads each store's `privacy_requests` (30 per store). POST `redact` runs `redactCustomer` in the store's database (scrubs `orders`, `events`, addresses, notifications). Audit `privacy.redact` with counts only.
- **Proof:** `test:platform-operations`, `test:privacy`, `test:tenant-ops`; `drill:platform-ops` step 5.
- **Status:** Working for manual erasure. Verified: suite, drill.
- **Gaps:** active stores only; 30 per store, no paging or search; a data-access request can only be marked done (no export for the shopper); no SLA or overdue marker; no whole-store erasure.

### 6.4 Themes tab
- **Feature:** `components/platform/operations/Themes.js`, `app/api/platform/themes/route.js`. Read-only.
- **What it does:** the kit catalogue and every store's theme pin, with whether a newer version exists.
- **Proof:** `test:platform-operations`, `test:theme-switch`, `test:flagship-themes`; `drill:platform-ops` step 6.
- **Status:** Working as a view. Verified: suite, drill.
- **Gaps:** no link to the store; no "upgrade available" filter; the operator cannot push an upgrade or roll back; one read per store.

### 6.5 Case studies tab
- **Feature:** `components/platform/operations/CaseStudies.js`, `app/api/platform/case-studies/route.js`, `lib/platform/case-studies.js`.
- **What it does:** draft, edit, publish, archive, delete. Publishing is blocked until consent, period, method, at least one before/after result, limitations and confounders are filled (lines 23-36). Saving always unpublishes.
- **Frontend effect:** published studies appear on the marketing host at `/customers` and `/customers/[slug]`.
- **Backend:** table `case_studies`. Audit `case_study.save`, `case_study.publish`, `case_study.delete`.
- **Proof:** `test:case-studies`. No drill.
- **Status:** Working. Verified: suite.
- **Gaps:** no image upload, preview or SEO fields; consent is free text.

---

## 7. Support access

### 7.1 Open a grant
- **Feature:** the card on the store page (`components/platform/support/SupportAccessCard.js`) and an action in the onboarding sheet.
- **What it does:** a reason (5+ characters) and a duration (1, 4, 8, 24 or 72 hours).
- **Backend:** `POST /api/platform/support {action:"grant"}` (`app/api/platform/support/route.js:54-60`) → `createSupportGrant` (`lib/platform/support.js:31-50`). Table `support_grants`. Audit `support.grant_created`. `mailSupportOpened` emails the store's owners and admins (216-242).
- **Frontend effect:** a warning banner in the store console naming the operator, reason and end time; Settings → Team shows the grant and "End access".
- **Proof:** `test:support-access`, `test:security`, `test:platform-permissions`; `drill:support-access` step 1.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no merchant approval; read-only is the only scope; no ticket field; no extend; no email when it closes; a second grant can be opened at the same time.

### 7.2 Enter the store console
- **Feature:** `components/platform/support/EnterConsole.js`.
- **What it does:** mints a 60-second single-use token (`mintSupportEntry`, `support.js:263-280`), posts it to the store's own host (`app/api/admin/support-entry/route.js`), which swaps it for a `__Host-support` session lasting the shorter of the grant and 12 h.
- **Backend:** refuses bootstrap (403), a missing grant (409), a store with no domain (409). Audit `support.entry_issued`, `support.entered`. In the store, `supportActor` (`lib/admin-auth.js:114-125`) checks the session against the open grant on every request; the actor is `operator-support` with the `support` role, read-only.
- **Frontend effect:** the operator sees the store console with the support nav, "Platform support access · read-only", PII redacted.
- **Proof:** `test:support-access`, `test:support-reads`, `test:permissions`; `drill:support-access` steps 2–3.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** what the operator views is not audited (only entry is); the operator shows as a raw id in the store's account menu; **see "Possible defects": the older same-host path accepts any `_platform` cookie.**

### 7.3 Close a grant; list open grants — `/platform/support-access`
- **Feature:** `app/(console)/platform/support-access/page.js`, `components/platform/support/OpenGrants.js`.
- **What it does:** every open grant across stores, soonest to end first; Close behind a confirmation.
- **Backend:** `GET /api/platform/support?view=open`; `POST {action:"revoke"}` → `revokeSupportGrant` (`support.js:66-81`) revokes the grant and every session under it. Audit `support.grant_revoked`. The merchant can also end it (`app/api/admin/support-access/route.js`).
- **Proof:** `test:support-access`; `drill:support-access` steps 4–6.
- **Status:** Working. Verified: suite, drill.
- **Gaps:** no history or search across stores; no filter by operator; no export.

### 7.4 Support CLI
- `pnpm support -- grant | revoke | list` (`scripts/support-grant.js`). The actor is `cli`; owners are not emailed. **Status:** Working. Verified: code-read.

---

## 8. Observability

### 8.1 Audit log
- **Backend:** `lib/platform/audit.js`: insert-only, secret-like keys redacted, 2 KB diff cap; `listAudit` with filters and a cursor (77-108). Table `audit_log`.
- **Where it shows:** the store console's Settings → Audit; in the operator console only the store page's last 20 rows and the flag and incident timelines.
- **Not audited:** sign-out, operator creation, the operator Shopify connect, alert sends.
- **Status:** Partial: written everywhere, but **the operator console has no audit screen**. Verified: code-read.
- **Gaps:** platform-scope rows (operator logins, queue ticks) are visible nowhere; no search, export, SIEM forwarding, retention policy or tamper evidence.

### 8.2 Health
- **Feature:** `app/api/health/route.js`, API only. Anonymous callers get status and time; with `CRON_SECRET` it returns per-store checks (database, Typesense, order and event queues, errors in 24 h); `?all=1` aggregates the fleet.
- **Proof:** `test:platform-ops`, `test:hardening`.
- **Status:** Stub (API-only). Verified: suite.
- **Gaps:** no health dashboard, no public status page, no uptime history.

### 8.3 Error reporting
- **Feature:** `instrumentation.js` captures unhandled server errors; `app/api/errors/route.js` takes client errors (10 per minute, 8 KB). `lib/errors.js` fingerprints them into each store's `app_errors` table and alerts at most once per fingerprint per hour.
- **Proof:** `test:hardening`.
- **Status:** Partial: captures and alerts, no viewer. Verified: suite.
- **Gaps:** no operator screen for errors; errors live per store, so there is no fleet view; the platform console's own error page reports nothing.

### 8.4 Alerts
- **Feature:** `lib/alerts.js`: `sendAlert` logs `[ALERT:sev]` and posts Slack-style JSON to `ALERT_WEBHOOK_URL` when set. `pnpm alert:test` sends a test.
- **Senders:** dead jobs, Shopify push failures and mismatches, event forwarding failures, daily digests, app uninstalled, refused Shopify tokens, new errors, signups that need an operator.
- **Proof:** `test:platform-ops`, `test:jobs`, `test:hardening`.
- **Status:** Partial: one webhook, no UI; in production no webhook is set, so alerts only reach the logs. Verified: suite.
- **Gaps:** one destination, no routing, no acknowledgement, no in-console inbox or history.

---

## 9. Marketing site

Rendered only on platform hosts (`PLATFORM_SITE_HOSTS`, `lib/platform-site.js:11-23`); any other host answers not-found. Chrome: `components/site/SiteNav.js`, `SiteNavBar.js`. All public.

| Page | What it shows | Data | Proof | Status and notes |
|---|---|---|---|---|
| `/` | `components/site/MarketingHome.js`: hero deck, sections, app-cost calculator, pricing teaser, Enterprise card | `listPublicPlans()`; copy in `components/site/landing-copy.js` | `test:marketing` | Working. Its CTAs link to `/signup` even when signup is closed. |
| `/pricing` | Launch, Growth, Scale cards; Enterprise with the lead form | `listPublicPlans`; "Get started" target follows `ff_self-signup` | `test:marketing`; `drill:signup` step 3 | Working. The chosen plan is not carried into signup. |
| `/signup` | Closed, unavailable, or the signup flow | 3.3 | `drill:signup` | Working |
| `/contact` | "Talk to us" lead form | `app/api/leads/route.js` | `test:marketing` | Working |
| `/templates` | Kits from the live registry plus two hard-coded "planned" cards | `lib/themes/kits` | `test:marketing` | Working, static |
| `/customers`, `/customers/[slug]` | Published case studies | 6.5 | `test:case-studies` | Working |
| `/integrations` | A hard-coded status list | static | none | Says "Razorpay Subscriptions … live", true only with keys set |
| `/trust` | A hard-coded list of controls | static | none | Hard-codes "406 checks" |
| `/verticals/nutrition`, `/verticals/beauty` | Vertical landing pages | static | none | Not in the sitemap |
| `/legal/terms`, `/legal/privacy` | Platform terms and privacy | static | none | Terms promise "Cancel any time from billing" (no such button). Not in the sitemap. |
| `robots.js`, `sitemap.js` | Platform branches | | | The sitemap lacks verticals, legal pages and case-study slugs |

### 9.1 Leads
- **Feature:** `components/site/LeadForm.js` → `POST /api/leads` (`app/api/leads/route.js`).
- **What it does:** name, email, store URL, message and a separate marketing opt-in (off by default). 5 per hour, with a honeypot field.
- **Backend:** inserts into `leads`; emails a copy to `PLATFORM_SUPPORT_EMAIL`. No audit row.
- **Proof:** `test:marketing`. No drill.
- **Status:** Partial: capture works, but **operators have no screen or API to read leads**. Verified: suite.
- **Gaps:** a leads inbox with status and owner; export and deletion; consent withdrawal; CRM sync.

---

## Routes with no UI

- `GET /api/platform/tenants/[id]`: the page reads server-side.
- `GET`/`POST /api/platform/domains`: CLI only.
- `GET /api/connect/shopify/start` and its callback: no console button.
- `GET /api/platform/support` with no `view`: nothing calls it.
- `POST /api/platform/provisions` with `dbToken`: no UI sends it.
- `GET /api/platform/queues?tenant=`: no UI control.
- `GET /api/platform/overview` per-store `release`, `kit`, `migrationHead`: returned, never shown.
- `/api/jobs/tick`, `/api/jobs/sync-shopify`, `/api/jobs/forward-events`, `/api/jobs/sync-catalog`: cron or curl only.
- `/api/health`: monitors only.
- `POST /api/platform/billing/webhook`: Razorpay only (by design).
- Data with no reader: the `leads` table; `usage_events` beyond the Costs allocation; `ENTERPRISE_PLAN.id`.

## UI with no working backend

- The word, badge and count "Offboarded" (`components/platform/stores/storesWords.js:10`, `stores-list.js:174`): nothing ever sets that status.
- **Resume** on an offboarded store (`LifecycleCard.js:321`).
- Refusal texts that point to a "Tenants panel" and a "Provisioning panel".
- The Shopify callback fail page says "restart the connect flow from the platform console", which has no connect button.
- The dead-letter alert runbook mentions a `pnpm` replay command that does not exist (`jobs.js:260`).
- `/platform/stores` answers 404.

---

## Enterprise gaps: ranked

Size: S is under a day, M is a few days, L is a week or more.

| # | Gap | Area | Why it matters | Size |
|---|---|---|---|---|
| 1 | No operator roles and no operator management (list, invite, disable, reset password or 2FA) | Access | Anyone with console access can erase data, move money or kill checkout; staff cannot be added or removed without a terminal | L |
| 2 | Plan limits are not enforced | Billing | The plans differ only in price; a Launch store can run Scale volumes | M |
| 3 | Merchants cannot cancel, though Terms and Pricing say they can | Billing | A broken promise in a legal document | S |
| 4 | Upgrades between paid plans can double-bill; no proration | Billing | Money error on the first real upgrade | M |
| 5 | No offboarded state; Resume is offered after offboarding; no deletion or retention | Stores | A cancelled store can be switched back on by one click; data is kept forever | M |
| 6 | Domains: no operator UI, two write paths (one unverified), nothing attaches the host to Vercel | Stores | Custom domains are a core promise; today they need a CLI and a manual Vercel step | L |
| 7 | Leads are captured but cannot be seen | Marketing | Sales enquiries depend on one email arriving | S |
| 8 | No platform audit screen; platform-scope rows are invisible | Observability | "Who did what" cannot be answered without database access | M |
| 9 | Job tooling: no detail, filters, bulk actions or force; old unfinished jobs can be hidden | Operations | Operators cannot debug a stuck order push or sync from the console | M |
| 10 | No flag catalog: kill switches are invisible until typed | Controls | In an incident nobody knows the key to type | S |
| 11 | No public status page; no incident email to merchants | Controls | Merchants learn of incidents only by opening their console | M |
| 12 | No invoices, receipts, GST fields or dunning emails | Billing | Indian B2B buyers need a GST invoice; failed payments go unannounced | L |
| 13 | No trials, coupons, private plans or per-store pricing | Billing | Enterprise deals cannot be represented without appearing on `/pricing` | M |
| 14 | No health dashboard, error viewer or alert inbox; alerts unrouted (and unset in production) | Observability | Problems are found by merchants first | L |
| 15 | No SSO, passkeys, recovery codes, session list or "sign out everywhere" | Access | Standard enterprise security asks | M |
| 16 | Support access: no merchant approval, views not audited | Support | Trust: the merchant cannot see what support looked at | M |
| 17 | Export is synchronous and JSON-only; no export history | Stores | Times out on large stores | M |
| 18 | Fleet strip, Costs and Themes open every store's database on each load | Scale | Slows down with every store added | M |
| 19 | No bulk actions or CSV export on any list | All | Routine at more than a handful of stores | M |
| 20 | Plan chosen on `/pricing` is dropped at signup; CTAs ignore closed signup | Marketing | Leaks intent at the top of the funnel | S |
| 21 | Shopify connect for operators has no button and no audit row | Stores | The SOP needs a hand-typed URL | S |
| 22 | Revenue analytics (ARR, churn), margin per store, webhook health | Billing | No view of the business | M |
| 23 | Privacy: no shopper data-access export, no SLA marker, active stores only | Operations | Legal duty has a deadline | M |
| 24 | Flags: no percentage or segment targeting, no restore after emergency disable | Controls | Safer rollouts | M |
| 25 | Maintenance and suspend cannot be scheduled; no fleet-wide maintenance | Stores | Planned work needs a person awake | S |
| 26 | Sitemap gaps; hard-coded claims on Trust and Integrations | Marketing | SEO and accuracy | S |

## Possible defects to verify

None of these has been reproduced yet. Each needs a look at the code and a local run.

1. **Support path accepts the bootstrap cookie and misattributes the actor.** The older same-host path in `supportActor` (`lib/admin-auth.js:120-124`) is reported to accept any valid `_platform` cookie, bootstrap included, when the store has an open grant, and to attribute the actor to whoever opened the grant. The cross-host path refuses bootstrap. Security; check first.
2. **"Razorpay set up" ignores the webhook secret** (`lib/platform/razorpay-billing.js:10-11` vs `73-74`): with keys but no webhook secret, every webhook is refused while the screen says set up.
3. **Costs GET has no try/catch** (`app/api/platform/costs/route.js:18-24`): an unhandled 500.
4. **Alert severity spelling:** `jobs.js:196` sends "warning" but the emoji map in `lib/alerts.js:12, 25` knows "warn", so those alerts look critical.
5. **Stale panel names** in onboarding refusals (`onboarding-ops.js:429, 483, 557, 700, 708, 709`).
6. **"Offboarded" dead UI** and **Resume after offboard** (see 2.11).
7. **The Shopify callback fail page renders a raw exception message** (`app/api/connect/shopify/callback/route.js:137-139`).
8. **Trust page hard-codes "406 checks"** (`app/(storefront)/trust/page.js`).
9. **Marketing CTAs link to `/signup` when signup is closed** (`SiteNavBar.js:189, 230`; `MarketingHome.js:251, 291, 503`).
10. **Sitemap** lacks verticals, legal pages and case-study slugs (`app/sitemap.js:12`).
11. **`GET /api/platform/billing` writes** (`ensureDefaultPlans` on every read) and **`GET /api/platform/stores?signup=` runs a job** for up to 50 s.
12. **TOTP "shown once" text** is not true until enrolment is confirmed (1.2).
13. **Queues can hide old unfinished jobs** behind the newest 50 rows (6.1).
