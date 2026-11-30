// Release 1.1.0 regression & integration suite for the Storeasy UI Kit:
//   - 20 curated style archetypes (format, contrast, styles, deterministic ids)
//   - 11 new storefront section kinds & 2 multi-layout section upgrades (SSR + registry)
//   - Lazy section sources (0 DB queries when unbound)
//   - Conversion components: Header/Footer variants, Pagination, PdpTabs, FBT,
//     ReviewsHistogram, ProductCard + QuickAdd
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire, registerHooks } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const swc = require("next/dist/build/swc/index.js");
await swc.loadBindings();

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "next/link") {
      return {
        url: "data:text/javascript," + encodeURIComponent(`import React from "react"; export default function Link({ href, children, ...rest }) { return React.createElement("a", { href, ...rest }, children); }`),
        shortCircuit: true,
        format: "module",
      };
    }
    if (spec === "next/navigation") {
      return {
        url: "data:text/javascript," + encodeURIComponent(`export function useRouter() { return { push() {}, refresh() {} }; } export function usePathname() { return "/"; }`),
        shortCircuit: true,
        format: "module",
      };
    }
    if (spec === "next/image") {
      return {
        url: "data:text/javascript," + encodeURIComponent(`import React from "react"; export default function Img({ src, alt, fill, priority, unoptimized, ...rest }) { return React.createElement("img", { src, alt: alt || "", ...rest }); }`),
        shortCircuit: true,
        format: "module",
      };
    }
    if (spec.startsWith("@/")) {
      const base = join(ROOT, spec.slice(2));
      return next(pathToFileURL(/\.\w+$/.test(base) ? base : `${base}.js`).href, ctx);
    }
    return next(spec, ctx);
  },
});

// Recursive ESM+JSX loader for component trees
async function loadTree(rel, stubs = {}, seen = new Map()) {
  const abs = rel.startsWith("/") ? rel : join(ROOT, rel);
  if (seen.has(abs)) return seen.get(abs);
  const mod = { exports: {} };
  seen.set(abs, mod.exports);
  const src = await readFile(abs, "utf8");
  const { code } = await swc.transform(src, {
    filename: abs,
    jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "automatic" } }, target: "es2022" },
    module: { type: "commonjs" },
  });
  const deps = new Map();
  for (const [, id] of code.matchAll(/require\("([^"]+)"\)/g)) {
    if (id in stubs || deps.has(id)) continue;
    if (id === "react" || id === "react/jsx-runtime") continue;
    if (id === "next/link") {
      deps.set(id, { __esModule: true, default: ({ href, children, prefetch, ...p }) => React.createElement("a", { href, ...p }, children) });
      continue;
    }
    if (id === "next/navigation") {
      deps.set(id, { useRouter: () => ({ push() {}, refresh() {} }) });
      continue;
    }
    if (id === "next/image") {
      deps.set(id, { __esModule: true, default: ({ src: s, alt = "", fill, priority, unoptimized, ...p }) => React.createElement("img", { src: s, alt, ...p }) });
      continue;
    }
    if (id.startsWith("@/") || id.startsWith(".")) {
      const target = id.startsWith("@/") ? join(ROOT, id.slice(2)) : resolve(dirname(abs), id);
      const resolved = /\.\w+$/.test(target) ? target : `${target}.js`;
      if (/(^|\/)(components)\//.test(resolved)) deps.set(id, await loadTree(resolved, stubs, seen));
      else deps.set(id, await import(pathToFileURL(resolved).href));
    } else {
      deps.set(id, require(id));
    }
  }
  const req = (id) => {
    if (id in stubs) return stubs[id];
    if (id === "react") return React;
    if (id === "react/jsx-runtime") return require("react/jsx-runtime");
    if (deps.has(id)) return deps.get(id);
    throw new Error(`Unresolved import ${id} in ${abs}`);
  };
  new Function("require", "module", "exports", code)(req, mod, mod.exports);
  seen.set(abs, mod.exports);
  return mod.exports;
}

let pass = 0;
let fail = 0;
async function t(name, fn) {
  try {
    await fn();
    pass++;
    console.log(`✓ ${name}`);
  } catch (e) {
    fail++;
    console.error(`✗ ${name}\n   ${e?.stack || e}`);
  }
}

