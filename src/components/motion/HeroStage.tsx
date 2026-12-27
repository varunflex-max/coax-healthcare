"use client";

import * as React from "react";
import { CoaxLogo } from "@/components/shared/CoaxLogo";

// In-memory flag resets on full document load / reload and persists across client-side SPA navigation.
let homeHeroPlayedInDocument = false;

/**
 * HeroStage — CoMinVi center-outward expanding hero + subtle scroll-linked settle
 * (`--hero-p`, desktop only) + IntersectionObserver Ken Burns pause when off-screen.
 *
 * Plays the cinematic COAX logo zoom-in intro + hero expansion on initial full load
 * & manual reload; skips replay when returning to `/` via client-side SPA navigation.
 */
export function HeroStage({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  const [replay] = React.useState<boolean>(() => !homeHeroPlayedInDocument);
  const [showIntro, setShowIntro] = React.useState<boolean>(
    () => !homeHeroPlayedInDocument,
  );

  React.useEffect(() => {
    homeHeroPlayedInDocument = true;
    const el = stageRef.current;
    if (!el || typeof window === "undefined") return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktopQuery = window.matchMedia("(min-width: 768px)");

    if (reducedQuery.matches) {
      setShowIntro(false);
      el.style.setProperty("--hero-p", "0");
      el.setAttribute("data-in-view", "false");
      return;
    }

    const introTimer = showIntro
      ? window.setTimeout(() => setShowIntro(false), 1320)
      : undefined;

    // Pause Ken Burns background zoom when hero leaves the viewport.
    let observer: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            el.setAttribute(
              "data-in-view",
              entry.isIntersecting ? "true" : "false",
            );
          }
        },
        { threshold: 0 },
      );
      observer.observe(el);
    }

    let rafId = 0;

    function update() {
      rafId = 0;
      if (!el) return;
      if (reducedQuery.matches || !desktopQuery.matches) {
        el.style.setProperty("--hero-p", "0");
        return;
      }
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const range = Math.max(360, Math.min(540, window.innerHeight * 0.62));
      const p = Math.max(0, Math.min(1, scrollY / range));
      el.style.setProperty("--hero-p", p.toFixed(4));
    }

    function onScroll() {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    }

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (introTimer !== undefined) window.clearTimeout(introTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [showIntro]);

  return (
    <div
      ref={stageRef}
      data-replay={replay ? "true" : "false"}
      data-in-view="true"
      className={`coax-hero-stage relative ${className}`}
      style={{ ["--hero-p" as string]: "0" }}
    >
      {showIntro && (
        <div
          aria-hidden="true"
          className="coax-logo-intro pointer-events-none fixed inset-0 z-[70] flex items-center justify-center"
        >
          <div className="coax-logo-intro-mark">
            <CoaxLogo variant="dark" size="hero" priority />
          </div>
        </div>
      )}
      {children}
    </div>
  );
}

/**
 * EditorialLine — Masked line-by-line typography reveal.
 * Keeps text crisp and accessible to screen readers.
 */
export function EditorialLine({
  children,
  delayMs = 0,
  className = "",
}: {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}) {
  return (
    <span className={`block overflow-hidden pb-[0.06em] -mb-[0.06em] ${className}`}>
      <span
        className="coax-editorial-line block"
        style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
      >
        {children}
      </span>
    </span>
  );
}
