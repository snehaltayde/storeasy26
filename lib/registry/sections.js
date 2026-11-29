// P2-REG (DOC-03, DOC-06, DOC-07): the section declarations. Plain data; the
// engine in ./index.js checks and registers them. Pure and edge-safe.
//
// One declaration per section kind (spec 8.5):
//   kind, version, label, documentTypes   identity, and where it may go
//   settings                               [{ key, kind, label, max, softMax,
//                                            required, default, … }]
//   bindings                               the catalog data the renderer resolves
//   blocks                                 reserved (TREE-02): { allowed: [], max: 0 }
//   maxPerDocument, allowedPositions       composition guards
//   minItems                               below this, a founder note
//   rules(section)                         cross-field checks:
//                                            [{ field, code, message, cls }]
//   refs(section)                          extra references, beyond what the
//                                            settings already declare
//   migrate                                { <from version>: (section) => section }
//   placeholder                            the empty-state hint for the editor
//   protected                              a commerce module that can't be
//                                            hidden or removed
//   startsIncomplete                       AU-04: a newly added one is a known
//                                            incomplete state (a banner with no
//                                            text yet); every other kind's
//                                            defaults must publish clean
//
// The merged library (DOC-03, DOC-06): home and page sections share one set of
// kinds. Old names live on only in LEGACY_KIND_NAMES, for adapters and the
// legacy reader: "rich" is rich_text, "image" is image_with_text, and a page
// section's "heading" is "title".
import { isBlank } from "./text.js";

// Where the library's ordinary sections may go.
const CONTENT_DOCS = ["home", "page", "campaign", "journal"];
const LAYOUT_DOCS = ["product_layout", "collection_layout"];

const HERO_SUBTITLE = "Browse the full catalog and check out in a few easy steps.";

