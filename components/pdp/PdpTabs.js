"use client";

import { useState } from "react";

export default function PdpTabs({ descriptionHtml = null, descriptionText = null, accordionItems = [] }) {
  const tabs = [];
  if (descriptionHtml || descriptionText) {
    tabs.push({ id: "details", label: "Details" });
  }
  if (accordionItems.length > 0) {
    tabs.push({ id: "info", label: "Additional info" });
  }
  tabs.push({ id: "shipping", label: "Shipping & exchanges" });

  const [active, setActive] = useState(tabs[0]?.id || "shipping");
  const currentId = tabs.some((t) => t.id === active) ? active : tabs[0]?.id || "shipping";

  return (
    <div className="mt-8 border-t border-sf-border-soft pt-6" data-pdp-tabs="">
      <div role="tablist" aria-label="Product information" className="no-scrollbar flex gap-2 overflow-x-auto border-b border-sf-border-soft pb-3">
        {tabs.map((tab) => {
          const selected = tab.id === currentId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActive(tab.id)}
              className={`sf-focus shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                selected
                  ? "border-sf-inverse bg-sf-inverse text-sf-on-inverse"
                  : "border-sf-border bg-sf-surface text-sf-text-body hover:border-sf-border-hover"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="pt-5">
        {(descriptionHtml || descriptionText) ? (
          <div role="tabpanel" aria-label="Details" hidden={currentId !== "details"}>
            {descriptionHtml ? (
              <div className="rte" dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
            ) : (
              <p className="whitespace-pre-line text-sf-text-body">{descriptionText}</p>
            )}
          </div>
        ) : null}

        {accordionItems.length > 0 ? (
          <div role="tabpanel" aria-label="Additional info" data-sec="pdp-modules" hidden={currentId !== "info"} className="divide-y divide-sf-border-soft">
            {accordionItems.map((x) => (
              <details key={x.title} className="group py-3" open={accordionItems.length === 1}>
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-sf-text-soft [&::-webkit-details-marker]:hidden">
                  {x.title}
                  <span className="text-sf-text-faint transition group-open:rotate-45">+</span>
                </summary>
                <div className="rte mt-2 text-sm text-sf-text-muted" dangerouslySetInnerHTML={{ __html: x.html }} />
              </details>
            ))}
          </div>
        ) : null}

        <div role="tabpanel" aria-label="Shipping & exchanges" hidden={currentId !== "shipping"} className="space-y-2 text-sm text-sf-text-body">
          <p className="font-semibold text-sf-text">Dispatched directly with end-to-end tracking</p>
          <p className="text-sf-text-muted">
            Enter your PIN code above to check courier speed, payment options on delivery, and order minimums. Requests for eligible exchanges or returns can be submitted anytime from your account order history.
          </p>
        </div>
      </div>
    </div>
  );
}
