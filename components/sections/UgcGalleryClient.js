"use client";

import { useEffect, useState } from "react";
import StoreImage from "@/components/StoreImage";
import { isOptimizable } from "@/lib/image-src";
import { MediaFallback } from "./parts";

export default function UgcGalleryClient({ cards = [] }) {
  const [openIdx, setOpenIdx] = useState(null);

  useEffect(() => {
    if (openIdx == null) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpenIdx(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIdx]);

  if (!cards.length) return null;
  const active = openIdx != null && cards[openIdx] ? cards[openIdx] : null;

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((card, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setOpenIdx(idx)}
            aria-label={`Open gallery item ${card.handle}`}
            className="sf-focus group relative aspect-[4/5] overflow-hidden rounded-sf-card bg-sf-media text-left"
          >
            {card.image ? (
              <StoreImage
                src={card.image.src}
                alt={card.image.alt || card.caption || card.handle}
                unoptimized={!isOptimizable(card.image.src)}
                fill
                sizes="(min-width:1024px) 25vw, 50vw"
                className="object-cover transition duration-500 group-hover:scale-105"
              />
            ) : (
              <MediaFallback alt={card.caption || card.handle} className="h-full w-full" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-sf-overlay/80 via-sf-overlay/15 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-3.5 text-sf-on-overlay">
              <p className="truncate text-xs font-bold">{card.handle}</p>
              {card.caption ? <p className="mt-0.5 line-clamp-2 text-[11px] text-sf-on-overlay/85">{card.caption}</p> : null}
            </div>
          </button>
        ))}
      </div>

      {active ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Gallery item from ${active.handle}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setOpenIdx(null)}
        >
          <div
            className="relative w-full max-w-lg overflow-hidden rounded-sf-card border border-sf-border bg-sf-surface p-4 text-sf-text shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-bold">{active.handle}</p>
              <button
                type="button"
                onClick={() => setOpenIdx(null)}
                aria-label="Close gallery preview"
                className="sf-focus rounded-full border border-sf-border px-2.5 py-1 text-xs font-semibold hover:bg-sf-surface-muted"
              >
                Close ×
              </button>
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-sf-small bg-sf-media">
              {active.image ? (
                <StoreImage
                  src={active.image.src}
                  alt={active.image.alt || active.caption || active.handle}
                  unoptimized={!isOptimizable(active.image.src)}
                  fill
                  sizes="512px"
                  className="object-cover"
                />
              ) : (
                <MediaFallback alt={active.caption || active.handle} className="h-full w-full" />
              )}
            </div>
            {active.caption ? <p className="mt-3 text-sm text-sf-text-muted">{active.caption}</p> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
