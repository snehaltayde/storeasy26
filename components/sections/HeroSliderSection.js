import { linkHref } from "@/lib/registry/settings";
import { imageOf, settingsOf, splitPipeRow } from "./parts";
import HeroSliderClient from "./HeroSliderClient";

function HeroSliderSection({ section, ctx = {}, attrs = {} }) {
  if (!HeroSliderSection.shows(section)) return null;
  const s = settingsOf(section);
  const rawSlides = Array.isArray(s.slides) ? s.slides : [];
  const slides = rawSlides
    .map((line) => {
      const [headline, subtitle, cta] = splitPipeRow(line, 3);
      return headline ? { headline, subtitle, cta: cta || "Explore collection" } : null;
    })
    .filter(Boolean);
  const images = [imageOf(s.image_1), imageOf(s.image_2), imageOf(s.image_3)];
  const primaryHref = linkHref(s.primary_link) || "/collections";

  return (
    <section data-sec={ctx.secKey} {...attrs} className="py-4">
      <HeroSliderClient
        title={typeof s.title === "string" && s.title.trim() ? s.title : "Seasonal highlights"}
        slides={slides}
        images={images}
        primaryHref={primaryHref}
        autoplay={s.autoplay !== false}
        intervalSeconds={Number(s.interval_seconds) || 5}
      />
    </section>
  );
}

HeroSliderSection.shows = (section) => {
  const s = settingsOf(section);
  return Array.isArray(s.slides) && s.slides.some((line) => typeof line === "string" && line.trim().length > 0);
};

export default HeroSliderSection;
