// Phase 10 line 1: where a document is edited (and published). Product and
// collection content open the editor; pages, home, legal pages and the
// design open the Studio. { tab: "history" } opens that item's History tab.
import { editorHref } from "./editor-entry.js";

const EDITOR_TYPES = new Set(["product_content", "collection_content"]);
export const STUDIO_PATH = "/admin/studio";

export function areaHref(doc, { tab = null } = {}) {
  const id = typeof doc === "string" ? doc : doc?.id;
  const type = typeof doc === "string" ? null : doc?.type;
  const base = EDITOR_TYPES.has(type) ? editorHref(id) : id ? `${STUDIO_PATH}?doc=${encodeURIComponent(id)}` : STUDIO_PATH;
  return tab ? `${base}${base.includes("?") ? "&" : "?"}tab=${encodeURIComponent(tab)}` : base;
}
