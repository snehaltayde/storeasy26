// Phase 9 + 1.0.3 security fix: storefront pages that never load third-party
// pixels (gtag, Meta pixel), whatever the shopper's consent. Review, opt-out,
// order status, and confirmation routes carry signed ?t= bearer tokens in the
// page URL, and third-party tags read window.location.href directly.
const NO_PIXELS = /^\/(?:reviews|m|orders|checkout\/confirmation)(?:\/|$)/;

export const pixelsAllowed = (pathname) => !NO_PIXELS.test(String(pathname ?? ""));
