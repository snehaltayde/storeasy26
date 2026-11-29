import Link from "next/link";
import { buttonOf, settingsOf, splitPipeRow } from "./parts";

function RoutineStepsSection({ section, ctx = {}, attrs = {} }) {
  if (!RoutineStepsSection.shows(section)) return null;
  const s = settingsOf(section);
  const steps = (Array.isArray(s.steps) ? s.steps : [])
    .map((line) => {
      const [title, desc] = splitPipeRow(line, 2);
      return title ? { title, desc } : null;
    })
    .filter(Boolean);
  const cta = buttonOf(s.cta);

  return (
    <section data-sec={ctx.secKey} {...attrs} data-part="section" className="py-sf-section">
      <div className="mx-auto mb-8 max-w-2xl text-center">
        {s.title ? (
          <h2 data-part="section-heading" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {s.title}
          </h2>
        ) : null}
        {s.subtitle ? <p className="mt-2 text-sm text-sf-text-muted sm:text-base">{s.subtitle}</p> : null}
      </div>

      <ol className={`grid gap-4 sm:grid-cols-2 ${steps.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {steps.map((st, idx) => (
          <li key={idx} className="relative flex flex-col justify-between rounded-sf-card border border-sf-border bg-sf-surface p-6">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-sf-accent text-xs font-bold text-sf-on-accent tabular-nums">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                {idx < steps.length - 1 ? <span aria-hidden="true" className="hidden h-px flex-1 bg-sf-border-soft lg:ml-3 lg:block" /> : null}
              </div>
              <h3 className="text-base font-bold text-sf-text">{st.title}</h3>
              {st.desc ? <p className="mt-2 text-sm leading-relaxed text-sf-text-muted">{st.desc}</p> : null}
            </div>
          </li>
        ))}
      </ol>

      {cta.href && cta.label ? (
        <div className="mt-8 text-center">
          <Link
            href={cta.href}
            className="inline-block rounded-sf-button bg-sf-accent px-6 py-3 text-sm font-bold text-sf-on-accent transition hover:bg-sf-accent-hover"
          >
            {cta.label}
          </Link>
        </div>
      ) : null}
    </section>
  );
}

RoutineStepsSection.shows = (section) => {
  const s = settingsOf(section);
  return Array.isArray(s.steps) && s.steps.some((line) => typeof line === "string" && line.trim().length > 0);
};

export default RoutineStepsSection;
