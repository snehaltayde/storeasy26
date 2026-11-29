// Storeasy UI Kit — 20 Signature Style Archetypes (`storeasy-theme/1`).
// Pure data + Edge-safe SubtleCrypto helper; zero node:* imports.
// Each package passes parseThemePackage(), validateStyles(), and checkBrand()
// on both its own tokens/surfaces and across palette overrides.

const EDITION = "1.0.0";
const AUTHOR = Object.freeze({ name: "Design Studio" });

function mutedInkFor(fg, bg, mode) {
  // Subtle muted tone while maintaining >= 4.5:1 contrast on header/hero surfaces.
  return mode === "dark" ? "#cbd5e1" : bg === "#ffffff" ? "#4b5563" : fg;
}

function buildArchetype(spec) {
  const {
    id,
    name,
    vertical,
    mode = "light",
    description,
    base = "glow",
    accent,
    background,
    foreground,
    surface,
    radius = "md",
    type_scale = "regular",
    button_shape = "rounded",
    section_spacing = "regular",
    heading_font = "sans",
    uppercase = false,
    brutalist = false,
    headerSurface,
    heroSurface,
    pdp = "classic",
    collection = "standard",
    header = "standard",
    footer = "columns",
    heroCopy,
    storyCopy,
    extraStyles = [],
  } = spec;

  const isDark = mode === "dark";
  const hdrBg = headerSurface?.bg || (isDark ? background : surface || background);
  const hdrFg = headerSurface?.fg || foreground;
  const hdrMuted = headerSurface?.muted || mutedInkFor(hdrFg, hdrBg, mode);

  const hroBg = heroSurface?.bg || (isDark ? surface || background : base === "pulse" ? "#111827" : background);
  const hroFg = heroSurface?.fg || (isDark || base === "pulse" ? "#ffffff" : foreground);
  const hroMuted = heroSurface?.muted || (isDark || base === "pulse" ? "#d1d5db" : mutedInkFor(hroFg, hroBg, mode));

  const cardRadius = radius === "xl" ? "20px" : radius === "lg" ? "16px" : radius === "md" ? "10px" : "2px";

  const baseStyles = [
    {
      part: "hero-title",
      set: {
        "font-weight": heading_font === "serif" ? 700 : 800,
        "letter-spacing": uppercase ? "0.04em" : "-0.02em",
        ...(uppercase ? { "text-transform": "uppercase" } : {}),
        color: "role:hero-fg",
      },
    },
    {
      part: "hero-subtitle",
      set: {
        color: "role:hero-muted",
        ...(heading_font === "serif" ? { "font-style": "italic" } : {}),
      },
    },
    {
      part: "header-link",
      set: {
        "font-weight": 600,
        ...(uppercase ? { "text-transform": "uppercase", "letter-spacing": "0.08em" } : {}),
      },
    },
    {
      part: "announcement",
      set: {
        "background-color": isDark ? "role:surface-muted" : "role:inverse",
        color: isDark ? "role:text" : "role:on-inverse",
        "text-align": "center",
      },
    },
    {
      part: "section-heading",
      set: {
        "font-weight": heading_font === "serif" ? 600 : 700,
        "letter-spacing": uppercase ? "0.05em" : "-0.015em",
        ...(uppercase ? { "text-transform": "uppercase" } : {}),
      },
    },
    {
      part: "product-card",
      set: {
        "border-radius": cardRadius,
        "border-width": brutalist ? "2px" : "1px",
        "border-color": brutalist ? "role:foreground" : "role:border-soft",
        "box-shadow": brutalist ? "none" : "sm",
      },
    },
    {
      part: "product-card-title",
      set: {
        "font-weight": 600,
        ...(uppercase ? { "text-transform": "uppercase", "letter-spacing": "0.03em" } : {}),
      },
    },
    {
      part: "product-card-price",
      set: {
        color: "role:accent-text",
        "font-weight": 600,
      },
    },
    {
      part: "collection-card",
      set: {
        "border-radius": cardRadius,
        "box-shadow": brutalist ? "none" : "md",
      },
    },
    {
      part: "badge",
      set: {
        "border-radius": button_shape === "square" ? "2px" : "24px",
        "font-weight": 600,
        ...(uppercase ? { "text-transform": "uppercase", "letter-spacing": "0.08em" } : {}),
      },
    },
    {
      part: "section",
      set: {
        "padding-block": section_spacing === "airy" ? "4rem" : section_spacing === "compact" ? "2rem" : "3rem",
        gap: "1.5rem",
      },
    },
    {
      part: "footer-link",
      set: {
        color: "role:text-muted",
      },
    },
  ];

  const mergedStyles = [...baseStyles, ...extraStyles].slice(0, 14);

  return Object.freeze({
    format: "storeasy-theme/1",
    id,
    name,
    version: EDITION,
    author: AUTHOR,
    description,
    base,
    tokens: Object.freeze({
      accent,
      background,
      foreground,
      radius,
      type_scale,
      button_shape,
      section_spacing,
      heading_font,
    }),
    surfaces: Object.freeze({
      header: Object.freeze({ bg: hdrBg, fg: hdrFg, muted: hdrMuted }),
      hero: Object.freeze({ bg: hroBg, fg: hroFg, muted: hroMuted }),
    }),
    templates: Object.freeze({
      pdp,
      collection,
      header,
      footer,
      home: Object.freeze({
        sections: Object.freeze([
          Object.freeze({
            kind: "hero",
            settings: Object.freeze({
              title: heroCopy.title,
              highlight: heroCopy.highlight,
              subtitle: heroCopy.subtitle,
              primary: Object.freeze({ label: heroCopy.primary, link: Object.freeze({ type: "url", href: "/collections" }) }),
              image: null,
            }),
          }),
          Object.freeze({
            kind: "collections",
            settings: Object.freeze({
              title: heroCopy.collectionsHeading || "Shop by collection",
              limit: 4,
            }),
          }),
          Object.freeze({
            kind: "rich_text",
            settings: Object.freeze({
              title: storyCopy.title,
              html: storyCopy.html,
            }),
          }),
        ]),
      }),
    }),
    styles: Object.freeze(mergedStyles),
    // UI metadata carried for Theme Library & style picker (stripped before package persist)
    meta: Object.freeze({
      vertical,
      mode,
      uppercase,
      brutalist,
      surfaceHex: surface || background,
      swatch: Object.freeze([accent, surface || background, foreground]),
    }),
  });
}

