"use client";

import { useState } from "react";
import StoreImage from "@/components/StoreImage";
import { isOptimizable } from "@/lib/image-src";
import { formatMoney } from "@/lib/format";
import * as CartCtx from "@/components/cart/CartContext";

const useCartSafe = typeof CartCtx?.useOptionalCart === "function" ? CartCtx.useOptionalCart : () => null;

export default function FrequentlyBoughtTogether({ primaryProduct, pairProducts = [] }) {
  const cart = useCartSafe();
  const pending = Boolean(cart?.pending);
  const primaryVariant = (primaryProduct?.variants || []).find((v) => v.available !== false) || primaryProduct?.variants?.[0] || null;
  const selectablePairs = (Array.isArray(pairProducts) ? pairProducts : [])
    .filter((p) => p && p.available !== false && p.defaultVariantId)
    .slice(0, 2);

  const candidates = [
    ...(primaryVariant && primaryProduct?.available !== false
      ? [
          {
            handle: primaryProduct.handle,
            title: primaryProduct.title,
            variantId: primaryVariant.id,
            price: Number(primaryVariant.price ?? primaryProduct.price_min ?? 0),
            currency: primaryProduct.currency || "INR",
            image: primaryProduct.featured_image || primaryProduct.images?.[0]?.url || null,
            primary: true,
          },
        ]
      : []),
    ...selectablePairs.map((p) => ({
      handle: p.handle,
      title: p.title,
      variantId: p.defaultVariantId,
      price: Number(p.price_min ?? 0),
      currency: p.currency || primaryProduct?.currency || "INR",
      image: p.featured_image || null,
      primary: false,
    })),
  ];

  const [selectedIds, setSelectedIds] = useState(() => candidates.map((c) => c.variantId));
  const [addedCount, setAddedCount] = useState(0);

  if (candidates.length < 2) return null;

  const chosen = candidates.filter((c) => selectedIds.includes(c.variantId));
  const total = chosen.reduce((sum, c) => sum + c.price, 0);
  const currency = candidates[0]?.currency || "INR";

  function toggle(vid) {
    setAddedCount(0);
    setSelectedIds((prev) => (prev.includes(vid) ? prev.filter((id) => id !== vid) : [...prev, vid]));
  }

  async function addSelected() {
    if (!chosen.length || pending) return;
    if (typeof cart?.addItems === "function") {
      await cart.addItems(
        chosen.map((c) => ({ variantId: c.variantId, quantity: 1 })),
        { requireAvailable: true },
      );
    } else {
      await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_many", items: chosen.map((c) => ({ variantId: c.variantId, quantity: 1 })), requireAvailable: true }),
      });
    }
    setAddedCount(chosen.length);
  }

  return (
    <section data-sec="pdp-fbt" className="mt-10 rounded-sf-card border border-sf-border bg-sf-surface-muted p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight text-sf-text">Frequently paired together</h2>
        <span className="text-sm font-semibold text-sf-accent-text">Combined: {formatMoney(total, currency)}</span>
      </div>

      <ul className="mt-4 divide-y divide-sf-border-soft">
        {candidates.map((item) => {
          const checked = selectedIds.includes(item.variantId);
          return (
            <li key={item.variantId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(item.variantId)}
                aria-label={`Include ${item.title}`}
                className="h-4 w-4 rounded border-sf-border-strong accent-sf-accent"
              />
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-sf-small bg-sf-surface">
                {item.image ? (
                  <StoreImage src={item.image} alt={item.title} unoptimized={!isOptimizable(item.image)} fill sizes="48px" className="object-cover" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-1 text-sm font-semibold text-sf-text">
                  {item.primary ? `This item: ${item.title}` : item.title}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-sf-text tabular-nums">{formatMoney(item.price, item.currency)}</span>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-sf-border-soft pt-4">
        <p className="text-xs text-sf-text-muted">
          {chosen.length} {chosen.length === 1 ? "item" : "items"} selected
        </p>
        <button
          type="button"
          onClick={addSelected}
          disabled={!chosen.length || pending}
          className="sf-focus rounded-sf-button bg-sf-accent px-5 py-2.5 text-xs font-bold text-sf-on-accent transition hover:bg-sf-accent-hover disabled:opacity-50"
        >
          {addedCount > 0 ? `Added ${addedCount} to cart ✓` : `Add ${chosen.length} selected (${formatMoney(total, currency)})`}
        </button>
      </div>
    </section>
  );
}
