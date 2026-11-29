import Link from "next/link";

function buildWindow(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = new Set([1, totalPages, page, page - 1, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("ellipsis");
    out.push(sorted[i]);
  }
  return out;
}

export default function Pagination({
  page = 1,
  totalPages = 1,
  hrefFor,
  variant = "numbered",
  totalItems = null,
  shownItems = null,
}) {
  if (!totalPages || totalPages <= 1 || typeof hrefFor !== "function") return null;

  if (variant === "load_more_progress") {
    const shown = shownItems ?? page;
    const total = totalItems ?? totalPages;
    const pct = total > 0 ? Math.min(100, Math.round((shown / total) * 100)) : 0;
    return (
      <nav className="mt-10 flex flex-col items-center gap-3" aria-label="Pagination" data-pagination-variant="load_more_progress">
        <div className="w-full max-w-xs space-y-1.5 text-center">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-sf-surface-muted">
            <div className="h-full rounded-full bg-sf-accent transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-sf-text-muted tabular-nums">
            Page {page} of {totalPages}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link href={hrefFor(page - 1)} className="rounded-sf-button border border-sf-border-strong px-4 py-2 text-sm font-semibold hover:bg-sf-surface-muted">
              ← Previous
            </Link>
          ) : null}
          {page < totalPages ? (
            <Link href={hrefFor(page + 1)} className="rounded-sf-button bg-sf-inverse px-5 py-2 text-sm font-semibold text-sf-on-inverse hover:bg-sf-inverse-hover">
              Load next page →
            </Link>
          ) : null}
        </div>
      </nav>
    );
  }

  if (variant === "editorial_counter") {
    return (
      <nav className="mt-10 flex items-center justify-between border-t border-sf-border-soft pt-6" aria-label="Pagination" data-pagination-variant="editorial_counter">
        <div>
          {page > 1 ? (
            <Link href={hrefFor(page - 1)} className="text-sm font-semibold text-sf-text hover:text-sf-accent-text hover:underline">
              ← Previous
            </Link>
          ) : (
            <span className="text-sm text-sf-text-faint">← Previous</span>
          )}
        </div>
        <span className="font-mono text-sm font-semibold text-sf-text-subtle tabular-nums">
          {String(page).padStart(2, "0")} / {String(totalPages).padStart(2, "0")}
        </span>
        <div>
          {page < totalPages ? (
            <Link href={hrefFor(page + 1)} className="text-sm font-semibold text-sf-text hover:text-sf-accent-text hover:underline">
              Next →
            </Link>
          ) : (
            <span className="text-sm text-sf-text-faint">Next →</span>
          )}
        </div>
      </nav>
    );
  }

  const items = buildWindow(page, totalPages);

  return (
    <nav className="mt-10 flex flex-wrap items-center justify-center gap-1.5" aria-label="Pagination" data-pagination-variant="numbered">
      {page > 1 ? (
        <Link
          href={hrefFor(page - 1)}
          className="sf-focus rounded-sf-control border border-sf-border-strong px-3.5 py-2 text-sm font-semibold text-sf-text hover:bg-sf-surface-muted"
        >
          ← Previous
        </Link>
      ) : null}

      {items.map((item, idx) =>
        item === "ellipsis" ? (
          <span key={`el-${idx}`} aria-hidden="true" className="px-2 text-sm text-sf-text-faint">
            …
          </span>
        ) : (
          <Link
            key={item}
            href={hrefFor(item)}
            aria-current={item === page ? "page" : undefined}
            className={`sf-focus inline-flex min-h-9 min-w-9 items-center justify-center rounded-sf-small px-3 text-sm font-semibold tabular-nums transition ${
              item === page
                ? "bg-sf-inverse text-sf-on-inverse"
                : "border border-sf-border bg-sf-surface text-sf-text-body hover:border-sf-border-hover hover:bg-sf-surface-muted"
            }`}
          >
            {item}
          </Link>
        ),
      )}

      {page < totalPages ? (
        <Link
          href={hrefFor(page + 1)}
          className="sf-focus rounded-sf-control border border-sf-border-strong px-3.5 py-2 text-sm font-semibold text-sf-text hover:bg-sf-surface-muted"
        >
          Next →
        </Link>
      ) : null}
    </nav>
  );
}