const SPECS = [
  {
    id: "cloud-canvas",
    name: "Cloud Canvas",
    vertical: "Multi-brand Commerce",
    mode: "light",
    description: "Rounded violet accent over airy cloud surfaces with pill controls and clear hierarchy.",
    base: "glow",
    accent: "#5433eb",
    background: "#f2f4f5",
    surface: "#ffffff",
    foreground: "#0a0a0a",
    radius: "xl",
    button_shape: "pill",
    section_spacing: "airy",
    heading_font: "sans",
    pdp: "classic",
    collection: "standard",
    header: "standard",
    footer: "columns",
    heroCopy: {
      title: "Curated storefronts, in motion.",
      highlight: "in motion.",
      subtitle: "Vibrant cards, high-contrast pills, and quick discovery built for modern catalogues.",
      primary: "Browse collections",
    },
    storyCopy: {
      title: "Built for fast browsing",
      html: "<p>Every shelf groups seasonal edits, everyday staples, and member favourites cleanly.</p>",
    },
  },
  {
    id: "midnight-neon",
    name: "Midnight Neon",
    vertical: "Creator & Tech Gear",
    mode: "dark",
    description: "Deep obsidian-teal surfaces paired with electric mint accents for sharp dark storefronts.",
    base: "pulse",
    accent: "#0ea86f",
    background: "#02090a",
    surface: "#061a1c",
    foreground: "#ffffff",
    radius: "lg",
    button_shape: "pill",
    section_spacing: "regular",
    heading_font: "sans",
    headerSurface: { bg: "#061a1c", fg: "#ffffff", muted: "#cbd5e1" },
    heroSurface: { bg: "#02090a", fg: "#ffffff", muted: "#cbd5e1" },
    pdp: "editorial",
    collection: "sidebar",
    header: "standard",
    footer: "minimal",
    heroCopy: {
      title: "Next-gen essentials, tuned dark.",
      highlight: "tuned dark.",
      subtitle: "Built for late-night launchers, studio hardware, and limited technical editions.",
      primary: "Explore hardware",
    },
    storyCopy: {
      title: "Engineered from first principles",
      html: "<p>Minimal glare, lucid technical specifications, and rapid cart workflows on every device.</p>",
    },
  },
  {
    id: "noir-atelier",
    name: "Noir Atelier",
    vertical: "Fashion & Apparel",
    mode: "light",
    description: "High-contrast monochrome gallery typography with razor-sharp corners and archival spacing.",
    base: "glow",
    accent: "#111111",
    background: "#ffffff",
    surface: "#f8f8f8",
    foreground: "#000000",
    radius: "sm",
    button_shape: "square",
    section_spacing: "airy",
    heading_font: "serif",
    uppercase: true,
    pdp: "editorial",
    collection: "sidebar",
    header: "centered",
    footer: "minimal",
    heroCopy: {
      title: "THE ARCHIVE SEASON EDIT",
      highlight: "SEASON EDIT",
      subtitle: "Structured silhouettes, stark contrasts, and gallery-paced product storytelling.",
      primary: "VIEW COLLECTION",
    },
    storyCopy: {
      title: "NOTES FROM THE ATELIER",
      html: "<p>Monochrome restraint directs attention squarely onto fabric weight, cut, and finish.</p>",
    },
  },
  {
    id: "cobalt-studio",
    name: "Cobalt Studio",
    vertical: "3D & Footwear",
    mode: "light",
    description: "Industrial studio grey surfaces punctured by international cobalt blue and clean pills.",
    base: "pulse",
    accent: "#000aff",
    background: "#ffffff",
    surface: "#ecedee",
    foreground: "#111111",
    radius: "md",
    button_shape: "pill",
    section_spacing: "regular",
    heading_font: "sans",
    pdp: "classic",
    collection: "sidebar",
    header: "standard",
    footer: "columns",
    heroCopy: {
      title: "Precision-crafted form and stride.",
      highlight: "form and stride.",
      subtitle: "Technical silhouettes designed to order, delivered straight from the fabrication floor.",
      primary: "Shop footwear",
    },
    storyCopy: {
      title: "Single-piece lattice construction",
      html: "<p>Tactile geometry meets responsive cushioning in an uncluttered technical catalogue.</p>",
    },
  },
  {
    id: "kinetic-mono",
    name: "Kinetic Mono",
    vertical: "Sport & Athletics",
    mode: "light",
    description: "Athletic black-and-white contrast, bold uppercase headers, and rapid pill actions.",
    base: "pulse",
    accent: "#111111",
    background: "#ffffff",
    surface: "#f5f5f5",
    foreground: "#111111",
    radius: "sm",
    button_shape: "pill",
    section_spacing: "compact",
    heading_font: "sans",
    uppercase: true,
    pdp: "classic",
    collection: "sidebar",
    header: "standard",
    footer: "columns",
    heroCopy: {
      title: "ENGINEERED FOR EVERY MILE",
      highlight: "EVERY MILE",
      subtitle: "Lightweight trainers, breathable kits, and daily gear built for consistent training.",
      primary: "SHOP TRAINING",
    },
    storyCopy: {
      title: "BUILT TO PERFORM",
      html: "<p>Direct filter navigation, crisp size selectors, and unmistakable high-contrast calls to action.</p>",
    },
  },
  {
    id: "linen-atelier",
    name: "Linen Atelier",
    vertical: "Apparel & Essentials",
    mode: "light",
    description: "Warm stone linen surfaces with forest-ink type, square edges, and transparent detail.",
    base: "glow",
    accent: "#161912",
    background: "#ffffff",
    surface: "#f7f5f2",
    foreground: "#161912",
    radius: "sm",
    button_shape: "square",
    section_spacing: "airy",
    heading_font: "sans",
    uppercase: true,
    pdp: "editorial",
    collection: "sidebar",
    header: "centered",
    footer: "columns",
    heroCopy: {
      title: "EVERYDAY UNIFORM STAPLES",
      highlight: "UNIFORM",
      subtitle: "Long-wearing cotton twill, brushed flannel, and modular tailoring in calm neutral tones.",
      primary: "EXPLORE ESSENTIALS",
    },
    storyCopy: {
      title: "MATERIALS WITHOUT NOISE",
      html: "<p>Measured proportions and honest material notes guide relaxed, deliberate shopping.</p>",
    },
  },
  {
    id: "earth-organic",
    name: "Earth Organic",
    vertical: "Sustainable Goods",
    mode: "light",
    description: "Sun-warmed oat paper backgrounds with organic serif headings and soft rounded containers.",
    base: "glow",
    accent: "#222519",
    background: "#f7f5f0",
    surface: "#ffffff",
    foreground: "#222519",
    radius: "lg",
    button_shape: "pill",
    section_spacing: "airy",
    heading_font: "serif",
    pdp: "editorial",
    collection: "standard",
    header: "centered",
    footer: "columns",
    heroCopy: {
      title: "Tread gently, wear daily.",
      highlight: "wear daily.",
      subtitle: "Natural wool, eucalyptus knit, and breathable essentials crafted for low impact.",
      primary: "Shop natural fibres",
    },
    storyCopy: {
      title: "Rooted in renewable fibres",
      html: "<p>Soft warm whites and botanical olive inks present traceable craft without clutter.</p>",
    },
  },
  {
    id: "navy-club",
    name: "Navy Club",
    vertical: "Grooming & Club",
    mode: "dark",
    description: "Classic heritage midnight navy paired with vibrant signal orange action buttons.",
    base: "pulse",
    accent: "#fe5000",
    background: "#001233",
    surface: "#0a1f52",
    foreground: "#ffffff",
    radius: "sm",
    button_shape: "rounded",
    section_spacing: "regular",
    heading_font: "sans",
    uppercase: true,
    headerSurface: { bg: "#001233", fg: "#ffffff", muted: "#cbd5e1" },
    heroSurface: { bg: "#0a1f52", fg: "#ffffff", muted: "#e2e8f0" },
    pdp: "classic",
    collection: "standard",
    header: "standard",
    footer: "columns",
    heroCopy: {
      title: "MORNING RITUALS MADE EFFORTLESS",
      highlight: "EFFORTLESS",
      subtitle: "Refill blades, soothing balm, and daily grooming essentials stocked in club kits.",
      primary: "JOIN THE CLUB",
    },
    storyCopy: {
      title: "STRAIGHTFORWARD DAILY KIT",
      html: "<p>Bold heritage navy grounds every step from quick replenishment to bundle upgrades.</p>",
    },
  },
  {
    id: "nordic-grid",
    name: "Nordic Grid",
    vertical: "Home & Living",
    mode: "light",
    description: "Practical Scandinavian utility grids with crisp cobalt accents and structured product badges.",
    base: "pulse",
    accent: "#0058a3",
    background: "#ffffff",
    surface: "#f5f5f5",
    foreground: "#111111",
    radius: "md",
    button_shape: "pill",
    section_spacing: "regular",
    heading_font: "sans",
    pdp: "classic",
    collection: "sidebar",
    header: "standard",
    footer: "columns",
    heroCopy: {
      title: "Functional rooms for real life.",
      highlight: "real life.",
      subtitle: "Modular shelving, warm task lamps, and textile accents ready to assemble at home.",
      primary: "Browse all rooms",
    },
    storyCopy: {
      title: "Designed for flat-pack living",
      html: "<p>Scannable dimensions, honest materials, and utilitarian grids help shoppers compare fast.</p>",
    },
  },
  {
    id: "pop-brutalist",
    name: "Pop Frame",
    vertical: "Digital & Creator",
    mode: "light",
    description: "Tactile neo-brutalist borders over warm cream paper with vivid magenta focus actions.",
    base: "pulse",
    accent: "#b81d7a",
    background: "#f4f4f0",
    surface: "#ffffff",
    foreground: "#000000",
    radius: "md",
    button_shape: "rounded",
    section_spacing: "regular",
    heading_font: "sans",
    brutalist: true,
    pdp: "classic",
    collection: "standard",
    header: "standard",
    footer: "columns",
    heroCopy: {
      title: "Publish work your audience keeps.",
      highlight: "keeps.",
      subtitle: "Tactile bordered cards, unmistakable calls to action, and instant digital or physical delivery.",
      primary: "Explore catalogue",
    },
    storyCopy: {
      title: "Crisp outlines, playful energy",
      html: "<p>High-clarity two-pixel borders make every card feel tangible and effortless to scan.</p>",
    },
  },
  {
    id: "pantry-olive",
    name: "Pantry Olive",
    vertical: "Pantry & Foods",
    mode: "light",
    description: "Sunlit kitchen cream with deep garden olive ink and serif editorial headlines.",
    base: "glow",
    accent: "#2d6a32",
    background: "#fff4ec",
    surface: "#ffffff",
    foreground: "#18391c",
    radius: "xl",
    button_shape: "pill",
    section_spacing: "airy",
    heading_font: "serif",
    pdp: "editorial",
    collection: "standard",
    header: "centered",
    footer: "columns",
    heroCopy: {
      title: "Harvested fresh for daily cooking.",
      highlight: "daily cooking.",
      subtitle: "Single-origin cold-pressed staples, refill pouches, and kitchen essentials squeezed with care.",
      primary: "Stock the pantry",
    },
    storyCopy: {
      title: "From orchard press to countertop",
      html: "<p>Warm cream containers and bright serif warmth celebrate bold kitchen flavours.</p>",
    },
  },
  {
    id: "blush-issue",
    name: "Blush Issue",
    vertical: "Skincare & Colour",
    mode: "light",
    description: "Crisp porcelain white paired with whisper blush panels, razor square edges, and studio sans.",
    base: "glow",
    accent: "#1a1a1a",
    background: "#ffffff",
    surface: "#faf7f7",
    foreground: "#1a1a1a",
    radius: "sm",
    button_shape: "square",
    section_spacing: "airy",
    heading_font: "sans",
    pdp: "editorial",
    collection: "standard",
    header: "centered",
    footer: "minimal",
    heroCopy: {
      title: "Skin first, colour second.",
      highlight: "colour second.",
      subtitle: "Dewy balms, featherweight tints, and everyday formulas designed to layer in minutes.",
      primary: "Shop skincare",
    },
    storyCopy: {
      title: "Thoughtful routines without fuss",
      html: "<p>Subtle paper-blush cards frame vibrant shade swatches and finish textures cleanly.</p>",
    },
  },
  {
    id: "precision-glass",
    name: "Precision Glass",
    vertical: "Hardware & Audio",
    mode: "light",
    description: "Soft anodised silver-grey backdrops with precision titanium blue links and generous spacing.",
    base: "pulse",
    accent: "#0071e3",
    background: "#f5f5f7",
    surface: "#ffffff",
    foreground: "#1d1d1f",
    radius: "xl",
    button_shape: "pill",
    section_spacing: "airy",
    heading_font: "sans",
    pdp: "editorial",
    collection: "standard",
    header: "centered",
    footer: "columns",
    heroCopy: {
      title: "Machined clarity in every detail.",
      highlight: "every detail.",
      subtitle: "Acoustically balanced monitors, modular docks, and milled aluminium accessories.",
      primary: "Explore lineup",
    },
    storyCopy: {
      title: "Quiet surfaces, lucid engineering",
      html: "<p>Wide studio breathing room keeps technical specs effortless to compare at a glance.</p>",
    },
  },
  {
    id: "schematic-orange",
    name: "Schematic Grid",
    vertical: "Audio & Synthesizers",
    mode: "light",
    description: "Technical laboratory grey paired with sharp industrial orange controls and square switches.",
    base: "pulse",
    accent: "#c43b00",
    background: "#eef0ef",
    surface: "#f9faf9",
    foreground: "#111111",
    radius: "sm",
    button_shape: "square",
    section_spacing: "compact",
    heading_font: "sans",
    pdp: "classic",
    collection: "sidebar",
    header: "standard",
    footer: "minimal",
    heroCopy: {
      title: "Field instruments built to travel.",
      highlight: "to travel.",
      subtitle: "Pocket synths, tactile mixers, and precision cables calibrated for portable studios.",
      primary: "Open schematic shelf",
    },
    storyCopy: {
      title: "Modular hardware index",
      html: "<p>Square indicators, crisp hairline borders, and high-visibility orange triggers feel like a studio console.</p>",
    },
  },
  {
    id: "champagne-hall",
    name: "Champagne Hall",
    vertical: "Acoustic & Living",
    mode: "light",
    description: "Warm ivory plaster rooms accented by brushed bronze hardware and restrained uppercase sans.",
    base: "glow",
    accent: "#7a5c2e",
    background: "#fcfaee",
    surface: "#ffffff",
    foreground: "#171717",
    radius: "sm",
    button_shape: "pill",
    section_spacing: "airy",
    heading_font: "sans",
    uppercase: true,
    pdp: "editorial",
    collection: "standard",
    header: "centered",
    footer: "columns",
    heroCopy: {
      title: "ARCHITECTURAL SOUND AT HOME",
      highlight: "SOUND",
      subtitle: "Hand-finished oak grilles and spun aluminium acoustic systems crafted for living spaces.",
      primary: "DISCOVER SYSTEMS",
    },
    storyCopy: {
      title: "MATERIAL PERMANENCE",
      html: "<p>Ivory plaster warmth balances refined bronze accents for high-consideration flagship catalogues.</p>",
    },
  },
  {
    id: "dark-roast",
    name: "Dark Roast",
    vertical: "Specialty Pantry",
    mode: "dark",
    description: "Espresso charcoal surfaces lit by sun-warmed ochre-gold highlights and strong uppercase sans.",
    base: "pulse",
    accent: "#c79f00",
    background: "#0e1311",
    surface: "#171f1c",
    foreground: "#f4f4f0",
    radius: "sm",
    button_shape: "rounded",
    section_spacing: "regular",
    heading_font: "sans",
    uppercase: true,
    headerSurface: { bg: "#0e1311", fg: "#f4f4f0", muted: "#cbd5e1" },
    heroSurface: { bg: "#171f1c", fg: "#f4f4f0", muted: "#d6d3c4" },
    pdp: "editorial",
    collection: "sidebar",
    header: "standard",
    footer: "minimal",
    heroCopy: {
      title: "SMALL-BATCH ROASTED DAILY",
      highlight: "ROASTED DAILY",
      subtitle: "Single-estate whole beans, ceramic pour-over cones, and chilled cold-brew concentrates.",
      primary: "SHOP ROASTS",
    },
    storyCopy: {
      title: "FROM HIGHLAND LOTS",
      html: "<p>Deep forest charcoal backdrops make warm kraft packaging and origin tasting notes stand out.</p>",
    },
  },
  {
    id: "coral-bazaar",
    name: "Coral Bazaar",
    vertical: "Curated Goods",
    mode: "light",
    description: "Friendly marketplace cards on bright white surfaces anchored by signature coral-crimson pills.",
    base: "glow",
    accent: "#d61f45",
    background: "#ffffff",
    surface: "#ffffff",
    foreground: "#222222",
    radius: "lg",
    button_shape: "rounded",
    section_spacing: "regular",
    heading_font: "sans",
    pdp: "classic",
    collection: "standard",
    header: "centered",
    footer: "columns",
    heroCopy: {
      title: "Finds curated for every weekend.",
      highlight: "every weekend.",
      subtitle: "Independent maker goods, portable travel companions, and neighbourhood picks in one marketplace.",
      primary: "Explore picks",
    },
    storyCopy: {
      title: "Browsable cards, instant clarity",
      html: "<p>Generous rounded cards and warm coral buttons guide discovery across dense visual categories.</p>",
    },
  },
  {
    id: "botanical-apothecary",
    name: "Botanical Apothecary",
    vertical: "Fragrance & Rituals",
    mode: "light",
    description: "Warm apothecary parchment with espresso ink, literary serifs, and sharp label typography.",
    base: "glow",
    accent: "#181512",
    background: "#f2e9de",
    surface: "#faf6f0",
    foreground: "#181512",
    radius: "sm",
    button_shape: "square",
    section_spacing: "airy",
    heading_font: "serif",
    uppercase: true,
    pdp: "editorial",
    collection: "standard",
    header: "centered",
    footer: "minimal",
    heroCopy: {
      title: "SMALL-BATCH DISTILLATIONS",
      highlight: "DISTILLATIONS",
      subtitle: "Wood-aged botanical extracts, hand-poured candles, and travel vials with story notes.",
      primary: "EXPLORE SCENTS",
    },
    storyCopy: {
      title: "NOTES FROM THE DISPENSARY",
      html: "<p>Apothecary cream stock and editorial serif contrast celebrate artisanal ingredients and story.</p>",
    },
  },
  {
    id: "carbon-telemetry",
    name: "Carbon Telemetry",
    vertical: "Performance & Auto",
    mode: "dark",
    description: "Dark carbon-chassis cockpit paired with high-contrast racing yellow indicators and angular edges.",
    base: "pulse",
    accent: "#e5ac00",
    background: "#0b0b0d",
    surface: "#151519",
    foreground: "#ffffff",
    radius: "sm",
    button_shape: "square",
    section_spacing: "compact",
    heading_font: "sans",
    uppercase: true,
    headerSurface: { bg: "#0b0b0d", fg: "#ffffff", muted: "#d1d5db" },
    heroSurface: { bg: "#151519", fg: "#ffffff", muted: "#e5e7eb" },
    pdp: "classic",
    collection: "sidebar",
    header: "standard",
    footer: "minimal",
    heroCopy: {
      title: "TRACK-TUNED PERFORMANCE PARTS",
      highlight: "PERFORMANCE",
      subtitle: "Lightweight forged accessories, technical luggage, and cockpit instrumentation.",
      primary: "CONFIGURE GEAR",
    },
    storyCopy: {
      title: "HIGH-CONTRAST INSTRUMENTATION",
      html: "<p>Sharp right angles and yellow signal buttons deliver split-second readability on dark panels.</p>",
    },
  },
  {
    id: "archival-folio",
    name: "Archival Folio",
    vertical: "Print & Collector Editions",
    mode: "light",
    description: "Museum rag paper with ink black type, gilded brass rules, and classical book typography.",
    base: "glow",
    accent: "#7d6128",
    background: "#f7f5f0",
    surface: "#ffffff",
    foreground: "#181410",
    radius: "sm",
    button_shape: "square",
    section_spacing: "airy",
    heading_font: "serif",
    pdp: "editorial",
    collection: "standard",
    header: "centered",
    footer: "minimal",
    heroCopy: {
      title: "Numbered Folios & Rare Monographs",
      highlight: "Rare Monographs",
      subtitle: "Cloth-bound collector printings, archival lithographs, and exhibition catalogues.",
      primary: "Browse editions",
    },
    storyCopy: {
      title: "Printed in measured runs",
      html: "<p>Muted brass hairlines and timeless serif headlines evoke classical Italian folio publishing.</p>",
    },
  },
];

