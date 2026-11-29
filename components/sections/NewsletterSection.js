import { settingsOf } from "./parts";
import NewsletterClient from "./NewsletterClient";

function NewsletterSection({ section, ctx = {}, attrs = {} }) {
  if (!NewsletterSection.shows(section)) return null;
  const s = settingsOf(section);
  const layout = typeof s.layout === "string" ? s.layout : "card";

  if (layout === "inline") {
    return (
      <section data-sec={ctx.secKey} data-newsletter-layout="inline" {...attrs} data-part="section" className="py-sf-section">
        <div className="flex flex-col justify-between gap-6 border-y border-sf-border py-8 md:flex-row md:items-center">
          <div className="max-w-lg">
            <h2 data-part="section-heading" className="font-display text-2xl font-bold tracking-tight">
              {s.title}
            </h2>
            {s.subtitle ? <p className="mt-1.5 text-sm text-sf-text-muted">{s.subtitle}</p> : null}
          </div>
          <NewsletterClient placeholder={s.placeholder || "Enter your email"} buttonLabel={s.button_label || "Subscribe"} layout="inline" />
        </div>
      </section>
    );
  }

  if (layout === "banner") {
    return (
      <section data-sec={ctx.secKey} data-newsletter-layout="banner" {...attrs} data-part="section" className="py-sf-section">
        <div className="rounded-sf-card bg-sf-inverse px-6 py-12 text-center text-sf-on-inverse sm:px-10">
          <h2 data-part="section-heading" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {s.title}
          </h2>
          {s.subtitle ? <p className="mx-auto mt-2 max-w-lg text-sm text-sf-on-inverse/80">{s.subtitle}</p> : null}
          <div className="mt-6">
            <NewsletterClient placeholder={s.placeholder || "Enter your email"} buttonLabel={s.button_label || "Subscribe"} layout="banner" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section data-sec={ctx.secKey} data-newsletter-layout="card" {...attrs} data-part="section" className="py-sf-section">
      <div className="rounded-sf-card border border-sf-border bg-sf-surface-muted px-6 py-10 text-center sm:px-10">
        <h2 data-part="section-heading" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          {s.title}
        </h2>
        {s.subtitle ? <p className="mx-auto mt-2 max-w-lg text-sm text-sf-text-muted">{s.subtitle}</p> : null}
        <div className="mt-6">
          <NewsletterClient placeholder={s.placeholder || "Enter your email"} buttonLabel={s.button_label || "Subscribe"} layout="card" />
        </div>
      </div>
    </section>
  );
}

NewsletterSection.shows = (section) => {
  const s = settingsOf(section);
  return typeof s.title === "string" && s.title.trim().length > 0;
};

export default NewsletterSection;
