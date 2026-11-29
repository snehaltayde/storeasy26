import { altOf, imageOf, settingsOf } from "./parts";
import HotspotShowcaseClient from "./HotspotShowcaseClient";

function HotspotShowcaseSection({ section, data = {}, ctx = {}, attrs = {} }) {
  if (!HotspotShowcaseSection.shows(section, data)) return null;
  const s = settingsOf(section);
  const products = Array.isArray(data.products) ? data.products : [];
  const pins = Array.isArray(s.pins) ? s.pins : [];

  return (
    <section data-sec={ctx.secKey} {...attrs} data-part="section" className="py-sf-section">
      {(s.title || s.subtitle) ? (
        <div className="mb-6 max-w-2xl">
          {s.title ? (
            <h2 data-part="section-heading" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {s.title}
            </h2>
          ) : null}
          {s.subtitle ? <p className="mt-1.5 text-sm text-sf-text-muted">{s.subtitle}</p> : null}
        </div>
      ) : null}
      <HotspotShowcaseClient image={imageOf(s.image)} fallbackAlt={altOf(s.image)} products={products} pins={pins} />
    </section>
  );
}

HotspotShowcaseSection.shows = (_section, data = {}) => Array.isArray(data.products) && data.products.length > 0;

HotspotShowcaseSection.hiddenReason = (section, data = {}) => {
  const s = settingsOf(section);
  const picked = Array.isArray(s.products) ? s.products.length : 0;
  if (!picked) return "Select up to 4 products and a photo to render interactive hotspot pins.";
  if (!HotspotShowcaseSection.shows(section, data)) return "None of the pinned products are currently visible on your store.";
  return null;
};

export default HotspotShowcaseSection;
