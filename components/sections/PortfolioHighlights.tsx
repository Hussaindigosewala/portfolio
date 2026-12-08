"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import PortfolioCard from "@/components/PortfolioCard";
import PortfolioLightbox from "@/components/PortfolioLightbox";
import { type PortfolioCategory, type PortfolioItem } from "@/lib/portfolio-shared";
import { useIsomorphicLayoutEffect } from "@/lib/useIsomorphicLayoutEffect";

/** "1080 / 1350" — the creative's own proportions, so nothing is cropped. */
function ratioOf(item: PortfolioItem, fallback: string): string {
  return item.width && item.height ? `${item.width} / ${item.height}` : fallback;
}

/** Big, obvious call-to-action used by every Work row. */
function ShowMoreButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="cta-ring group inline-flex shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-full bg-accent px-7 py-4 font-body text-sm font-bold uppercase tracking-[0.1em] text-bg transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    >
      {children}
      <span className="inline-block transition-transform duration-200 group-hover:translate-x-1.5" aria-hidden="true">
        →
      </span>
    </Link>
  );
}

/** Left-hand title block shared by the Social and Website Sale layouts. */
function SideTitle({ category, cta }: { category: PortfolioCategory; cta: string }) {
  return (
    <div
      data-reveal-side
      className="flex flex-col items-center gap-6 text-center lg:sticky lg:top-28 lg:items-start lg:text-left"
    >
      <h3 className="text-balance font-accent text-2xl font-bold uppercase leading-tight tracking-tight text-text sm:text-3xl lg:text-4xl">
        {category.title}
      </h3>
      <p className="max-w-sm font-body text-base text-muted">{category.blurb}</p>
      <ShowMoreButton href={`/portfolio/${category.slug}`}>{cta}</ShowMoreButton>
    </div>
  );
}

/** Horizontal scroller: drag, swipe, wheel-sideways, or use the arrows. */
function HorizontalScroller({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const drag = useRef({ down: false, startX: 0, startLeft: 0, moved: false });

  const updateProgress = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setProgress(max > 0 ? el.scrollLeft / max : 0);
  }, []);

  useEffect(() => {
    updateProgress();
    window.addEventListener("resize", updateProgress);
    return () => window.removeEventListener("resize", updateProgress);
  }, [updateProgress]);

  const nudge = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };

  const arrow =
    "flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-text transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div className="flex flex-col gap-5">
      <div
        ref={ref}
        onScroll={updateProgress}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || !ref.current) return;
          drag.current = { down: true, startX: e.clientX, startLeft: ref.current.scrollLeft, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d.down || !ref.current) return;
          const dx = e.clientX - d.startX;
          if (Math.abs(dx) > 5) d.moved = true;
          ref.current.scrollLeft = d.startLeft - dx;
        }}
        onPointerUp={() => (drag.current.down = false)}
        onPointerLeave={() => (drag.current.down = false)}
        onClickCapture={(e) => {
          // A drag must not open the lightbox.
          if (drag.current.moved) {
            e.stopPropagation();
            e.preventDefault();
            drag.current.moved = false;
          }
        }}
        className="hide-scrollbar flex cursor-grab items-center gap-4 overflow-x-auto pb-2 active:cursor-grabbing sm:gap-5"
      >
        {children}
      </div>

      <div className="flex items-center gap-4">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div
            className="h-full rounded-full bg-accent"
            style={{ width: `${Math.max(8, progress * 100)}%`, transition: "width 120ms linear" }}
          />
        </div>
        <button type="button" onClick={() => nudge(-1)} aria-label="Scroll left" className={arrow}>
          ←
        </button>
        <button type="button" onClick={() => nudge(1)} aria-label="Scroll right" className={arrow}>
          →
        </button>
      </div>
    </div>
  );
}

