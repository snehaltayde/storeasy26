import Link from "next/link";
import Image from "@/components/StoreImage";
import CollectionCard from "@/components/CollectionCard";
import { isOptimizable } from "@/lib/image-src";
import { settingsOf } from "./parts";

// The collections grid (registry kind "collections"). Default layout ("grid")
// preserves exact base markup; UI Kit layout variants add bento, split,
// avatars, rail, editorial_index, triptych, and masonry modes.
function CollectionThumb({ c, className = "object-cover" }) {
  return c.image ? (
    <Image src={c.image} alt={c.image_alt || c.title} unoptimized={!isOptimizable(c.image)} fill sizes="320px" className={className} />
  ) : (
    <div className="absolute inset-0 bg-gradient-to-br from-sf-media-from to-sf-media-to" />
  );
}

function CollectionsSection({ section, data = {}, ctx = {}, attrs = {} }) {
  if (!CollectionsSection.shows(section, data)) return null;
  const s = settingsOf(section);
  const layout = typeof s.layout === "string" ? s.layout : "grid";
  const list = data.collections;

  if (!layout || layout === "grid") {
    return (
      <section data-sec={ctx.secKey} {...attrs} data-part="section" className="py-sf-section">
        <div className="mb-6 flex items-end justify-between">
          <h2 data-part="section-heading" className="text-2xl font-bold tracking-tight">{s.title}</h2>
          <Link href="/collections" className="text-sm font-medium text-sf-accent-text hover:underline">
            View all →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => (
            <CollectionCard key={c.handle} collection={c} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section data-sec={ctx.secKey} data-collections-layout={layout} {...attrs} data-part="section" className="py-sf-section">
      <div className="mb-6 flex items-end justify-between gap-4">
        <h2 data-part="section-heading" className="text-2xl font-bold tracking-tight">
          {s.title}
        </h2>
        <Link href="/collections" className="shrink-0 text-sm font-medium text-sf-accent-text hover:underline">
          View all →
        </Link>
      </div>

      {layout === "bento" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {list.map((c, idx) => (
            <div key={c.handle} className={idx === 0 ? "sm:col-span-2 lg:row-span-2 [&_[data-part='collection-card']]:h-full [&_[data-part='collection-card']]:aspect-auto [&_[data-part='collection-card']]:min-h-[260px]" : ""}>
              <CollectionCard collection={c} />
            </div>
          ))}
        </div>
      ) : layout === "split" ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 [&_[data-part='collection-card']]:h-full [&_[data-part='collection-card']]:aspect-auto [&_[data-part='collection-card']]:min-h-[280px]">
            <CollectionCard collection={list[0]} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {list.slice(1).map((c) => (
              <CollectionCard key={c.handle} collection={c} />
            ))}
          </div>
        </div>
      ) : layout === "avatars" ? (
        <div className="flex flex-wrap justify-center gap-6 py-2">
          {list.map((c) => (
            <Link key={c.handle} href={`/collections/${c.handle}`} data-part="collection-card" className="group flex w-28 flex-col items-center gap-2 text-center sm:w-32">
              <div className="relative h-24 w-24 overflow-hidden rounded-full border-2 border-sf-border bg-sf-media transition group-hover:scale-105 group-hover:border-sf-accent-text sm:h-28 sm:w-28">
                <CollectionThumb c={c} />
              </div>
              <span className="line-clamp-2 text-sm font-semibold text-sf-text group-hover:text-sf-accent-text">{c.title}</span>
              {c.product_count != null ? <span className="text-xs text-sf-text-faint">{c.product_count} products</span> : null}
            </Link>
          ))}
        </div>
      ) : layout === "rail" ? (
        <div className="no-scrollbar -mx-2 flex snap-x gap-4 overflow-x-auto px-2 pb-2">
          {list.map((c) => (
            <div key={c.handle} className="w-72 shrink-0 snap-start sm:w-80">
              <CollectionCard collection={c} />
            </div>
          ))}
        </div>
      ) : layout === "editorial_index" ? (
        <div className="divide-y divide-sf-border rounded-sf-card border border-sf-border bg-sf-surface">
          {list.map((c, idx) => (
            <Link
              key={c.handle}
              href={`/collections/${c.handle}`}
              data-part="collection-card"
              className="group flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-sf-surface-muted"
            >
              <div className="flex min-w-0 items-center gap-4">
                <span className="font-mono text-xs font-semibold text-sf-text-faint">{String(idx + 1).padStart(2, "0")}</span>
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-sf-small bg-sf-media">
                  <CollectionThumb c={c} />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-sf-text group-hover:text-sf-accent-text">{c.title}</p>
                  {c.product_count != null ? <p className="text-xs text-sf-text-faint">{c.product_count} items</p> : null}
                </div>
              </div>
              <span aria-hidden="true" className="text-sm font-semibold text-sf-text-muted transition group-hover:translate-x-1 group-hover:text-sf-accent-text">
                →
              </span>
            </Link>
          ))}
        </div>
      ) : layout === "triptych" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {list.slice(0, 3).map((c) => (
            <div key={c.handle} className="[&_[data-part='collection-card']]:aspect-[3/4]">
              <CollectionCard collection={c} />
            </div>
          ))}
        </div>
      ) : (
        <div className="columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3">
          {list.map((c, idx) => (
            <div
              key={c.handle}
              className={`break-inside-avoid ${idx % 2 === 0 ? "[&_[data-part='collection-card']]:aspect-[4/5]" : "[&_[data-part='collection-card']]:aspect-[4/3]"}`}
            >
              <CollectionCard collection={c} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
CollectionsSection.shows = (section, data = {}) => Array.isArray(data.collections) && data.collections.length > 0;

export default CollectionsSection;
