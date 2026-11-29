// P4-SEARCH (OVL-05, OVL-17): the ONE builder of a product's Typesense
// document. Pure and edge-safe: no imports, no database.
//
//   buildSearchDoc(row) -> the document lib/typesense.js's collection schema
//                          holds (productsCollectionSchema)
//
// `row` is one row of lib/catalog/effective.js indexRows(): the EFFECTIVE
// values a shopper sees (the founder's published name, type shown and brand
// shown over Shopify's), never a draft. Shopify's raw tags stay the tags
// (logic_tags), as they are for filters and offers. Both the full sync
// (lib/sync.js indexTypesense) and the one-product reindex
// (lib/catalog/search-reindex.js drainSearchOutbox) build through here, so a
// full sync can never put Shopify's old name back over a published one.
//
// The document id is the product's handle, as it always was: the storefront
// search links hits by handle, and deleting a product that left Shopify needs
// only the handle the outbox row stored.

import { cleanValue } from "./facet-clean.js";

const str = (v) => (v == null ? "" : String(v));

function cleanOptionList(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of v) {
    const s = str(raw);
    const at = s.indexOf(":");
    if (at <= 0) continue;
    const name = cleanValue(s.slice(0, at));
    const value = cleanValue(s.slice(at + 1));
    if (!name || !value) continue;
    const k = `${name}:${value}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
}

export function buildSearchDoc(row) {
  if (!row || typeof row !== "object" || !row.handle) throw new TypeError("buildSearchDoc: a product row with a handle is needed");
  const tags = Array.isArray(row.logic_tags) ? row.logic_tags.map(String) : [];
  const price = Number(row.price_min);
  const created = Date.parse(row.created_at ?? "");
  return {
    id: String(row.handle),
    handle: String(row.handle),
    title: str(row.title),
    description: str(row.description),
    product_type: cleanValue(str(row.display_type)),
    vendor: cleanValue(str(row.display_vendor)),
    tags,
    image: str(row.featured_image),
    price: Number.isFinite(price) ? price : 0,
    currency: row.currency ? String(row.currency) : "INR",
    available: !!row.available,
    // P7-FACETS: option facet keys (`size:M`), all variants' and in-stock
    // variants' (lib/catalog/effective.js optionKeys); seconds since 1970 for
    // the Newest sort
    options: cleanOptionList(row.options),
    options_available: cleanOptionList(row.options_available),
    created_at: Number.isFinite(created) ? Math.floor(created / 1000) : 0,
  };
}
