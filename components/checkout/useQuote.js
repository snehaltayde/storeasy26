"use client";

// Phase 8 line 2 (decision 10): the server's quote for this cart and PIN code,
// asked for 400 ms after the PIN code or the cart last changed. A quote is used
// only while it still matches the PIN code and cart it was asked for; until
// then CheckoutFlow draws with the same pure function on the store's own
// configs. Placing an order always reprices on the server.
import { useEffect, useRef, useState } from "react";

// Phase 8 line 4: the country is part of the key, and the cart's currency.
export const quoteKey = (cart, pincode, country = "") => `${String(pincode || "").trim()}|${country}|${cart?.currency}|${cart?.subtotal}|${cart?.discountTotal}|${cart?.total}`;

// onMarket(data): the answer moved the market (another country), with that
// market's cart and rates; the caller redraws from them and the key follows.
export default function useQuote({ cart, address, onMarket = null }) {
  const [quote, setQuote] = useState(null); // { key, terms, estimate }
  const seq = useRef(0);
  const key = quoteKey(cart, address?.pincode, address?.country_code);
  useEffect(() => {
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "quote", address }),
        });
        const data = await res.json();
        if (mine !== seq.current || !data?.ok || !data.quote) return;
        const estimate = data.quote?.estimate ?? null;
        if (data.marketChanged && data.cart) {
          setQuote({ key: quoteKey(data.cart, address?.pincode, address?.country_code), terms: data.quote, estimate });
          onMarket?.(data);
        } else setQuote({ key, terms: data.quote, estimate });
      } catch {
        // the preview stays; placing the order reprices anyway
      }
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // a refusal hands back a fresh quote for the cart it priced
  const replace = (terms, forCart, estimate = null) =>
    setQuote(terms ? { key: quoteKey(forCart, address?.pincode, address?.country_code), terms, estimate } : null);
  return { terms: quote?.key === key ? quote.terms : null, estimate: quote?.key === key ? quote.estimate : null, replace };
}
