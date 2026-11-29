import Link from "next/link";
import { notFound } from "next/navigation";
import ProductGrid from "@/components/ProductGrid";
import CollectionControls from "@/components/CollectionControls";
import Pagination from "@/components/Pagination";
import TrackEvent from "@/components/analytics/TrackEvent";
import { getCollectionByHandle, getProductsInCollection, getCollectionTypeFacets, COLLECTION_SORTS } from "@/lib/repo";
import { facetSearchDb, PER_PAGE as FACET_PAGE_SIZE } from "@/lib/catalog/facets";
import { numericId } from "@/lib/ids";
import { abs } from "@/lib/site";
import { tfetch } from "@/lib/storefront-request";
import { collectionOfferTitles } from "@/lib/offers/store";
import CollectionOfferNote from "@/components/CollectionOfferNote";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 48;
const pageNum = (sp) => Math.max(1, Number(sp?.page) || 1);
const moneyBound = (v) => (typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v.trim()) : null);
const PRICE_PRESETS = [
  { label: "Under 500", min: null, max: 500 },
  { label: "500 to 1,500", min: 500, max: 1500 },
  { label: "1,500+", min: 1500, max: null },
];

// S38 (SF03): sort + filters are URL-backed (?sort=&type=&instock=1&vendor=&min=&max=&page=)
function readParams(sp) {
  const sort = COLLECTION_SORTS.includes(sp?.sort) ? sp.sort : "featured";
  const type = typeof sp?.type === "string" ? sp.type.slice(0, 80) : "";
  const vendor = typeof sp?.vendor === "string" ? sp.vendor.slice(0, 80) : "";
  let min = moneyBound(sp?.min);
  let max = moneyBound(sp?.max);
  if (min != null && max != null && min > max) [min, max] = [max, min];
  const inStock = sp?.instock === "1";
  return { sort, type, vendor, min, max, inStock };
}

