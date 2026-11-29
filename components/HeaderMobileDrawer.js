"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export default function HeaderMobileDrawer({ items = [] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        className="sf-focus inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-header-fg/15 text-header-fg transition hover:bg-header-fg/10 md:hidden"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 flex bg-black/50"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-xs flex-col bg-sf-surface p-5 text-sf-text shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-sf-border-soft pb-3">
              <span className="text-sm font-bold uppercase tracking-wider text-sf-text-faint">Menu</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="sf-focus rounded-full p-1.5 text-sf-text-muted hover:bg-sf-surface-muted hover:text-sf-text"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav aria-label="Mobile menu" className="flex-1 overflow-y-auto">
              <ul className="space-y-1">
                <li>
                  <Link
                    href="/collections"
                    onClick={() => setOpen(false)}
                    className="block rounded-sf-small px-3 py-2.5 text-sm font-semibold text-sf-text hover:bg-sf-surface-muted"
                  >
                    Shop all collections
                  </Link>
                </li>
                {items.map((item) => (
                  <li key={item.key || item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="block rounded-sf-small px-3 py-2.5 text-sm font-medium text-sf-text-body hover:bg-sf-surface-muted hover:text-sf-text"
                    >
                      {item.label}
                    </Link>
                    {Array.isArray(item.children) && item.children.length > 0 ? (
                      <ul className="ml-4 space-y-0.5 border-l border-sf-border-soft pl-3">
                        {item.children.map((child) => (
                          <li key={child.href + child.label}>
                            <Link
                              href={child.href}
                              onClick={() => setOpen(false)}
                              className="block rounded-sf-small px-2 py-1.5 text-xs text-sf-text-muted hover:text-sf-text"
                            >
                              {child.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            </nav>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-sf-border-soft pt-4 text-center text-xs font-semibold">
              <Link href="/search" onClick={() => setOpen(false)} className="rounded-sf-small border border-sf-border px-2 py-2 hover:bg-sf-surface-muted">
                Search
              </Link>
              <Link href="/wishlist" onClick={() => setOpen(false)} className="rounded-sf-small border border-sf-border px-2 py-2 hover:bg-sf-surface-muted">
                Wishlist
              </Link>
              <Link href="/account" onClick={() => setOpen(false)} className="rounded-sf-small border border-sf-border px-2 py-2 hover:bg-sf-surface-muted">
                Account
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
