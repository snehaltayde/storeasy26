"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Moon, Sun } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/kit/status-badge";
import { Swatch } from "@/components/admin/themes/Swatch";
import { ApplyThemeDialog } from "@/components/admin/themes/ApplyThemeDialog";
import { FLAGSHIP_WORDS, headingFamily, openDesignPreview } from "@/components/admin/themes/theme-words";

const MODES = [
  { id: "all", label: "All styles" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export function UiKitStyleGallery({ styles = [], role, revision = null }) {
  const [mode, setMode] = useState("all");
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (!styles?.length) return null;

  const filtered = mode === "all" ? styles : styles.filter((s) => s.mode === mode);
  const lightCount = styles.filter((s) => s.mode === "light").length;
  const darkCount = styles.filter((s) => s.mode === "dark").length;

  async function preview() {
    setBusy(true);
    setError(null);
    const r = await openDesignPreview(session);
    setBusy(false);
    setSession(r.session);
    if (!r.ok) setError(r.error);
  }

  return (
    <section className="space-y-4" aria-labelledby="uikit-style-gallery" data-themes="uikit-styles">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 id="uikit-style-gallery" className="text-lg font-semibold">
            Curated style systems ({styles.length})
          </h2>
          <p className="text-sm text-muted-foreground">
            Twenty signature design systems with curated palettes, typography pairings, corner geometry, and contrasting surfaces. Selecting one loads a draft you can customise further.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border bg-muted/30 p-1" role="tablist" aria-label="Filter style systems by mode" data-read-control>
          {MODES.map((m) => {
            const count = m.id === "all" ? styles.length : m.id === "light" ? lightCount : darkCount;
            const active = mode === m.id;
            return (
              <Button
                key={m.id}
                type="button"
                size="sm"
                variant={active ? "secondary" : "ghost"}
                onClick={() => setMode(m.id)}
                role="tab"
                aria-selected={active}
                data-uikit-filter={m.id}
              >
                {m.id === "light" ? <Sun className="size-3.5" aria-hidden /> : null}
                {m.id === "dark" ? <Moon className="size-3.5" aria-hidden /> : null}
                {m.label} ({count})
              </Button>
            );
          })}
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((s) => {
          const inDraft = s.inUse === "draft";
          const slug = s.slug || s.id;
          const look = { kind: "flagship", id: slug, label: `${s.name} ${s.version}`, sections: s.summary?.sections ?? 3 };
          const bg = s.tokens?.background || s.swatch?.[1] || "#ffffff";
          const fg = s.tokens?.foreground || s.swatch?.[2] || "#111111";
          const accent = s.tokens?.accent || s.swatch?.[0] || "#111111";

          return (
            <Card key={slug} data-theme-uikit={slug} className="gap-3 overflow-hidden">
              <CardContent className="pt-4">
                <div
                  className="rounded-lg p-3 transition-colors"
                  style={{
                    backgroundColor: bg,
                    color: fg,
                    border: s.brutalist ? `2px solid ${fg}` : "1px solid rgba(128,128,128,0.22)",
                  }}
                >
                  <div className="mb-2 flex items-center justify-between gap-2 text-[10px] font-medium opacity-75">
                    <span className="truncate">{s.vertical}</span>
                    <span className="shrink-0 uppercase">{s.mode}</span>
                  </div>
                  <p
                    className={`truncate text-lg leading-snug ${s.uppercase ? "uppercase tracking-wide" : ""}`}
                    style={{ fontFamily: headingFamily(s.headingFont) }}
                  >
                    {s.name}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <Swatch colors={s.swatch} label={`${s.name} palette`} />
                    <span
                      className="px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: accent,
                        color: s.mode === "dark" && s.tokens?.accent === "#36f4a4" ? "#0a0a0b" : "#ffffff",
                        borderRadius: s.buttonShape === "pill" ? "9999px" : s.buttonShape === "square" ? "2px" : "6px",
                      }}
                    >
                      CTA
                    </span>
                  </div>
                </div>
              </CardContent>
              <CardHeader className="pt-0">
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  {s.name}
                  {s.inUse ? <StatusBadge kind="theme" status={s.inUse} data-theme-use={s.inUse} /> : null}
                </CardTitle>
                <p className="text-[11px] font-medium text-muted-foreground">
                  {s.headingFont === "serif" ? "Serif headlines" : "Sans headlines"} · {s.radius?.toUpperCase()} corners · {s.buttonShape} CTA
                </p>
                <CardDescription className="line-clamp-2 text-xs">{s.description}</CardDescription>
                <div className="flex flex-wrap gap-2 pt-2">
                  {!inDraft ? <ApplyThemeDialog look={look} role={role} revision={revision} /> : null}
                  {inDraft ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      aria-busy={busy}
                      onClick={preview}
                      data-themes-action="uikit-preview"
                      data-read-control
                    >
                      <ExternalLink aria-hidden /> {FLAGSHIP_WORDS.preview}
                    </Button>
                  ) : null}
                  <Button asChild size="sm" variant="ghost" data-read-control>
                    <Link href={`/admin/themes/${encodeURIComponent(slug)}`} data-themes-action="details">
                      {FLAGSHIP_WORDS.details}
                    </Link>
                  </Button>
                </div>
              </CardHeader>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