export const SECTION_DECLARATIONS = [
  {
    kind: "hero",
    version: 1,
    label: "Hero",
    documentTypes: ["home"],
    settings: [
      { key: "title", kind: "text", label: "Title", max: 120, softMax: 60, required: true, default: "Welcome to our store" },
      { key: "highlight", kind: "text", label: "Highlighted words", max: 60, default: "", help: "Words from the title shown in your accent colour" },
      { key: "subtitle", kind: "text", label: "Subtitle", max: 300, default: HERO_SUBTITLE },
      { key: "primary", kind: "cta", label: "Primary button", default: { label: "Shop all collections", link: { type: "url", href: "/collections" } } },
      { key: "secondary", kind: "cta", label: "Secondary button", default: null },
      { key: "badge", kind: "text", label: "Badge", max: 80, default: "" },
      { key: "image", kind: "image", label: "Image", default: null },
      { key: "layout", kind: "choice", label: "Layout", options: ["default", "split", "spotlight", "editorial"], default: "default" },
    ],
    maxPerDocument: 1,
    allowedPositions: ["first"],
    rules: (section) => {
      const { title, highlight } = section.settings || {};
      if (typeof highlight === "string" && !isBlank(highlight) && typeof title === "string" && !title.includes(highlight.trim())) {
        // AU-02: the note sits on the title field, where the founder is typing
        // when the words stop matching (AU-03 removes the mismatch later)
        return [{ field: "title", code: "HIGHLIGHT_NOT_IN_TITLE", message: "The highlighted words aren't in the title any more, so nothing will be highlighted. Pick words from the title to highlight.", cls: "warning" }];
      }
      return [];
    },
    placeholder: "Write the first thing shoppers read",
  },
  {
    kind: "collections",
    version: 1,
    label: "Collections grid",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Title", max: 80, softMax: 50, default: "Shop by collection" },
      { key: "limit", kind: "number", label: "Collections shown", min: 1, max: 24, default: 6 },
      {
        key: "layout",
        kind: "choice",
        label: "Layout",
        options: ["grid", "bento", "split", "avatars", "rail", "editorial_index", "triptych", "masonry"],
        default: "grid",
      },
    ],
    bindings: { collections: { sources: ["featured_collections"], args: ["limit"] } },
    placeholder: "Shows your collections",
  },
  {
    kind: "new",
    version: 1,
    label: "Newest products",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Title", max: 80, softMax: 50, default: "New arrivals" },
      { key: "limit", kind: "number", label: "Products shown", min: 1, max: 24, default: 8 },
    ],
    bindings: { products: { sources: ["newest_products"], args: ["limit"] } },
    placeholder: "Shows your newest products",
  },
  {
    kind: "banner",
    version: 1,
    label: "Banner",
    documentTypes: [...CONTENT_DOCS, ...LAYOUT_DOCS],
    settings: [
      { key: "title", kind: "text", label: "Title", max: 80, softMax: 50, default: "" },
      { key: "text", kind: "text", label: "Text", max: 300, default: "" },
      { key: "button", kind: "cta", label: "Button", default: null },
    ],
    rules: (section) => {
      const { title, text } = section.settings || {};
      const blank = (v) => v == null || (typeof v === "string" && isBlank(v));
      return blank(title) && blank(text) ? [{ field: "title", code: "SECTION_EMPTY", message: "This banner has no title or text yet. Write one, or remove the banner.", cls: "incomplete" }] : [];
    },
    placeholder: "Write a short message, with an optional button",
    startsIncomplete: true,
  },
  {
    kind: "rich_text",
    version: 1,
    label: "Rich text",
    documentTypes: [...CONTENT_DOCS, ...LAYOUT_DOCS, "product_content"],
    settings: [
      { key: "title", kind: "text", label: "Title", max: 120, softMax: 60, default: "" },
      { key: "html", kind: "rich_text", label: "Content", max: 20000, required: true, default: "" },
    ],
    placeholder: "Write anything: a story, a size guide, a note",
    startsIncomplete: true,
  },
  {
    kind: "image_with_text",
    version: 1,
    label: "Image with text",
    documentTypes: [...CONTENT_DOCS, ...LAYOUT_DOCS, "product_content"],
    settings: [
      { key: "image", kind: "image", label: "Image", required: true, default: null },
      { key: "image_side", kind: "choice", label: "Image side", options: ["left", "right"], default: "left" },
      { key: "title", kind: "text", label: "Title", max: 120, softMax: 60, default: "" },
      { key: "text", kind: "text", label: "Text", max: 600, default: "" },
      { key: "caption", kind: "text", label: "Caption", max: 300, default: "" },
      { key: "button", kind: "cta", label: "Button", default: null },
    ],
    placeholder: "Choose an image and say something about it",
    startsIncomplete: true,
  },
  {
    kind: "product_rail",
    version: 1,
    label: "Product rail",
    documentTypes: [...CONTENT_DOCS, ...LAYOUT_DOCS],
    settings: [
      { key: "title", kind: "text", label: "Title", max: 80, softMax: 50, default: "Featured products" },
      { key: "collection", kind: "collection", label: "Collection", required: true, default: null },
      { key: "limit", kind: "number", label: "Products shown", min: 1, max: 12, default: 8 },
    ],
    bindings: { products: { sources: ["collection_products"], args: ["collection", "limit"] } },
    minItems: 3,
    rules: (section) => {
      const { limit } = section.settings || {};
      return Number.isInteger(limit) && limit >= 1 && limit < 3
        ? [{ field: "limit", code: "FEW_ITEMS", message: "A rail looks best with at least 3 products. Shoppers will still see what you chose.", cls: "warning" }]
        : [];
    },
    placeholder: "Pick a collection to show its products",
    startsIncomplete: true,
  },
  {
    kind: "text",
    version: 1,
    label: "Text",
    documentTypes: [...CONTENT_DOCS, ...LAYOUT_DOCS, "product_content"],
    settings: [
      { key: "title", kind: "text", label: "Title", max: 120, softMax: 60, default: "" },
      { key: "body", kind: "paragraphs", label: "Paragraphs", maxEach: 4000, max: 100, default: [] },
    ],
    // AU-05: a heading OR a paragraph
    rules: (section) => {
      const { title, body } = section.settings || {};
      const hasTitle = typeof title === "string" && !isBlank(title);
      const hasBody = Array.isArray(body) && body.some((p) => typeof p === "string" && !isBlank(p));
      return hasTitle || hasBody ? [] : [{ field: "body", code: "SECTION_EMPTY", message: "Add a title or some text, or remove this section.", cls: "incomplete" }];
    },
    placeholder: "Write a heading and a few paragraphs",
    startsIncomplete: true,
  },
  {
    kind: "faq",
    version: 1,
    label: "FAQ",
    documentTypes: [...CONTENT_DOCS, ...LAYOUT_DOCS, "product_content"],
    settings: [
      { key: "title", kind: "text", label: "Title", max: 120, softMax: 60, default: "" },
      { key: "items", kind: "qa_list", label: "Questions", max: 30, required: true, default: [] },
    ],
    placeholder: "Add the questions shoppers ask most",
    startsIncomplete: true,
  },
  // P5-BLOCKS (COM-01, COM-02): bundles on the home page. A section holds the
  // bundle's id only ({ id }, P5-SETTING); its title, products, price and
  // stock are read live at render (lib/registry/sources.js bundle_by_id and
  // bundles_by_ids, one bundlesByIds read per page). Home only (OQ-E, plan
  // deviation 3.5); never a legacy kind (the retired legacy registry's HOME_LEGACY).
  {
    kind: "bundle_card",
    version: 1,
    label: "Bundle card",
    documentTypes: ["home"],
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "" },
      { key: "bundle", kind: "bundle", label: "Bundle", required: true, default: null },
    ],
    bindings: { bundle: { sources: ["bundle_by_id"], args: ["bundle"] } },
    placeholder: "Pick a bundle to show its products, price and saving",
    startsIncomplete: true,
  },
  {
    kind: "bundle_grid",
    version: 1,
    label: "Bundle grid",
    documentTypes: ["home"],
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "Bundles" },
      { key: "bundles", kind: "bundle_list", label: "Bundles to show", required: true, max: 12, default: [] },
    ],
    bindings: { bundles: { sources: ["bundles_by_ids"], args: ["bundles"] } },
    placeholder: "Pick the bundles to show side by side",
    startsIncomplete: true,
  },
  // The protected commerce module of a product page: the gallery, price,
  // variants and buy button. Shopify owns its data; the layout only places it.
  {
    kind: "product_main",
    version: 1,
    label: "Product details and buy button",
    documentTypes: ["product_layout"],
    settings: [],
    bindings: { product: { sources: ["route_product"], args: [] } },
    maxPerDocument: 1,
    protected: true,
    placeholder: "The product's photos, price, options and buy button",
  },
  // Release 1.1.0 — Storeasy UI Kit Reusable High-Converting Sections
  {
    kind: "promo_bar",
    version: 1,
    label: "Promo bar",
    documentTypes: ["home"],
    settings: [
      {
        key: "messages",
        kind: "paragraphs",
        label: "Promo messages",
        max: 6,
        maxEach: 200,
        required: true,
        default: ["Complimentary express shipping on qualifying orders", "New seasonal arrivals live across the catalog"],
      },
      { key: "mode", kind: "choice", label: "Display mode", options: ["marquee", "static", "countdown"], default: "marquee" },
      { key: "link", kind: "link", label: "Bar link", default: null },
      { key: "countdown_hours", kind: "number", label: "Countdown hours", min: 1, max: 72, default: 6 },
      { key: "dismissible", kind: "boolean", label: "Allow dismiss", default: true },
    ],
    placeholder: "Highlight shipping offers, launches, or timed drops",
  },
  {
    kind: "hero_slider",
    version: 1,
    label: "Hero slider",
    documentTypes: ["home"],
    settings: [
      { key: "title", kind: "text", label: "Section label", max: 80, softMax: 50, required: true, default: "Seasonal highlights" },
      {
        key: "slides",
        kind: "paragraphs",
        label: "Slides",
        help: "Format each slide as Headline | Subtitle | Button text",
        max: 5,
        maxEach: 240,
        required: true,
        default: [
          "Signature everyday craft | Thoughtfully built pieces ready for daily routines | Explore edit",
          "New arrivals now open | Small-batch releases curated for work and weekend | Shop latest",
          "Complete daily sets | Pair complementary essentials together at checkout | View bundles",
        ],
      },
      { key: "primary_link", kind: "link", label: "Slide button destination", default: { type: "url", href: "/collections" } },
      { key: "image_1", kind: "image", label: "Slide 1 image", default: null },
      { key: "image_2", kind: "image", label: "Slide 2 image", default: null },
      { key: "image_3", kind: "image", label: "Slide 3 image", default: null },
      { key: "autoplay", kind: "boolean", label: "Auto-rotate slides", default: true },
      { key: "interval_seconds", kind: "number", label: "Slide interval (seconds)", min: 3, max: 12, default: 5 },
    ],
    placeholder: "Showcase rotating flagship promotions and campaigns",
  },
  {
    kind: "trust_strip",
    version: 1,
    label: "Trust badges",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "" },
      {
        key: "items",
        kind: "paragraphs",
        label: "Trust badges (Title | Detail)",
        max: 6,
        maxEach: 180,
        required: true,
        default: [
          "Pan-India Dispatch | Tracked courier delivery",
          "Easy Exchanges | Hassle-free sizing swaps",
          "Encrypted Checkout | Card, UPI, and COD",
          "Direct Support | Real help on every order",
        ],
      },
      { key: "style", kind: "choice", label: "Style", options: ["cards", "minimal", "ticker"], default: "cards" },
    ],
    placeholder: "Reassure shoppers with shipping, exchange, and checkout badges",
  },
  {
    kind: "product_tabs",
    version: 1,
    label: "Tabbed products",
    documentTypes: ["home"],
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "Shop by category" },
      { key: "collections", kind: "collection_list", label: "Collection tabs", max: 6, required: true, default: [] },
      { key: "limit", kind: "number", label: "Products per tab", min: 1, max: 12, default: 8 },
      { key: "show_quick_add", kind: "boolean", label: "Enable quick add button", default: true },
    ],
    bindings: { tabs: { sources: ["collections_products"], args: ["collections", "limit"] } },
    placeholder: "Pick up to 6 collections to browse in filterable tabs",
    startsIncomplete: true,
  },
  {
    kind: "editorial_bento",
    version: 1,
    label: "Editorial bento",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "Featured edit" },
      { key: "subtitle", kind: "text", label: "Subtitle", max: 200, default: "" },
      { key: "lead_title", kind: "text", label: "Lead story title", max: 80, required: true, default: "Everyday essentials" },
      { key: "lead_caption", kind: "text", label: "Lead story caption", max: 240, default: "Thoughtfully crafted staples designed for daily use." },
      { key: "lead_image", kind: "image", label: "Lead story image", default: null },
      { key: "lead_cta", kind: "cta", label: "Lead button", default: { label: "Explore edit", link: { type: "url", href: "/collections" } } },
      { key: "tile_1_title", kind: "text", label: "Top tile title", max: 60, default: "New season" },
      { key: "tile_1_image", kind: "image", label: "Top tile image", default: null },
      { key: "tile_1_link", kind: "link", label: "Top tile link", default: { type: "url", href: "/collections" } },
      { key: "tile_2_title", kind: "text", label: "Bottom tile title", max: 60, default: "Daily staples" },
      { key: "tile_2_image", kind: "image", label: "Bottom tile image", default: null },
      { key: "tile_2_link", kind: "link", label: "Bottom tile link", default: { type: "url", href: "/collections" } },
    ],
    placeholder: "Highlight a flagship story alongside two quick links",
  },
  {
    kind: "routine_steps",
    version: 1,
    label: "Routine steps",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "How it works" },
      { key: "subtitle", kind: "text", label: "Subtitle", max: 200, default: "Three simple steps for consistent daily results." },
      {
        key: "steps",
        kind: "paragraphs",
        label: "Steps (Step title | Description)",
        max: 6,
        maxEach: 260,
        required: true,
        default: [
          "Select your base | Pick the foundational piece built for your everyday schedule.",
          "Layer companions | Add complementary formats tailored to your routine.",
          "Subscribe or restock | Keep favourites arriving automatically or order anytime.",
        ],
      },
      { key: "cta", kind: "cta", label: "Action button", default: null },
    ],
    placeholder: "Explain a step-by-step regimen or buying flow",
  },
  {
    kind: "comparison_table",
    version: 1,
    label: "Comparison table",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "Compare options" },
      { key: "subtitle", kind: "text", label: "Subtitle", max: 200, default: "" },
      { key: "ours_label", kind: "text", label: "Left column label", max: 40, default: "Our standard" },
      { key: "other_label", kind: "text", label: "Right column label", max: 40, default: "Typical alternative" },
      {
        key: "rows",
        kind: "paragraphs",
        label: "Rows (Feature | Ours | Alternative)",
        max: 10,
        maxEach: 200,
        required: true,
        default: [
          "Transparent sourcing | Listed per batch | Unclear origins",
          "Direct dispatch | Packed in-house daily | Multi-hop handling",
          "Flexible exchanges | Guided self-serve portal | Long email threads",
          "Bundle savings | Automatic at cart | Separate checkout",
        ],
      },
    ],
    placeholder: "Contrast materials, fulfilment, or value side by side",
  },
  {
    kind: "hotspot_showcase",
    version: 1,
    label: "Shop the look",
    documentTypes: ["home"],
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "Shop the look" },
      { key: "subtitle", kind: "text", label: "Subtitle", max: 200, default: "" },
      { key: "image", kind: "image", label: "Lookbook photo", required: true, default: null },
      { key: "products", kind: "product_list", label: "Pinned products", required: true, max: 4, default: [] },
      {
        key: "pins",
        kind: "paragraphs",
        label: "Pin coordinates (x%,y%)",
        max: 4,
        maxEach: 40,
        default: ["28,38", "62,52", "44,70"],
      },
    ],
    bindings: { products: { sources: ["products_by_handles"], args: ["products"] } },
    placeholder: "Pin up to 4 shoppable products onto a photo",
    startsIncomplete: true,
  },
  {
    kind: "newsletter",
    version: 1,
    label: "Newsletter signup",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, required: true, default: "Join the list" },
      { key: "subtitle", kind: "text", label: "Subtitle", max: 200, default: "Early access to new releases and seasonal edits." },
      { key: "placeholder", kind: "text", label: "Email placeholder", max: 60, default: "Enter your email" },
      { key: "button_label", kind: "text", label: "Button text", max: 32, default: "Subscribe" },
      { key: "layout", kind: "choice", label: "Layout", options: ["inline", "card", "banner"], default: "card" },
    ],
    placeholder: "Collect subscriber emails on your storefront",
  },
  {
    kind: "press_quotes",
    version: 1,
    label: "Press quotes",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "In the spotlight" },
      {
        key: "quotes",
        kind: "paragraphs",
        label: "Quotes (Publication | Quote)",
        max: 6,
        maxEach: 300,
        required: true,
        default: [
          "Design Journal | Thoughtful everyday utility executed with uncommon restraint and clarity.",
          "Craft Quarterly | Tactile materials and effortless storefront discovery set this catalog apart.",
          "Studio Digest | Built for repeat daily use with quiet confidence in every stitch and surface.",
        ],
      },
      { key: "layout", kind: "choice", label: "Layout", options: ["tabs", "grid"], default: "tabs" },
    ],
    placeholder: "Feature editorial mentions and press highlights",
  },
  {
    kind: "ugc_gallery",
    version: 1,
    label: "Community gallery",
    documentTypes: CONTENT_DOCS,
    settings: [
      { key: "title", kind: "text", label: "Heading", max: 80, softMax: 50, default: "Community gallery" },
      { key: "subtitle", kind: "text", label: "Subtitle", max: 200, default: "Styled in everyday spaces." },
      {
        key: "captions",
        kind: "paragraphs",
        label: "Captions",
        help: "Format each line as @name | Short note",
        max: 4,
        maxEach: 140,
        default: [
          "@studio_member | Everyday setup",
          "@daily_craft | Morning light",
          "@home_archive | Weekend carry",
          "@minimal_edit | Desk essentials",
        ],
      },
      { key: "image_1", kind: "image", label: "Photo 1", default: null },
      { key: "image_2", kind: "image", label: "Photo 2", default: null },
      { key: "image_3", kind: "image", label: "Photo 3", default: null },
      { key: "image_4", kind: "image", label: "Photo 4", default: null },
      { key: "cta", kind: "cta", label: "Gallery button", default: null },
    ],
    placeholder: "Show a 4-photo lookbook grid with lightbox preview",
  },
];

