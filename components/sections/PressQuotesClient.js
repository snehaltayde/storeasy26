"use client";

import { useState } from "react";

export default function PressQuotesClient({ quotes = [], layout = "tabs" }) {
  const [active, setActive] = useState(0);
  if (!quotes.length) return null;

  if (layout === "grid") {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        {quotes.map((q, idx) => (
          <figure key={idx} className="flex flex-col justify-between rounded-sf-card border border-sf-border bg-sf-surface p-6">
            <blockquote className="text-sm leading-relaxed text-sf-text-body">“{q.quote}”</blockquote>
            <figcaption className="mt-4 text-xs font-bold uppercase tracking-wider text-sf-accent-text">
              {q.publication}
            </figcaption>
          </figure>
        ))}
      </div>
    );
  }

  const safeIdx = active < quotes.length ? active : 0;
  const current = quotes[safeIdx];

  return (
    <div className="rounded-sf-card border border-sf-border bg-sf-surface-muted px-6 py-10 text-center sm:px-12">
      <blockquote className="mx-auto max-w-2xl font-display text-xl font-medium leading-relaxed text-sf-text sm:text-2xl">
        “{current.quote}”
      </blockquote>

      <div role="tablist" aria-label="Featured publications" className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {quotes.map((q, idx) => {
          const isCurrent = idx === safeIdx;
          return (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              onClick={() => setActive(idx)}
              className={`sf-focus rounded-full border px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                isCurrent
                  ? "border-sf-inverse bg-sf-inverse text-sf-on-inverse"
                  : "border-sf-border bg-sf-surface text-sf-text-muted hover:text-sf-text"
              }`}
            >
              {q.publication}
            </button>
          );
        })}
      </div>
    </div>
  );
}
