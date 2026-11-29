// Pure zero-import facet value sanitizer shared by search-doc.js (Edge/Typesense
// indexing without pulling DB imports) and facets.js (URL parsing + SQL counts).
export const MAX_VALUE_CHARS = 80;

// backticks, backslashes and control characters out, trimmed, capped
export function cleanValue(v) {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return v.replace(/[`\\\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_VALUE_CHARS).trim();
}
