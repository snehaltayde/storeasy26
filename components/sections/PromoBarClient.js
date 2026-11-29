"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { splitPipeRow } from "./parts";

function formatRemaining(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const rem = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${rem}`;
}

export default function PromoBarClient({ messages = [], mode = "marquee", href = null, countdownHours = 6, dismissible = true }) {
  const [dismissed, setDismissed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.max(1, Number(countdownHours) || 6) * 3600);

  useEffect(() => {
    if (mode !== "countdown") return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [mode]);

  if (dismissed || !messages.length) return null;

  const firstParts = splitPipeRow(messages[0], 1);
  const wrapLink = (children) =>
    href ? (
      <Link href={href} className="hover:underline">
        {children}
      </Link>
    ) : (
      children
    );

  return (
    <div
      data-part="announcement"
      className="relative flex items-center justify-center overflow-hidden rounded-sf-control bg-sf-inverse px-8 py-2.5 text-xs font-semibold tracking-wide text-sf-on-inverse"
    >
      {mode === "marquee" ? (
        <div className="w-full overflow-hidden">
          <div className="sf-marquee gap-10 whitespace-nowrap">
            {[...messages, ...messages].map((msg, idx) => (
              <span key={idx} className="inline-flex items-center gap-3">
                {wrapLink(<span>{msg}</span>)}
                <span aria-hidden="true" className="opacity-45">
                  •
                </span>
              </span>
            ))}
          </div>
        </div>
      ) : mode === "countdown" ? (
        <div className="flex flex-wrap items-center justify-center gap-3 text-center">
          {wrapLink(<span>{firstParts[0]}</span>)}
          <span
            aria-label="Offer timer"
            className="rounded-sf-xs bg-sf-accent px-2 py-0.5 font-mono text-[11px] font-bold text-sf-on-accent tabular-nums"
          >
            {formatRemaining(secondsLeft)}
          </span>
        </div>
      ) : (
        <div className="text-center">{wrapLink(<span>{firstParts[0]}</span>)}</div>
      )}

      {dismissible ? (
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss promotion"
          className="sf-focus absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2 py-1 text-xs text-sf-on-inverse/80 transition hover:text-sf-on-inverse"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