await t("20 UI Kit style archetypes pass package validation, styles, contrast, and deterministic ids", async () => {
  const UI = await import("../lib/themes/ui-kit-styles.js");
  const { FLAGSHIP_SLUGS } = await import("../lib/themes/flagships.js");
  const { parseThemePackage } = await import("../lib/themes/package-validate.js");
  const { validateStyles } = await import("../lib/themes/styles.js");
  const { checkBrand, KIT_SURFACES } = await import("../lib/brand.js");

  assert.equal(UI.UI_KIT_STYLES.length, 20);
  assert.equal(new Set(UI.UI_KIT_SLUGS).size, 20);
  assert.ok(UI.UI_KIT_STYLES.some((s) => s.meta.mode === "dark"));
  assert.ok(UI.UI_KIT_STYLES.some((s) => s.meta.mode === "light"));

  for (const raw of UI.UI_KIT_STYLES) {
    assert.ok(!FLAGSHIP_SLUGS.includes(raw.id), `${raw.id} collides with flagship`);
    assert.ok(UI.isUiKitSlug(raw.id));
    const pkg = UI.serialiseUiKitPackage(raw);
    const parsed = parseThemePackage(JSON.stringify(pkg));
    assert.ok(parsed.pkg, `${raw.id}: ${JSON.stringify(parsed.issues)}`);
    assert.equal(validateStyles(pkg.styles).length, 0, `${raw.id} styles`);
    const kit = Object.keys(KIT_SURFACES).filter((k) => k.startsWith(`${pkg.base}-`)).sort().at(-1);
    const errs = checkBrand(pkg.tokens, { kit, surfaces: pkg.surfaces }).issues.filter((i) => i.severity === "error");
    assert.equal(errs.length, 0, `${raw.id} contrast: ${errs.map((e) => e.message).join("; ")}`);
    const id = await UI.uiKitPackageId(pkg.id, pkg.version);
    assert.match(id, /^thm_[0-9a-f]{16}$/);
    const card = UI.uiKitCard(raw);
    assert.ok(card.vertical && card.swatch.length === 3);
  }
});

const NEW_SECTIONS = [
  "promo_bar",
  "hero_slider",
  "trust_strip",
  "product_tabs",
  "editorial_bento",
  "routine_steps",
  "comparison_table",
  "hotspot_showcase",
  "newsletter",
  "press_quotes",
  "ugc_gallery",
];

await t("All 11 new UI Kit sections are registered, token-mapped, mapped in SectionView, and SSR-render all worstCase fixtures", async () => {
  const Reg = await import("../lib/registry/index.js");
  const Fix = await import("../lib/registry/fixtures.js");
  const { SECTION_TOKENS } = await import("../lib/registry/token-usage.js");
  const SecIdx = await loadTree("components/sections/index.js", {
    "@/lib/cms/section-data": { isPreviewRequest: async () => false },
    "@/lib/log": { slog() {} },
    "@/lib/tenant-context": { currentTenant: () => null },
  });

  assert.deepEqual(SecIdx.checkSectionComponents(Reg.sectionKinds()), []);
  for (const kind of NEW_SECTIONS) {
    assert.ok(Reg.sectionType(kind), `${kind} missing from registry`);
    assert.ok(Array.isArray(SECTION_TOKENS[kind]), `${kind} missing from SECTION_TOKENS`);
    assert.equal(typeof SecIdx.sectionComponent(kind), "function", `${kind} missing from COMPONENTS`);
    const wc = Fix.worstCase(kind);
    assert.ok(wc.cases.length > 0, `${kind} worstCase`);
    for (const c of wc.cases) {
      const html = renderToStaticMarkup(React.createElement(SecIdx.SectionView, { section: c.section, data: c.data, ctx: { surface: "home", secKey: c.section.id } }));
      assert.ok(html.includes(`data-section-kind="${kind}"`), `${kind}/${c.name} rendered empty or unkeyed`);
    }
  }
});

