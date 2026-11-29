import { settingsOf, splitPipeRow } from "./parts";

const BADGE_ICONS = ["✦", "◈", "✓", "★", "❖", "•"];

function TrustStripSection({ section, ctx = {}, attrs = {} }) {
  if (!TrustStripSection.shows(section)) return null;
  const s = settingsOf(section);
  const style = typeof s.style === "string" ? s.style : "cards";
  const items = (Array.isArray(s.items) ? s.items : [])
    .map((line) => {
      const [label, detail] = splitPipeRow(line, 2);
      return label ? { label, detail } : null;
    })
    .filter(Boolean);

  return (
    <section data-sec={ctx.secKey} data-trust-style={style} {...attrs} data-part="section" className="py-sf-section">
      {s.title ? (
        <h2 data-part="section-heading" className="mb-5 text-center text-xl font-bold tracking-tight">
          {s.title}
        </h2>
      ) : null}

      {style === "ticker" ? (
        <div className="overflow-hidden rounded-sf-control border border-sf-border bg-sf-surface-muted py-3">
          <div className="sf-marquee gap-8 px-4 text-sm font-semibold text-sf-text-soft">
            {[...items, ...items].map((it, i) => (
              <span key={i} className="inline-flex items-center gap-2 whitespace-nowrap">
                <span aria-hidden="true" className="text-sf-accent-text">
                  {BADGE_ICONS[i % BADGE_ICONS.length]}
                </span>
                <span>{it.label}</span>
                {it.detail ? <span className="font-normal text-sf-text-muted">— {it.detail}</span> : null}
              </span>
            ))}
          </div>
        </div>
      ) : style === "minimal" ? (
        <div className="grid grid-cols-2 gap-4 border-y border-sf-border-soft py-5 sm:grid-cols-4">
          {items.map((it, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <span aria-hidden="true" className="mt-0.5 text-sm font-bold text-sf-accent-text">
                {BADGE_ICONS[i % BADGE_ICONS.length]}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-sf-text">{it.label}</p>
                {it.detail ? <p className="text-xs text-sf-text-muted">{it.detail}</p> : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((it, i) => (
            <div key={i} className="flex items-start gap-3 rounded-sf-card border border-sf-border bg-sf-surface p-4">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sf-small bg-sf-accent-soft text-sm font-bold text-sf-on-accent-soft"
              >
                {BADGE_ICONS[i % BADGE_ICONS.length]}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-sf-text">{it.label}</p>
                {it.detail ? <p className="mt-0.5 text-xs text-sf-text-muted">{it.detail}</p> : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

TrustStripSection.shows = (section) => {
  const s = settingsOf(section);
  return Array.isArray(s.items) && s.items.some((line) => typeof line === "string" && line.trim().length > 0);
};

export default TrustStripSection;