export const UI_KIT_STYLES = Object.freeze(SPECS.map(buildArchetype));
export const UI_KIT_SLUGS = Object.freeze(UI_KIT_STYLES.map((s) => s.id));
const BY_SLUG = new Map(UI_KIT_STYLES.map((s) => [s.id, s]));

export function isUiKitSlug(slug) {
  return BY_SLUG.has(String(slug || "").toLowerCase());
}

export function uiKitStyleOf(slug, version = null) {
  const pkg = BY_SLUG.get(String(slug || "").toLowerCase()) || null;
  if (!pkg) return null;
  if (version != null && pkg.version !== version) return null;
  return pkg;
}

export function latestUiKitStyle(slug) {
  return uiKitStyleOf(slug);
}

export function latestUiKitStyles() {
  return UI_KIT_STYLES;
}

// Strip internal preview `meta` so persisted rows match exact storeasy-theme/1 schema.
export function serialiseUiKitPackage(pkg) {
  if (!pkg) return null;
  const { meta: _meta, ...clean } = pkg;
  return clean;
}

export function uiKitCard(pkg) {
  const clean = serialiseUiKitPackage(pkg);
  return {
    id: clean.id,
    version: clean.version,
    name: clean.name,
    description: clean.description,
    base: clean.base,
    vertical: pkg.meta.vertical,
    mode: pkg.meta.mode,
    uppercase: pkg.meta.uppercase,
    brutalist: pkg.meta.brutalist,
    swatch: [...pkg.meta.swatch],
    headingFont: clean.tokens.heading_font,
    radius: clean.tokens.radius,
    buttonShape: clean.tokens.button_shape,
    tokens: { ...clean.tokens },
    surfaces: clean.surfaces,
    templates: {
      pdp: clean.templates.pdp,
      collection: clean.templates.collection,
      header: clean.templates.header,
      footer: clean.templates.footer,
    },
    styles: clean.styles,
  };
}

// Edge-safe deterministic package ID matching flagshipPackageId() format:
// `thm_<first 16 hex of sha256("storeasy:<slug>@<version>")>`.
export async function uiKitPackageId(slug, version = EDITION) {
  const data = new TextEncoder().encode(`storeasy:${slug}@${version}`);
  const buf = await globalThis.crypto.subtle.digest("SHA-256", data);
  const hex = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  return `thm_${hex.slice(0, 16)}`;
}