await t("Hero and Collections new layout variants render cleanly without mutating defaults", async () => {
  const Reg = await import("../lib/registry/index.js");
  const SecIdx = await loadTree("components/sections/index.js", {
    "@/lib/cms/section-data": { isPreviewRequest: async () => false },
    "@/lib/log": { slog() {} },
    "@/lib/tenant-context": { currentTenant: () => null },
  });

  for (const layout of ["default", "split", "spotlight", "editorial"]) {
    const sec = Reg.newSection("hero", { id: `sec_hero_${layout}` });
    sec.settings.layout = layout;
    const html = renderToStaticMarkup(React.createElement(SecIdx.SectionView, { section: sec, ctx: { surface: "home", secKey: sec.id } }));
    assert.ok(html.includes('data-part="hero"'), `hero/${layout}`);
    if (layout !== "default") assert.ok(html.includes(`data-hero-layout="${layout}"`), `hero layout attr ${layout}`);
  }

  const colsData = {
    collections: [1, 2, 3, 4].map((i) => ({ handle: `col-${i}`, title: `Collection ${i}`, product_count: i * 3, image: null })),
  };
  for (const layout of ["grid", "bento", "split", "avatars", "rail", "editorial_index", "triptych", "masonry"]) {
    const sec = Reg.newSection("collections", { id: `sec_col_${layout}` });
    sec.settings.layout = layout;
    const html = renderToStaticMarkup(React.createElement(SecIdx.SectionView, { section: sec, data: colsData, ctx: { surface: "home", secKey: sec.id } }));
    assert.ok(html.includes('data-part="collection-card"'), `collections/${layout}`);
    if (layout !== "grid") assert.ok(html.includes(`data-collections-layout="${layout}"`), `collections layout attr ${layout}`);
  }
});

await t("Lazy sources collections_products & products_by_handles run 0 queries when empty and batch cleanly when populated", async () => {
  const { getSource } = await import("../lib/registry/sources.js");
  let calls = 0;
  const repo = {
    getCollectionsByHandles: async (hs) => {
      calls++;
      return hs.map((h) => ({ handle: h, title: `Title ${h}` }));
    },
    getProductsInCollection: async (h) => {
      calls++;
      return { products: [{ handle: `p-${h}`, title: "Prod", price_min: 500, currency: "INR", available: true }] };
    },
    getProductsByHandles: async (hs) => {
      calls++;
      return hs.map((h) => ({ handle: h, title: `Prod ${h}`, price_min: 400, currency: "INR", available: true }));
    },
  };

  assert.deepEqual(await getSource("collections_products").resolve(repo, { collections: [] }), []);
  assert.deepEqual(await getSource("products_by_handles").resolve(repo, { products: [] }), []);
  assert.equal(calls, 0);

  const tabs = await getSource("collections_products").resolve(repo, { collections: ["top", "new"], limit: 4 });
  assert.equal(tabs.length, 2);
  assert.equal(tabs[0].title, "Title top");
  const prods = await getSource("products_by_handles").resolve(repo, { products: ["item-a"] });
  assert.equal(prods[0].title, "Prod item-a");
});

