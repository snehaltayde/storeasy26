import Link from "next/link";
import { buttonOf, imageOf, settingsOf, splitPipeRow } from "./parts";
import UgcGalleryClient from "./UgcGalleryClient";

function UgcGallerySection({ section, ctx = {}, attrs = {} }) {
  if (!UgcGallerySection.shows(section)) return null;
  const s = settingsOf(section);
  const captions = Array.isArray(s.captions) ? s.captions : [];
  const images = [imageOf(s.image_1), imageOf(s.image_2), imageOf(s.image_3), imageOf(s.image_4)];
  const cards = captions
    .slice(0, 4)
    .map((line, i) => {
      const [handle, caption] = splitPipeRow(line, 2);
      return handle ? { handle, caption, image: images[i] || null } : null;
    })
    .filter(Boolean);
  const cta = buttonOf(s.cta);

  return (
    <section data-sec={ctx.secKey} {...attrs} data-part="section" className="py-sf-section">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          {s.title ? (
            <h2 data-part="section-heading" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {s.title}
            </h2>
          ) : null}
          {s.subtitle ? <p className="mt-1 text-sm text-sf-text-muted">{s.subtitle}</p> : null}
        </div>
        {cta.href && cta.label ? (
          <Link href={cta.href} className="text-sm font-semibold text-sf-accent-text hover:underline">
            {cta.label} →
          </Link>
        ) : null}
      </div>

      <UgcGalleryClient cards={cards} />
    </section>
  );
}

UgcGallerySection.shows = (section) => {
  const s = settingsOf(section);
  return Array.isArray(s.captions) && s.captions.some((line) => typeof line === "string" && line.trim().length > 0);
};

export default UgcGallerySection;
