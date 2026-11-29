"use client";

import { useState } from "react";

export default function NewsletterClient({ placeholder = "Enter your email", buttonLabel = "Subscribe", layout = "card" }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || !cleaned.includes("@")) {
      setStatus({ ok: false, text: "Please enter a valid email address." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Newsletter subscriber", email: cleaned, message: "Storefront newsletter subscription request" }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setStatus({ ok: false, text: d.error || "Could not subscribe right now. Please try again." });
      } else {
        setEmail("");
        setStatus({ ok: true, text: "You are on the list. Watch your inbox for upcoming releases." });
      }
    } catch {
      setStatus({ ok: false, text: "Connection interrupted. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className={layout === "inline" ? "w-full max-w-md" : "mx-auto w-full max-w-lg"}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="sf-newsletter-email">
          Email address
        </label>
        <input
          id="sf-newsletter-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={placeholder}
          disabled={busy}
          className="sf-field flex-1 rounded-sf-control border border-sf-border bg-sf-surface px-4 text-sf-text"
        />
        <button
          type="submit"
          disabled={busy}
          className="sf-focus shrink-0 rounded-sf-button bg-sf-accent px-6 py-2.5 text-sm font-bold text-sf-on-accent transition hover:bg-sf-accent-hover disabled:opacity-60"
        >
          {busy ? "Sending…" : buttonLabel}
        </button>
      </div>
      {status ? (
        <p
          role="status"
          aria-live="polite"
          className={`mt-2.5 text-xs font-medium ${status.ok ? "text-sf-success" : "text-sf-danger"}`}
        >
          {status.text}
        </p>
      ) : null}
    </form>
  );
}
