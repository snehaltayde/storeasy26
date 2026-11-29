"use client";

import Link from "next/link";

export default function ReviewsHistogram({ handle, distribution = [], count = 0, activeStar = null }) {
  const baseHref = `/products/${handle}/reviews`;

  return (
    <div className="space-y-3" data-reviews-histogram="">
      <ul className="space-y-1.5" aria-label="Rating breakdown">
        {distribution.map((d) => {
          const pct = count ? Math.round((d.count / count) * 100) : 0;
          const active = activeStar === d.stars;
          return (
            <li key={d.stars}>
              <Link
                href={active ? baseHref : `${baseHref}?star=${d.stars}`}
                aria-pressed={active}
                className={`sf-focus flex items-center gap-2 rounded-sf-xs px-1.5 py-1 text-xs transition ${
                  active ? "bg-sf-accent-subtle font-semibold text-sf-text" : "text-sf-text-muted hover:bg-sf-surface-muted hover:text-sf-text"
                }`}
              >
                <span className="w-14 shrink-0">
                  {d.stars} {d.stars === 1 ? "star" : "stars"}
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-sf-surface-muted" aria-hidden="true">
                  <span className="block h-full rounded-full bg-sf-accent" style={{ width: `${pct}%` }} />
                </span>
                <span className="w-10 shrink-0 text-right tabular-nums">
                  {d.count} <span className="text-sf-text-faint">({pct}%)</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {activeStar ? (
        <Link
          href={baseHref}
          className="inline-block rounded-full border border-sf-border px-3 py-1 text-xs font-semibold text-sf-accent-text hover:bg-sf-surface-muted"
        >
          Clear {activeStar}-star filter ×
        </Link>
      ) : null}
    </div>
  );
}
