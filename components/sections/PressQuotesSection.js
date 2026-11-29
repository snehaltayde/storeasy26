import { settingsOf, splitPipeRow } from "./parts";
import PressQuotesClient from "./PressQuotesClient";

function PressQuotesSection({ section, ctx = {}, attrs = {} }) {
  if (!PressQuotesSection.shows(section)) return null;
  const s = settingsOf(section);
  const quotes = (Array.isArray(s.quotes) ? s.quotes : [])
    .map((line) => {
      const [publication, quote] = splitPipeRow(line, 2);
      if (!publication) return null;
      return quote ? { publication, quote } : { publication: "Editorial note", quote: publication };
    })
    .filter(Boolean);

  return (
    <section data-sec={ctx.secKey} {...attrs} data-part="section" className="py-sf-section">
      {s.title ? (
        <h2 data-part="section-heading" className="mb-6 text-center font-display text-2xl font-bold tracking-tight">
          {s.title}
        </h2>
      ) : null}
      <PressQuotesClient quotes={quotes} layout={typeof s.layout === "string" ? s.layout : "tabs"} />
    </section>
  );
}

PressQuotesSection.shows = (section) => {
  const s = settingsOf(section);
  return Array.isArray(s.quotes) && s.quotes.some((line) => typeof line === "string" && line.trim().length > 0);
};

export default PressQuotesSection;