const qs = (handle, { sort, type, vendor, min, max, inStock, page }) => {
  const p = new URLSearchParams();
  if (sort && sort !== "featured") p.set("sort", sort);
  if (type) p.set("type", type);
  if (vendor) p.set("vendor", vendor);
  if (min != null) p.set("min", String(min));
  if (max != null) p.set("max", String(max));
  if (inStock) p.set("instock", "1");
  if (page && page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/collections/${handle}?${s}` : `/collections/${handle}`;
};

export async function generateMetadata({ params, searchParams }) {
  const { handle } = await params;
  const page = pageNum(await searchParams);
  const c = await tfetch(() => getCollectionByHandle(handle));
  // Real 404 status must come from metadata — the loading boundary commits
  // a 200 before the page body can call notFound().
  if (!c) notFound();
  return {
    title: page > 1 ? `${c.title} — page ${page}` : c.title,
    description: c.description ? c.description.slice(0, 160) : undefined,
    // canonical ignores filters/sort — they're views of the same list
    alternates: { canonical: page > 1 ? `/collections/${handle}?page=${page}` : `/collections/${handle}` },
  };
}

export default async function CollectionPage({ params, searchParams }) {
  const { handle } = await params;
  const sp = await searchParams;
  const page = pageNum(sp);
  const filters = readParams(sp);
  const collection = await tfetch(() => getCollectionByHandle(handle));
  if (!collection) notFound();

  const usesMultiFacet = Boolean(filters.vendor || filters.min != null || filters.max != null);
  const pageSize = usesMultiFacet ? FACET_PAGE_SIZE : PAGE_SIZE;

  const { products, total, facets, vendorFacets, template } = await tfetch(async () => {
    // S53 (0B-2): pin order is release-gated — the resolver supplies the
    // frozen pins in live mode, the draft table in preview/pre-publish.
    const { resolvedCollectionPins, resolvedSurfaceTemplateFor, previewEntityRow, collectionPreviewView } = await import("@/lib/content/resolve");
    const draft = await previewEntityRow("collection_content", collection.id);
    const [pins, surface] = draft
      ? await collectionPreviewView(handle, collection.id, draft).then((v) => [v.pins, v.surface])
      : await Promise.all([resolvedCollectionPins(handle), resolvedSurfaceTemplateFor("collection", collection.id)]);
    if (usesMultiFacet) {
      const fRes = await facetSearchDb({
        q: "",
        types: filters.type ? [filters.type] : [],
        vendors: filters.vendor ? [filters.vendor] : [],
        options: [],
        min: filters.min,
        max: filters.max,
        instock: filters.inStock,
        sort: filters.sort === "featured" ? "relevance" : filters.sort,
        page,
        collectionHandle: handle,
      });
      return {
        products: (fRes.hits || []).map((h) => ({
          id: h.handle,
          handle: h.handle,
          title: h.title,
          display_type: h.type || null,
          price_min: h.price,
          price_max: h.price,
          compare_at_min: null,
          currency: h.currency || "INR",
          available: Boolean(h.available),
          featured_image: h.image || null,
          featured_image_alt: h.title,
        })),
        total: fRes.found,
        facets: (fRes.counts?.type || []).map((t) => ({ type: t.value, count: t.count })),
        vendorFacets: (fRes.counts?.vendor || []).map((v) => ({ vendor: v.value, count: v.count })),
        template: surface.template,
      };
    }
    const [{ products, total }, facets] = await Promise.all([
      getProductsInCollection(handle, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE, ...filters, pins }),
      getCollectionTypeFacets(handle),
    ]);
    return { products, total, facets, vendorFacets: [], template: surface.template };
  });
  // Phase 8 line 5: the live collection offers' titles (never their targets);
  // a failed read shows no note rather than failing the page
  const offerTitles = await tfetch(() => collectionOfferTitles(handle)).catch(() => []);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (page > totalPages && total > 0) notFound();
  const filtered = Boolean(filters.type || filters.vendor || filters.min != null || filters.max != null || filters.inStock || filters.sort !== "featured");

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <TrackEvent
        name="view_item_list"
        data={{
          params: { item_list_id: handle, item_list_name: collection.title },
          items: products.slice(0, 10).map((p) => ({
            id: numericId(p.id),
            name: p.title,
            price: p.price_min,
          })),
        }}
      />
      <nav className="mb-4 text-sm text-sf-text-faint">
        <Link href="/" className="hover:text-sf-text-muted">
          Home
        </Link>{" "}
        /{" "}
        <Link href="/collections" className="hover:text-sf-text-muted">
          Collections
        </Link>{" "}
        / <span className="text-sf-text-muted">{collection.title}</span>
      </nav>

      <h1 className="text-3xl font-extrabold tracking-tight">{collection.title}</h1>
      {collection.description ? (
        <p className="mt-3 max-w-2xl text-sf-text-subtle">{collection.description}</p>
      ) : null}
      <CollectionOfferNote titles={offerTitles} />
      <p className="mt-2 text-sm text-sf-text-faint">
        {total} {total === 1 ? "product" : "products"}
        {totalPages > 1 ? ` · page ${page} of ${totalPages}` : ""}
      </p>

      {/* S56: template variants — "standard" keeps the original filter bar;
          "sidebar" moves the SAME link-based filters into a left rail on
          desktop (every state still has a URL). Picked in Theme → Page
          templates, release-governed. */}
      {(() => {
        const facetChip = (f) => {
          const active = filters.type === f.type;
          return (
            <Link
              key={f.type}
              href={qs(handle, { ...filters, type: active ? "" : f.type })}
              aria-pressed={active}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                active ? "border-sf-inverse bg-sf-inverse text-sf-on-inverse" : "border-sf-border bg-sf-surface text-sf-text-body hover:border-sf-border-hover"
              }`}
            >
              {f.type} <span className={active ? "text-sf-on-inverse-muted" : "text-sf-text-faint"}>{f.count}</span>
            </Link>
          );
        };
        const inStockChip = (
          <Link
            href={qs(handle, { ...filters, inStock: !filters.inStock })}
            aria-pressed={filters.inStock}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              filters.inStock ? "border-sf-accent-text bg-sf-accent-soft text-sf-on-accent-soft" : "border-sf-border bg-sf-surface text-sf-text-body hover:border-sf-border-hover"
            }`}
          >
            In stock
          </Link>
        );
        const priceChips = PRICE_PRESETS.map((pr) => {
          const active = filters.min === pr.min && filters.max === pr.max;
          return (
            <Link
              key={pr.label}
              href={qs(handle, { ...filters, min: active ? null : pr.min, max: active ? null : pr.max })}
              aria-pressed={active}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                active ? "border-sf-inverse bg-sf-inverse text-sf-on-inverse" : "border-sf-border bg-sf-surface text-sf-text-body hover:border-sf-border-hover"
              }`}
            >
              {pr.label}
            </Link>
          );
        });
        const vendorChips =
          vendorFacets.length > 1
            ? vendorFacets.slice(0, 6).map((vf) => {
                const active = filters.vendor === vf.vendor;
                return (
                  <Link
                    key={vf.vendor}
                    href={qs(handle, { ...filters, vendor: active ? "" : vf.vendor })}
                    aria-pressed={active}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      active ? "border-sf-inverse bg-sf-inverse text-sf-on-inverse" : "border-sf-border bg-sf-surface text-sf-text-body hover:border-sf-border-hover"
                    }`}
                  >
                    {vf.vendor} <span className={active ? "text-sf-on-inverse-muted" : "text-sf-text-faint"}>{vf.count}</span>
                  </Link>
                );
              })
            : null;
        const clearLink = filtered && (
          <Link href={`/collections/${handle}`} className="text-sm font-medium text-sf-accent-text hover:underline">
            Clear all
          </Link>
        );
        const controls = (
          <CollectionControls
            basePath={`/collections/${handle}`}
            params={{
              ...(filters.type ? { type: filters.type } : {}),
              ...(filters.vendor ? { vendor: filters.vendor } : {}),
              ...(filters.min != null ? { min: String(filters.min) } : {}),
              ...(filters.max != null ? { max: String(filters.max) } : {}),
              ...(filters.inStock ? { instock: "1" } : {}),
            }}
            sort={filters.sort}
          />
        );
        const grid =
          products.length === 0 ? (
            <div className="rounded-sf-card border border-sf-border bg-sf-surface-muted p-10 text-center">
              <p className="font-medium text-sf-text-body">
                {filtered ? "Nothing matches these filters." : "No products in this collection yet."}
              </p>
              {filtered && (
                <Link href={`/collections/${handle}`} className="mt-3 inline-block rounded-full bg-sf-inverse px-5 py-2.5 text-sm font-semibold text-sf-on-inverse hover:bg-sf-inverse-hover">
                  Clear all filters
                </Link>
              )}
            </div>
          ) : (
            <ProductGrid products={products} priorityCount={4} />
          );

        if (template === "sidebar") {
          return (
            <div data-collection-template="sidebar" className="mt-6 gap-8 lg:grid lg:grid-cols-[13rem_1fr]">
              <aside className="mb-6 lg:mb-0 lg:sticky lg:top-24 lg:self-start" aria-label="Filters">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-sf-text-faint">Filter</p>
                <div className="flex flex-wrap gap-2 lg:flex-col lg:items-start">
                  {facets.length > 1 && facets.map(facetChip)}
                  {inStockChip}
                </div>
                <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-sf-text-faint">Price</p>
                <div className="flex flex-wrap gap-1.5 lg:flex-col lg:items-start">{priceChips}</div>
                {vendorChips ? (
                  <>
                    <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-sf-text-faint">Brand</p>
                    <div className="flex flex-wrap gap-1.5 lg:flex-col lg:items-start">{vendorChips}</div>
                  </>
                ) : null}
                <div className="mt-4 flex flex-wrap items-center gap-3 lg:flex-col lg:items-start">
                  {controls}
                  {clearLink}
                </div>
              </aside>
              {/* data-sec: S59 surface designer click-target */}
              <div data-sec="collection-products">{grid}</div>
            </div>
          );
        }
        return (
          <div data-collection-template="standard">
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {facets.length > 1 && facets.map(facetChip)}
              {inStockChip}
              {priceChips}
              {vendorChips}
              <span className="ml-auto flex items-center gap-3">
                {clearLink}
                {controls}
              </span>
            </div>
            <div data-sec="collection-products" className="mt-8">{grid}</div>
          </div>
        );
      })()}

      <Pagination page={page} totalPages={totalPages} hrefFor={(p) => qs(handle, { ...filters, page: p })} variant={template === "sidebar" ? "numbered" : "numbered"} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: abs("/") },
              { "@type": "ListItem", position: 2, name: "Collections", item: abs("/collections") },
              { "@type": "ListItem", position: 3, name: collection.title, item: abs(`/collections/${handle}`) },
            ],
          }),
        }}
      />
    </div>
  );
}
