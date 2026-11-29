"use client";

import { useState } from "react";
import * as CartCtx from "@/components/cart/CartContext";

const useCartSafe = typeof CartCtx?.useOptionalCart === "function" ? CartCtx.useOptionalCart : () => null;

export default function ProductCardQuickAdd({ handle, defaultVariantId = null, available = true }) {
  const cart = useCartSafe();
  const [state, setState] = useState("idle");

  if (!available) return null;

  async function onClick() {
    if (state === "busy") return;
    setState("busy");
    try {
      if (defaultVariantId && typeof cart?.addItem === "function") {
        await cart.addItem(defaultVariantId, 1);
        setState("added");
      } else if (typeof cart?.quickAddHandle === "function") {
        const res = await cart.quickAddHandle(handle, 1);
        if (res?.needsVariantSelection) {
          window.location.assign(`/products/${encodeURIComponent(handle)}`);
          return;
        }
        setState(res ? "added" : "idle");
      } else {
        const res = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "add_handle", handle, quantity: 1 }),
        });
        const data = await res.json().catch(() => null);
        if (data?.needsVariantSelection) {
          window.location.assign(`/products/${encodeURIComponent(handle)}`);
          return;
        }
        setState(res.ok ? "added" : "idle");
      }
      setTimeout(() => setState("idle"), 1600);
    } catch {
      setState("idle");
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state === "busy"}
      data-quick-add={handle}
      className="sf-focus mt-2.5 inline-flex w-full items-center justify-center rounded-sf-button border border-sf-border bg-sf-surface px-3 py-2 text-xs font-semibold text-sf-text transition hover:border-sf-inverse hover:bg-sf-inverse hover:text-sf-on-inverse disabled:opacity-60"
    >
      {state === "busy" ? "Adding…" : state === "added" ? "Added ✓" : "+ Quick add"}
    </button>
  );
}
