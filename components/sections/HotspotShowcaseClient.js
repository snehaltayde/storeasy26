"use client";

import { useState } from "react";
import Link from "next/link";
import StoreImage from "@/components/StoreImage";
import { isOptimizable } from "@/lib/image-src";
import { formatMoney } from "@/lib/format";
import { MediaFallback } from "./parts";

const DEFAULT_PINS = [
  { x: 28, y: 38 },
  { x: 62, y: 52 },
  { x: 44, y: 70 },
  { x: 74, y: 30 },
];

function parsePin(raw, idx) {
  if (typeof raw === "string") {
    const m = /^\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*$/.exec(raw);
    if (m) {
      return {
        x: Math.max(8, Math.min(92, Number(m[1]))),
        y: Math.max(8, Math.min(92, Number(m[2]))),
      };
    }
  }
  return DEFAULT_PINS[idx % DEFAULT_PINS.length];
}

export default function HotspotShowcaseClient({ image = null, fallbackAlt = "", products = [], pins = [] }) {
  const [selected, setSelected] = useState(0);
  if (!products.length) return null;

  const activeIdx = selected < products.length ? selected : 0;
  const active = products[activeIdx];
  const coords = products.map((_, idx) => parsePin(pins[idx], idx));

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      <div className="relative aspect-[4/3] overflow-hidden rounded-sf-card border border-sf-border bg-sf-media lg:col-span-7">
        {image ? (
          <StoreImage
            src={image.src}
            alt={image.alt || fallbackAlt || "Lookbook showcase"}
            unoptimized={!isOptimizable(image.src)}
            fill
            sizes="(min-width:1024px) 58vw, 100vw"
            className="object-cover"
          />
        ) : (
          <MediaFallback alt={fallbackAlt || "Lookbook showcase"} className="h-full w-full" />
        )}

        {products.map((p, idx) => {
          const pt = coords[idx];
          const isCurrent = idx === activeIdx;
          return (
            <button
              key={p.handle}
              type="button"
              onClick={() => setSelected(idx)}
              aria-label={`Inspect ${p.title}`}
              aria-pressed={isCurrent}
              style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
              className={`sf-focus absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 font-mono text-xs font-bold shadow-md transition ${
                isCurrent
                  ? "h-8 w-8 scale-110 border-sf-on-accent bg-sf-accent text-sf-on-accent"
                  : "h-7 w-7 border-white bg-sf-inverse/90 text-sf-on-inverse hover:scale-110"
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 lg:col-span-5">
        {active ? (
          <div className="rounded-sf-card border border-sf-border bg-sf-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-sf-accent-text">Item {activeIdx + 1} in frame</p>
            <div className="mt-3 flex gap-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-sf-small bg-sf-surface-sunken">
                {active.featured_image ? (
                  <StoreImage
                    src={active.featured_image}
                    alt={active.featured_image_alt || active.title}
                    unoptimized={!isOptimizable(active.featured_image)}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                ) : (
                  <MediaFallback alt={active.title} className="h-full w-full" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 text-base font-bold text-sf-text">{active.title}</h3>
                {active.display_type ? <p className="mt-0.5 text-xs text-sf-text-muted">{active.display_type}</p> : null}
                <p className="mt-2 text-sm font-bold text-sf-accent-text">
                  {active.price_min != null ? formatMoney(active.price_min, active.currency || "INR") : ""}
                </p>
              </div>
            </div>
            <Link
              href={`/products/${active.handle}`}
              className="mt-4 inline-flex w-full items-center justify-center rounded-sf-button bg-sf-accent px-4 py-2.5 text-sm font-bold text-sf-on-accent transition hover:bg-sf-accent-hover"
            >
              View product →
            </Link>
          </div>
        ) : null}

        <div className="space-y-2">
          {products.map((p, idx) => (
            <button
              key={p.handle}
              type="button"
              onClick={() => setSelected(idx)}
              className={`sf-focus flex w-full items-center justify-between gap-3 rounded-sf-control border px-3.5 py-2.5 text-left text-sm transition ${
                idx === activeIdx
                  ? "border-sf-accent-text bg-sf-accent-subtle text-sf-text"
                  : "border-sf-border bg-sf-surface text-sf-text-body hover:border-sf-border-hover"
              }`}
            >
              <span className="truncate font-medium">
                <span className="mr-2 font-mono text-xs text-sf-text-faint">{idx + 1}.</span>
                {p.title}
              </span>
              <span className="shrink-0 text-xs font-semibold text-sf-accent-text">
                {p.available === false ? "Sold out" : "Inspect"}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
