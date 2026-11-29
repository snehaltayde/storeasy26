// Platform OPERATOR auth — distinct from the per-tenant merchant console auth
// (lib/admin-auth.js). Since Session 26 (OP01): individual operator users with
// mandatory TOTP and short revocable sessions (kind "operator" — a merchant
// session can never pass here). BOOTSTRAP fallback: while NO active operator
// user exists, the legacy PLATFORM_ADMIN_PASSWORD derived token still works
// (create the first operator with `pnpm operator:create` to switch it off).
// Edge-safe: verification is crypto.subtle + a control-plane lookup.

import { platformConfigured } from "./control.js";
import { verifySession, operatorsExist } from "./sessions.js";

export const PLATFORM_COOKIE = "_platform";

async function sha256Hex(s) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingEq(a, b) {
  const A = String(a ?? "");
  const B = String(b ?? "");
  if (!A.length || !B.length) return false;
  let diff = A.length ^ B.length;
  const n = Math.max(A.length, B.length);
  for (let i = 0; i < n; i++) diff |= (A.charCodeAt(i % A.length) || 0) ^ (B.charCodeAt(i % B.length) || 0);
  return diff === 0;
}

const operatorPassword = () => process.env.PLATFORM_ADMIN_PASSWORD || "";

export const platformAdminConfigured = () => Boolean(operatorPassword());

export const platformSessionToken = () => sha256Hex(`storeasy-platform|${operatorPassword()}`);

async function verifyLegacyPlatformToken(cookieValue) {
  if (!platformAdminConfigured() || !cookieValue) return false;
  return timingEq(cookieValue, await platformSessionToken());
}

export async function verifyPlatformToken(cookieValue) {
  if (!cookieValue) return false;
  if (platformConfigured()) {
    const s = await verifySession(cookieValue, "operator");
    if (s) return true;
    // Bootstrap only: the shared password dies with the first operator user.
    // S53 (audit A3): a lookup FAILURE denies — it never reads as "no
    // operators yet" and resurrects the shared password.
    let haveOperators;
    try {
      haveOperators = await operatorsExist();
    } catch {
      return false;
    }
    if (!haveOperators) return verifyLegacyPlatformToken(cookieValue);
    return false;
  }
  return verifyLegacyPlatformToken(cookieValue);
}

// Phase 1 line 8: who the operator is, so audit rows name the real person.
// -> { id } for a live operator session (the user's id), { id: "bootstrap" }
// for the shared-password token while no operator user exists, else null.
// The same rules as verifyPlatformToken: a lookup failure denies.
export async function platformOperator(cookieValue) {
  if (!cookieValue) return null;
  if (platformConfigured()) {
    const s = await verifySession(cookieValue, "operator");
    if (s) return { id: s.userId };
    let haveOperators;
    try {
      haveOperators = await operatorsExist();
    } catch {
      return null;
    }
    if (haveOperators) return null;
  }
  return (await verifyLegacyPlatformToken(cookieValue)) ? { id: "bootstrap" } : null;
}

export async function checkPlatformPassword(password) {
  if (!platformAdminConfigured() || typeof password !== "string") return false;
  const a = await sha256Hex(`pw|${password}`);
  const b = await sha256Hex(`pw|${operatorPassword()}`);
  return timingEq(a, b);
}