await t("Header, Footer, Pagination, PdpTabs, FBT, ReviewsHistogram, and ProductCard QuickAdd render cleanly via SSR", async () => {
  const seen = new Map();
  const { CartProvider } = await loadTree("components/cart/CartContext.js", {}, seen);
  const Header = (await loadTree("components/Header.js", {}, seen)).default;
  const Footer = (await loadTree("components/Footer.js", {}, seen)).default;
  const Pagination = (await loadTree("components/Pagination.js", {}, seen)).default;
  const PdpTabs = (await loadTree("components/pdp/PdpTabs.js", {}, seen)).default;
  const FBT = (await loadTree("components/pdp/FrequentlyBoughtTogether.js", {}, seen)).default;
  const ReviewsHistogram = (await loadTree("components/reviews/ReviewsHistogram.js", {}, seen)).default;
  const ProductCard = (await loadTree("components/ProductCard.js", {}, seen)).default;
  const QuickAdd = (await loadTree("components/ProductCardQuickAdd.js", {}, seen)).default;

  const withCart = (el) => renderToStaticMarkup(React.createElement(CartProvider, { initialCart: { items: [], count: 0, subtotal: 0, currency: "INR", total: 0 } }, el));

  for (const variant of ["standard", "centered", "floating_pill", "utility_dock"]) {
    const h = withCart(React.createElement(Header, { variant, logo: { text1: "Brand", text2: "Lab" }, collections: [{ handle: "all", title: "All" }] }));
    assert.ok(h.includes('data-part="header"'), `Header ${variant}`);
  }
  for (const variant of ["columns", "minimal", "wordmark", "split"]) {
    const f = withCart(React.createElement(Footer, { variant, logo: { text1: "Brand", text2: "Lab" }, legalName: "Brand Co" }));
    assert.ok(f.includes('data-part="footer"'), `Footer ${variant}`);
  }
  for (const variant of ["numbered", "load_more_progress", "editorial_counter"]) {
    const p = renderToStaticMarkup(React.createElement(Pagination, { page: 2, totalPages: 9, variant, hrefFor: (n) => `/collections/all?page=${n}` }));
    assert.ok(p.includes(`data-pagination-variant="${variant}"`), `Pagination ${variant}`);
  }

  const tabsHtml = renderToStaticMarkup(React.createElement(PdpTabs, { descriptionHtml: "<p>Full formula details</p>", accordionItems: [{ title: "Usage", html: "<p>Daily</p>" }] }));
  assert.ok(tabsHtml.includes('role="tablist"') && tabsHtml.includes("Full formula details") && tabsHtml.includes("Daily"));

  const fbtHtml = withCart(
    React.createElement(FBT, {
      primaryProduct: { handle: "a", title: "Primary", price_min: 500, available: true, currency: "INR", variants: [{ id: "gid://shopify/ProductVariant/1", price: 500, available: true }] },
      pairProducts: [{ handle: "b", title: "Mate", price_min: 300, available: true, currency: "INR", defaultVariantId: "gid://shopify/ProductVariant/2", singleVariant: true }],
    }),
  );
  assert.ok(fbtHtml.includes('data-sec="pdp-fbt"') && fbtHtml.includes("Frequently paired together"));

  // 1.1.1: never add a variant the shopper didn't choose. A sized pair product
  // (several variants) is left out; a sized primary is added only once the
  // buy box reports the chosen variant (no default first variant).
  const sized = { handle: "tee", title: "Sized Tee", price_min: 500, available: true, currency: "INR", variants: [{ id: "gid://shopify/ProductVariant/S", price: 500, available: true }, { id: "gid://shopify/ProductVariant/L", price: 500, available: true }] };
  const sizedPairHtml = withCart(React.createElement(FBT, { primaryProduct: { ...sized, variants: [sized.variants[0]] }, pairProducts: [{ handle: "c", title: "Sized Mate", price_min: 300, available: true, currency: "INR", defaultVariantId: "gid://shopify/ProductVariant/3", singleVariant: false }] }));
  assert.ok(!sizedPairHtml.includes("Sized Mate"), "a multi-variant pair product must not be offered with its first variant");
  const sizedPrimaryHtml = withCart(React.createElement(FBT, { primaryProduct: sized, pairProducts: [{ handle: "b", title: "Mate", price_min: 300, available: true, currency: "INR", defaultVariantId: "gid://shopify/ProductVariant/2", singleVariant: true }, { handle: "d", title: "Mate Two", price_min: 200, available: true, currency: "INR", defaultVariantId: "gid://shopify/ProductVariant/4", singleVariant: true }] }));
  assert.ok(!sizedPrimaryHtml.includes("ProductVariant/S") && !sizedPrimaryHtml.includes("Sized Tee"), "a multi-variant primary must not be pre-picked as its first variant");

  const histHtml = renderToStaticMarkup(
    React.createElement(ReviewsHistogram, {
      handle: "a",
      count: 10,
      activeStar: 5,
      distribution: [{ stars: 5, count: 8 }, { stars: 4, count: 2 }, { stars: 3, count: 0 }, { stars: 2, count: 0 }, { stars: 1, count: 0 }],
    }),
  );
  assert.ok(histHtml.includes('data-reviews-histogram=""') && histHtml.includes("Clear 5-star filter"));

  const cardHtml = withCart(
    React.createElement(ProductCard, {
      product: { handle: "alpha", title: "Alpha Item", price_min: 499, currency: "INR", available: true },
      actionSlot: React.createElement(QuickAdd, { handle: "alpha", available: true }),
    }),
  );
  assert.ok(cardHtml.includes('data-quick-add="alpha"'));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