// Old concept names, readable forever through the legacy reader and the
// adapters in ./legacy.js. Bodies written from now on use the new names only.
export const LEGACY_KIND_NAMES = Object.freeze({
  rich: { kind: "rich_text", fields: { heading: "title", html: "html" } },
  image: { kind: "image_with_text", fields: { src: "image.media", alt: "image.alt", caption: "caption" } },
  text: { kind: "text", fields: { heading: "title", body: "body" } },
  faq: { kind: "faq", fields: { heading: "title", items: "items" } },
});

// ---- P4-ED05 (D2 ruling; DOC-06, which renders them, is P1) ---------------------
//
// A banner on a page, campaign or journal post renders nowhere: those routes
// show only text, rich text, image and FAQ sections (lib/content/documents-
// reader.js pageSectionsFromBody; P3-DRILLS finding D2). So the banner is no
// longer OFFERED there: the editor's add list and its add and copy actions
// leave it out (components/admin/editor/tree/treeModel.js). It stays in the
// banner's documentTypes, so a banner made before still loads, saves and
// publishes as it is, with the inherited note below (notShownNotes) on save
// (lib/documents/service.js) and at publish (lib/documents/checks.js).
//
//   NOT_OFFERED                  kind -> the document types it is not offered on
//   isOffered(kind, type)        false only for a kind listed there for that type
//   NOT_SHOWN_MESSAGE            the founder's words
//   notShownNotes(body)          [{ sectionId, code, message }]: one per such
//                                section in a page, campaign or journal body
export const NOT_OFFERED = Object.freeze({ banner: Object.freeze(["page", "campaign", "journal"]) });
export const isOffered = (kind, type) => !(typeof kind === "string" && Object.hasOwn(NOT_OFFERED, kind) && NOT_OFFERED[kind].includes(type));
export const SECTION_NOT_SHOWN = "SECTION_NOT_SHOWN";
export const NOT_SHOWN_MESSAGE = "Banners don't show on this kind of page yet.";

export function notShownNotes(body) {
  if (body === null || typeof body !== "object" || !Array.isArray(body.sections)) return [];
  const type = body.type;
  return body.sections
    .filter((s) => s !== null && typeof s === "object" && !isOffered(s.kind, type))
    .map((s) => ({ sectionId: typeof s.id === "string" ? s.id : null, field: null, code: SECTION_NOT_SHOWN, message: NOT_SHOWN_MESSAGE }));
}
