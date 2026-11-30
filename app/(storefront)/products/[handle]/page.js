import Link from "next/link";
import { notFound } from "next/navigation";
import TrackEvent from "@/components/analytics/TrackEvent";
import { PdpClassic, PdpEditorial } from "@/components/pdp/PdpLayouts";
import { getProductByHandle } from "@/lib/repo";
import { resolvedPdpExtras, resolvedPdpPairs, resolvedProductOverride, resolvedSurfaceTemplateFor, previewEntityRow, productPreviewView } from "@/lib/content/resolve";
import { productPage, defaultVariantsByHandles } from "@/lib/catalog/effective";
import { numericId } from "@/lib/ids";
import { abs, siteName } from "@/lib/site";
import { tfetch } from "@/lib/storefront-request";
import { storefrontMarket } from "@/lib/market-request";
import { convertPrice } from "@/lib/markets";
import { ldJson, reviewRating } from "@/lib/reviews/jsonld";

export const dynamic = "force-dynamic";

// P4-EFFECTIVE (OVL-03, OVL-08 fallback chain): every value here is the
// effective one (lib/catalog/effective.js through getProductByHandle): the
// founder's published SEO title and description first, then the title and a
// trimmed description, which was the only behaviour before.
const metaDescription = (p) => p.seo_description || (p.description ? p.description.slice(0, 160) : undefined);

// P4-OVL07 (PV-03, plan decision 14): in a founder's documents preview, this
// product's saved draft is laid over its live content here, on this page only
// (previewEntityRow is null for everyone else, shoppers included). The
// product is then read as if that draft were live. The cart, search and the
// sitemap never read a draft. Returns { product, draft } (draft: the row, or
// null).
async function productFor(handle) {
  const product = await getProductByHandle(handle);
  if (!product) return { product: null, draft: null };
  const draft = await previewEntityRow("product_content", product.id);
  if (!draft) return { product, draft: null };
  return { product: (await productPage(handle, { overlay: draft })) || product, draft };
}

export async function generateMetadata({ params }) {
  const { handle } = await params;
  const { product: p } = await tfetch(() => productFor(handle));
  // Thrown HERE (before streaming starts) so the response is a REAL 404 —
  // inside the page body the loading.js boundary has already committed a 200.
  if (!p) notFound();
  const title = p.seo_title || p.title;
  const description = metaDescription(p);
  const shareImage = p.og_image || p.featured_image;
  return {
    title,
    description,
    alternates: { canonical: `/products/${handle}` },
    openGraph: {
      type: "website",
      title,
      description,
      url: `/products/${handle}`,
      ...(shareImage ? { images: [{ url: shareImage }] } : {}),
    },
  };
}

// Product + BreadcrumbList structured data for rich results.
// Phase 8 line 4: in the shopper's market (price and priceCurrency), the same
// convertPrice the page and cart show; no market → exactly as before.
// Phase 9 line 1: aggregateRating (lib/reviews/jsonld.js reviewRating) only
// when the Reviews stars are live and a review is approved; else none.
function productJsonLd(product, brandName, market = null, aggregateRating = null) {
  const amt = (v) => String(market ? convertPrice(v ?? 0, market) : v ?? 0);
  const cur = market ? market.currency : product.currency || "INR";
  const offers =
    product.price_min === product.price_max
      ? {
          "@type": "Offer",
          price: amt(product.price_min),
          priceCurrency: cur,
          availability: product.available
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
          url: abs(`/products/${product.handle}`),
        }
      : {
          "@type": "AggregateOffer",
          lowPrice: amt(product.price_min),
          highPrice: amt(product.price_max ?? product.price_min),
          priceCurrency: cur,
          availability: product.available
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
          offerCount: String(product.variants?.length || 1),
        };
  return [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.title,
      description: product.description || undefined,
      image: (product.images || []).slice(0, 6).map((i) => i.url),
      brand: { "@type": "Brand", name: product.display_vendor || brandName },
      url: abs(`/products/${product.handle}`),
      offers,
      ...(aggregateRating ? { aggregateRating } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: abs("/") },
        { "@type": "ListItem", position: 2, name: "Collections", item: abs("/collections") },
        { "@type": "ListItem", position: 3, name: product.title, item: abs(`/products/${product.handle}`) },
      ],
    },
  ];
}

export default async function ProductPage({ params }) {
  const { handle } = await params;
  const { product, pairs, brandName, extras, override, template } = await tfetch(async () => {
    const { product, draft } = await productFor(handle);
    if (!product) return { product: null };
    // "Pairs well with" (S23): manual placement, else same-collection auto.
    // S39 (MC05): per-product presentation override — modules + badge.
    // S53 (0B-2): both are release-gated now (drafts stay draft until publish).
    // P4-OVL07: on a documents store they come from the product's live row.
    const [pairs, extras, override, surface] = await Promise.all([
      resolvedPdpPairs(product.id, { limit: 4 }),
      resolvedPdpExtras(),
      resolvedProductOverride(product.id),
      resolvedSurfaceTemplateFor("pdp", product.id), // S56/S57: family default or this product's explicit assignment
    ]);
    // P4-OVL07: a founder's preview shows this product's draft instead
    if (draft) {
      const view = await productPreviewView(product.id, draft, { limit: 4 });
      const pvPairs = view.pairs?.products?.length
        ? {
            ...view.pairs,
            products: await defaultVariantsByHandles(view.pairs.products.map((p) => p.handle)).then((m) =>
              view.pairs.products.map((p) => ({ ...p, defaultVariantId: m.get(p.handle)?.variantId || null, singleVariant: m.get(p.handle)?.single === true })),
            ),
          }
        : view.pairs;
      return { product, pairs: pvPairs, brandName: siteName(), extras, override: view.override, template: view.surface.template };
    }
    const enrichedPairs = pairs?.products?.length
      ? {
          ...pairs,
          products: await defaultVariantsByHandles(pairs.products.map((p) => p.handle)).then((m) =>
            pairs.products.map((p) => ({ ...p, defaultVariantId: m.get(p.handle)?.variantId || null, singleVariant: m.get(p.handle)?.single === true })),
          ),
        }
      : pairs;
    return { product, pairs: enrichedPairs, brandName: siteName(), extras, override, template: surface.template };
  });
  if (!product) notFound();
  const { market } = await tfetch(() => storefrontMarket());
  const rating = await tfetch(() => reviewRating(product));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: ldJson(productJsonLd(product, brandName, market, rating)) }}
      />
      <TrackEvent
        name="view_item"
        data={{
          value: product.price_min,
          currency: product.currency || "INR",
          items: [
            {
              id: numericId(product.id),
              name: product.title,
              price: product.price_min,
              quantity: 1,
            },
          ],
        }}
      />
      <nav className="mb-5 text-sm text-sf-text-faint">
        <Link href="/" className="hover:text-sf-text-muted">
          Home
        </Link>{" "}
        / <span className="text-sf-text-subtle">{product.display_type || "Product"}</span> /{" "}
        <span className="text-sf-text-muted">{product.title}</span>
      </nav>

      {/* S56: template variants over the SAME purchase/gallery components —
          the family default is picked in Theme → Page templates. */}
      {template === "editorial" ? (
        <PdpEditorial product={product} override={override} extras={extras} pairs={pairs} />
      ) : (
        <PdpClassic product={product} override={override} extras={extras} pairs={pairs} />
      )}
    </div>
  );
}