export default function PortfolioHighlights({ categories }: { categories: PortfolioCategory[] }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<PortfolioItem | null>(null);

  useIsomorphicLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const section = sectionRef.current;
    if (!section) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      const rows = section.querySelectorAll<HTMLElement>("[data-portfolio-row]");
      rows.forEach((row) => {
        const trigger = { trigger: row, start: "top 82%", once: true } as const;

        gsap.from(row, { opacity: 0, y: 24, duration: 0.6, ease: "power2.out", scrollTrigger: trigger });

        // Title block slides in from the left.
        const side = row.querySelector("[data-reveal-side]");
        if (side) {
          gsap.from(side, { opacity: 0, x: -40, duration: 0.8, ease: "power3.out", scrollTrigger: trigger });
        }

        // Creatives pop in one after another. Motion Design slides in from the right.
        const items = row.querySelectorAll("[data-reveal-item]");
        if (items.length) {
          const slide = row.dataset.rowStyle === "slide";
          gsap.from(items, {
            opacity: 0,
            ...(slide ? { x: 90 } : { y: 40, scale: 0.94 }),
            duration: 0.7,
            ease: "power3.out",
            stagger: 0.07,
            delay: 0.1,
            scrollTrigger: trigger,
          });
        }

        // "59+" style counter counts up.
        row.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
          const target = Number(el.dataset.count ?? "0");
          const state = { v: 0 };
          el.textContent = "0";
          gsap.to(state, {
            v: target,
            duration: 1.8,
            ease: "power2.out",
            scrollTrigger: trigger,
            onUpdate: () => {
              el.textContent = String(Math.round(state.v));
            },
            onComplete: () => {
              el.textContent = String(target);
            },
          });
        });
      });
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="portfolio"
      data-section="portfolio"
      aria-labelledby="portfolio-heading"
      className="flex flex-col items-center gap-20 bg-bg px-6 py-28"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="font-body text-xs font-semibold uppercase tracking-[0.35em] text-accent-soft">
          05 / Work
        </span>
        <h2 id="portfolio-heading" className="font-display text-3xl font-bold text-text sm:text-5xl">
          Portfolio Highlights
        </h2>
        <p className="max-w-xl font-body text-base text-muted">
          A cross-section of recent work. Open any category for the full set.
        </p>
      </div>

      <div className="flex w-full max-w-6xl flex-col gap-24">
        {categories.map((category) => {
          if (category.featured.length === 0) return null;

          /* ---------- Social media: title + CTA on the left, 3 x 3 grid on the right ---------- */
          if (category.slug === "social-media") {
            return (
              <div
                key={category.slug}
                data-portfolio-row
                className="grid items-start gap-10 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:gap-14"
              >
                <SideTitle category={category} cta="Show More Posts" />
                <div className="mx-auto grid w-full max-w-2xl grid-cols-3 gap-2.5 sm:gap-4 lg:max-w-none">
                  {category.featured.map((item) => (
                    <PortfolioCard
                      key={item.id}
                      item={item}
                      onSelect={setSelected}
                      aspectRatio={ratioOf(item, "4 / 5")}
                      imageWidth={400}
                      revealItem
                    />
                  ))}
                </div>
              </div>
            );
          }

          /* ---------- Website sale & BAU: title + CTA on the left, uncropped masonry on the right ---------- */
          if (category.slug === "landing-creatives") {
            const perColumn = Math.ceil(category.featured.length / 4);
            const columns = [0, 1, 2, 3].map((c) =>
              category.featured.slice(c * perColumn, c * perColumn + perColumn),
            );
            return (
              <div
                key={category.slug}
                data-portfolio-row
                className="grid items-start gap-10 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:gap-14"
              >
                <SideTitle category={category} cta="Show More Creatives" />
                <div className="mx-auto grid w-full max-w-2xl grid-cols-2 items-start gap-3 sm:gap-4 md:grid-cols-4 lg:max-w-none">
                  {columns.map((col, i) => (
                    <div key={i} className="flex flex-col gap-3 sm:gap-4">
                      {col.map((item) => (
                        <PortfolioCard
                          key={item.id}
                          item={item}
                          onSelect={setSelected}
                          aspectRatio={ratioOf(item, "3 / 4")}
                          imageWidth={640}
                          revealItem
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          /* ---------- Motion design: headline + total + CTA on top, horizontal scroller below ---------- */
          if (category.slug === "motion-design") {
            return (
              <div key={category.slug} data-portfolio-row data-row-style="slide" className="flex flex-col gap-8">
                <div className="flex flex-col items-center gap-6 text-center md:flex-row md:items-end md:justify-between md:text-left">
                  <div className="flex flex-col items-center gap-3 md:items-start">
                    <span className="font-body text-xs font-semibold uppercase tracking-[0.3em] text-accent-soft">
                      <span data-count={category.total} className="tabular-nums">
                        {category.total}
                      </span>
                      + animated creatives
                    </span>
                    <h3 className="text-balance font-accent text-2xl font-bold uppercase leading-tight tracking-tight text-text sm:text-3xl lg:text-4xl">
                      {category.title}
                    </h3>
                    <p className="max-w-md font-body text-base text-muted">{category.blurb}</p>
                  </div>
                  <ShowMoreButton href={`/portfolio/${category.slug}`}>Show More Creatives</ShowMoreButton>
                </div>

                <HorizontalScroller>
                  {category.featured.map((item) => (
                    <PortfolioCard
                      key={item.id}
                      item={item}
                      onSelect={setSelected}
                      aspectRatio={ratioOf(item, "16 / 9")}
                      sizeClass="h-48 shrink-0 sm:h-60 lg:h-64"
                      imageWidth={800}
                      revealItem
                    />
                  ))}
                </HorizontalScroller>
              </div>
            );
          }

          /* ---------- Everything else (NFT artworks): original 3-up row, same prominent CTA ---------- */
          return (
            <div key={category.slug} data-portfolio-row className="flex flex-col gap-8">
              <div className="flex flex-col items-center gap-6 text-center md:flex-row md:items-center md:justify-between md:text-left">
                <h3 className="text-balance font-accent text-2xl font-bold uppercase leading-tight tracking-tight text-text sm:text-3xl lg:text-4xl">
                  {category.title}
                </h3>
                <ShowMoreButton href={`/portfolio/${category.slug}`}>Show More Artworks</ShowMoreButton>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                {category.featured.map((item) => (
                  <PortfolioCard
                    key={item.id}
                    item={item}
                    onSelect={setSelected}
                    aspectClass="aspect-4/5"
                    revealItem
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <PortfolioLightbox item={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
