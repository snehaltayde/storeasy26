import Link from "next/link";
import { linkHref } from "@/lib/registry/settings";
import { SectionImage, buttonOf, imageOf, settingsOf } from "./parts";

function EditorialBentoSection({ section, ctx = {}, attrs = {} }) {
  const s = settingsOf(section);
  const leadCta = buttonOf(s.lead_cta);
  const tile1Href = linkHref(s.tile_1_link) || "/collections";
  const tile2Href = linkHref(s.tile_2_link) || "/collections";

  return (
    <section data-sec={ctx.secKey} {...attrs} data-part="section" className="py-sf-section">
      {(s.title || s.subtitle) ? (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
          <div>
            {s.title ? (
              <h2 data-part="section-heading" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                {s.title}
              </h2>
            ) : null}
            {s.subtitle ? <p className="mt-1 text-sm text-sf-text-muted">{s.subtitle}</p> : null}
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="group relative flex min-h-[340px] flex-col justify-end overflow-hidden rounded-sf-card bg-sf-media p-6 text-sf-on-overlay lg:col-span-7 lg:min-h-[420px]">
          <SectionImage image={imageOf(s.lead_image)} sizes="(min-width:1024px) 58vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" />
          <div className="absolute inset-0 bg-gradient-to-t from-sf-overlay/85 via-sf-overlay/30 to-transparent" />
          <div className="relative z-10 max-w-md">
            {s.lead_title ? <h3 className="font-display text-2xl font-bold sm:text-3xl">{s.lead_title}</h3> : null}
            {s.lead_caption ? <p className="mt-2 text-sm text-sf-on-overlay/85">{s.lead_caption}</p> : null}
            {leadCta.href && leadCta.label ? (
              <Link
                href={leadCta.href}
                className="mt-4 inline-block rounded-sf-button bg-sf-accent px-5 py-2.5 text-sm font-bold text-sf-on-accent transition hover:bg-sf-accent-hover"
              >
                {leadCta.label}
              </Link>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
          {[
            { title: s.tile_1_title, image: imageOf(s.tile_1_image), href: tile1Href },
            { title: s.tile_2_title, image: imageOf(s.tile_2_image), href: tile2Href },
          ].map((tile, i) => (
            <Link
              key={i}
              href={tile.href}
              data-part="collection-card"
              className="group relative flex min-h-[190px] items-end overflow-hidden rounded-sf-card bg-sf-media p-5 text-sf-on-overlay"
            >
              <SectionImage image={tile.image} sizes="(min-width:1024px) 40vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-sf-overlay/80 via-sf-overlay/20 to-transparent" />
              <div className="relative z-10 flex w-full items-center justify-between gap-2">
                <span className="text-lg font-bold">{tile.title || "Explore"}</span>
                <span aria-hidden="true" className="text-sm font-semibold transition group-hover:translate-x-1">
                  →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export default EditorialBentoSection;
