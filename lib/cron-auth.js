// The job secret (CRON_SECRET) check shared by /api/jobs/*, /api/health and
// /api/connect/shopify/start. Production requires Authorization: Bearer <CRON_SECRET>;
// ?secret= is accepted outside production only so secrets never hit access logs.
// With no secret set the routes stay open for local work only: in production
// they fail closed (Phase 0 least-trusted audit, gap B).
function timingSafeEq(a, b) {
  const A = String(a ?? "");
  const B = String(b ?? "");
  if (!A.length || !B.length) return false;
  let diff = A.length ^ B.length;
  const n = Math.max(A.length, B.length);
  for (let i = 0; i < n; i++) diff |= (A.charCodeAt(i % A.length) || 0) ^ (B.charCodeAt(i % B.length) || 0);
  return diff === 0;
}

export function cronAuthorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const header = request.headers.get("authorization") || "";
  if (timingSafeEq(header, `Bearer ${secret}`)) return true;
  if (process.env.NODE_ENV !== "production") {
    const q = request.nextUrl?.searchParams?.get("secret") || "";
    if (q && timingSafeEq(q, secret)) return true;
  }
  return false;
}
