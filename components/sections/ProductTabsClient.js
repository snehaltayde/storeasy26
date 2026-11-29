"use client";

import { useState } from "react";
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import ProductCardQuickAdd from "@/components/ProductCardQuickAdd";

export default function ProductTabsClient({ tabs = [], showQuickAdd = true }) {
  const availableTabs = tabs.filter((t) => Array.isArray(t.products) && t.products.length > 0);
  const [activeIndex, setActiveIndex] = useState(0);

  if (!availableTabs.length) return null;
  const safeIndex = activeIndex < availableTabs.length ? activeIndex : 0;
  const current = availableTabs[safeIndex];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Product categories" className="no-scrollbar flex max-w-full gap-2 overflow-x-auto pb-1">
          {availableTabs.map((tab, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={tab.handle}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveIndex(idx)}
                className={`sf-focus shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  active
                    ? "border-sf-inverse bg-sf-inverse text-sf-on-inverse"
                    : "border-sf-border bg-sf-surface text-sf-text-body hover:border-sf-border-hover"
                }`}
              >
                {tab.title || tab.handle}
              </button>
            );
          })}
        </div>
        <Link href={`/collections/${current.handle}`} className="text-sm font-medium text-sf-accent-text hover:underline">
          View all →
        </Link>
      </div>

      <div role="tabpanel" aria-label={current.title || current.handle} className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
        {current.products.map((p) => (
          <ProductCard
            key={p.handle}
            product={p}
            actionSlot={showQuickAdd ? <ProductCardQuickAdd handle={p.handle} defaultVariantId={p.defaultVariantId || null} available={p.available !== false} /> : null}
          />
        ))}
      </div>
    </div>
  );
}
