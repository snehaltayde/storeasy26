// Notification types whose message carries a one-time code (1.2.3). No imports,
// so storefront code and the Node export can both use it.
//
// The code reaches the shopper's mail provider and nowhere else a store's team
// can read: the subject never holds it, the stored body loses it once the mail
// is sent or the code has expired, and every read that returns these rows
// masks what an older row might still hold.
export const CODE_NOTIFICATION_TYPES = Object.freeze({
  customer_otp: Object.freeze({ ttlMs: 10 * 60 * 1000, redacted: "Your sign-in code (removed after sending)." }),
  cod_otp: Object.freeze({ ttlMs: 5 * 60 * 1000, redacted: "Your cash on delivery code (removed after sending)." }),
});

// Any run of 4 or more digits becomes dots (a code is 6 digits).
export const maskDigits = (s) => String(s ?? "").replace(/\d{4,}/g, (m) => "•".repeat(m.length));

// A notifications row as a reader may return it: for a code type the subject is
// masked and the body (when selected) is the redacted text.
export function withoutCode(row) {
  const kind = row && CODE_NOTIFICATION_TYPES[row.type];
  if (!kind) return row;
  const out = { ...row };
  if ("subject" in out) out.subject = maskDigits(out.subject);
  if ("body" in out) out.body = kind.redacted;
  return out;
}
