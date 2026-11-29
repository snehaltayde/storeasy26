import { settingsOf, splitPipeRow } from "./parts";

function ComparisonTableSection({ section, ctx = {}, attrs = {} }) {
  if (!ComparisonTableSection.shows(section)) return null;
  const s = settingsOf(section);
  const oursLabel = s.ours_label || "Our standard";
  const otherLabel = s.other_label || "Typical alternative";
  const rows = (Array.isArray(s.rows) ? s.rows : [])
    .map((line) => {
      const [feature, ours, other] = splitPipeRow(line, 3);
      return feature ? { feature, ours: ours || "Included", other: other || "Varies" } : null;
    })
    .filter(Boolean);

  return (
    <section data-sec={ctx.secKey} {...attrs} data-part="section" className="py-sf-section">
      {(s.title || s.subtitle) ? (
        <div className="mb-6 max-w-2xl">
          {s.title ? (
            <h2 data-part="section-heading" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {s.title}
            </h2>
          ) : null}
          {s.subtitle ? <p className="mt-2 text-sm text-sf-text-muted">{s.subtitle}</p> : null}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-sf-card border border-sf-border bg-sf-surface">
        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-sf-border bg-sf-surface-muted">
              <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide text-sf-text-muted">
                Feature
              </th>
              <th scope="col" className="bg-sf-accent-soft px-5 py-3.5 text-xs font-bold uppercase tracking-wide text-sf-on-accent-soft">
                {oursLabel}
              </th>
              <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide text-sf-text-muted">
                {otherLabel}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sf-border-soft">
            {rows.map((r, i) => (
              <tr key={i}>
                <th scope="row" className="px-5 py-3.5 font-semibold text-sf-text">
                  {r.feature}
                </th>
                <td className="bg-sf-accent-subtle px-5 py-3.5 font-semibold text-sf-accent-text">✓ {r.ours}</td>
                <td className="px-5 py-3.5 text-sf-text-muted">{r.other}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

ComparisonTableSection.shows = (section) => {
  const s = settingsOf(section);
  return Array.isArray(s.rows) && s.rows.some((line) => typeof line === "string" && line.trim().length > 0);
};

export default ComparisonTableSection;
