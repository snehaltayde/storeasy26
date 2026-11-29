"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import StoreImage from "@/components/StoreImage";
import { isOptimizable } from "@/lib/image-src";

export default function HeroSliderClient({ title = "Seasonal highlights", slides = [], images = [], primaryHref = "/collections", autoplay = true, intervalSeconds = 5 }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (!autoplay || paused || count <= 1) return;
    const ms = Math.max(3, Math.min(12, Number(intervalSeconds) || 5)) * 1000;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % count);
    }, ms);
    return () => clearInterval(id);
  }, [autoplay, paused, count, intervalSeconds]);

  if (!count) return null;
  const activeIndex = index % count;
  const active = slides[activeIndex];
  const img = images[activeIndex] || images.find(Boolean) || null;

  function step(delta) {
    setIndex((i) => (i + delta + count) % count);
  }

  return (
    <div
      data-part="hero"
      role="region"
      aria-roledescription="carousel"
      aria-label={title}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") step(-1);
        else if (e.key === "ArrowRight") step(1);
      }}
      className="relative overflow-hidden rounded-sf-card bg-hero text-hero-fg"
    >
      <div className="grid min-h-[340px] items-stretch md:grid-cols-2 lg:min-h-[420px]">
        <div className="flex flex-col justify-center p-8 sm:p-12">
          <span className="mb-3 inline-flex w-fit items-center gap-2 rounded-full border border-hero-fg/20 px-3 py-1 text-xs font-medium text-sf-hero-accent">
            <span className="h-1.5 w-1.5 rounded-full bg-sf-hero-accent" />
            {title} · {activeIndex + 1} / {count}
          </span>
          <h2 data-part="hero-title" className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            {active.headline}
          </h2>
          {active.subtitle ? (
            <p data-part="hero-subtitle" className="mt-4 max-w-lg text-base text-hero-muted">
              {active.subtitle}
            </p>
          ) : null}
          {active.cta ? (
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href={primaryHref || "/collections"}
                className="rounded-sf-button bg-sf-accent px-6 py-3 text-sm font-bold text-sf-on-accent transition hover:bg-sf-accent-hover"
              >
                {active.cta}
              </Link>
            </div>
          ) : null}
        </div>

        <div className="relative min-h-[240px] overflow-hidden bg-gradient-to-br from-sf-media-from to-sf-media-to">
          {img ? (
            <StoreImage src={img.src} alt={img.alt || active.headline} unoptimized={!isOptimizable(img.src)} fill sizes="(min-width:768px) 50vw, 100vw" className="object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm font-medium text-sf-on-overlay/75">
              Slide {activeIndex + 1}
            </div>
          )}
        </div>
      </div>

      {count > 1 ? (
        <div className="flex items-center justify-between border-t border-hero-fg/10 px-6 py-3">
          <div className="flex items-center gap-2" role="tablist" aria-label="Choose slide">
            {slides.map((sl, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === activeIndex}
                aria-label={`Slide ${i + 1}: ${sl.headline}`}
                onClick={() => setIndex(i)}
                className={`h-2 rounded-full transition-all ${i === activeIndex ? "w-7 bg-sf-accent" : "w-2 bg-hero-fg/30 hover:bg-hero-fg/55"}`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Previous slide"
              className="rounded-full border border-hero-fg/20 px-3 py-1 text-xs font-semibold text-hero-fg transition hover:bg-hero-fg/10"
            >
              ← Prev
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Next slide"
              className="rounded-full border border-hero-fg/20 px-3 py-1 text-xs font-semibold text-hero-fg transition hover:bg-hero-fg/10"
            >
              Next →
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
