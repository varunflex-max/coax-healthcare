"use client";

import * as React from "react";

type FoldHinge = "top" | "center" | "bottom";

/**
 * ScrollFoldPanel — Reversible, GPU-composited 3D scroll-folding container.
 *
 * Uses a single passive scroll listener + requestAnimationFrame writing
 * transform and CSS shading variables directly to the DOM node (zero React
 * state updates during scroll, zero flickering, zero layout shifts).
 *
 * Behavior:
 * - Scrolling DOWN into view: unfolds smoothly from a gentle 3D crease to flat.
 * - Centered in viewport: sits completely flat, crisp, and 100% interactive.
 * - Scrolling DOWN past top: progressively folds away along its 3D hinge.
 * - Scrolling UP: reverses smoothly back through the exact same curve.
 *
 * Automatically disables 3D folding under `prefers-reduced-motion: reduce`
 * and on narrow mobile screens (< 768px) to preserve fast, crisp scrolling.
 */
export function ScrollFoldPanel({
  children,
  className = "",
  maxDeg = 11,
  hinge = "center",
  depthPx = 28,
}: {
  children: React.ReactNode;
  className?: string;
  maxDeg?: number;
  hinge?: FoldHinge;
  depthPx?: number;
}) {
  const outerRef = React.useRef<HTMLDivElement>(null);
  const innerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner || typeof window === "undefined") return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktopQuery = window.matchMedia("(min-width: 768px)");

    let rafId = 0;
    let lastScrollY = window.scrollY || window.pageYOffset || 0;
    let currentP = 0;
    let targetP = 0;
    let currentDir: "down" | "up" = "down";
    let active = false;

    function applyFlat() {
      if (!inner || !outer) return;
      inner.style.transform = "";
      inner.style.transformOrigin = "";
      inner.style.willChange = "auto";
      inner.style.setProperty("--fold-shade", "0");
      outer.removeAttribute("data-fold-state");
    }

    function computeTarget(): number {
      if (!outer) return 0;
      const rect = outer.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const center = rect.top + rect.height * 0.5;
      const viewCenter = vh * 0.5;

      // Signed normalized distance from viewport center:
      // -1 = entering from below, 0 = centered flat, +1 = exiting above
      const halfSpan = Math.max(vh * 0.72, rect.height * 0.75);
      const raw = (viewCenter - center) / halfSpan;
      const clamped = Math.max(-1, Math.min(1, raw));

      // Quiet flat deadzone near the middle so panels sit crisp when being read
      const deadzone = 0.16;
      if (Math.abs(clamped) <= deadzone) return 0;
      const sign = clamped < 0 ? -1 : 1;
      const remapped = (Math.abs(clamped) - deadzone) / (1 - deadzone);
      // Smooth ease curve (no harsh corners or abrupt resets)
      const eased = remapped * remapped * (3 - 2 * remapped);
      return sign * eased;
    }

    function render() {
      rafId = 0;
      if (!outer || !inner) return;

      if (reducedQuery.matches || !desktopQuery.matches) {
        applyFlat();
        active = false;
        return;
      }

      // Smoothly interpolate toward target so rapid wheel ticks never stutter
      const delta = targetP - currentP;
      if (Math.abs(delta) < 0.002) {
        currentP = targetP;
      } else {
        currentP += delta * 0.18;
      }

      const absP = Math.abs(currentP);
      const rotateX = -currentP * maxDeg;
      const translateY = currentP * -12;
      const translateZ = -absP * depthPx;
      const scale = 1 - absP * 0.032;
      const shade = Math.min(0.18, absP * 0.16);

      if (hinge === "top") {
        inner.style.transformOrigin = "50% 0%";
      } else if (hinge === "bottom") {
        inner.style.transformOrigin = "50% 100%";
      } else {
        inner.style.transformOrigin = currentP >= 0 ? "50% 0%" : "50% 100%";
      }

      if (absP < 0.001) {
        // Clear GPU layer when flat so text/icons stay razor-sharp native vectors
        inner.style.transform = "";
        inner.style.transformOrigin = "";
        inner.style.willChange = "auto";
      } else {
        inner.style.willChange = "transform";
        inner.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, ${translateZ.toFixed(1)}px) rotateX(${rotateX.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      }

      inner.style.setProperty("--fold-shade", shade.toFixed(4));
      outer.setAttribute("data-scroll-dir", currentDir);
      outer.setAttribute(
        "data-fold-state",
        absP < 0.02 ? "flat" : currentP < 0 ? "unfolding" : "folding",
      );

      if (Math.abs(targetP - currentP) >= 0.002) {
        rafId = window.requestAnimationFrame(render);
      } else {
        active = false;
      }
    }

    function schedule() {
      const y = window.scrollY || window.pageYOffset || 0;
      if (Math.abs(y - lastScrollY) > 0.5) {
        currentDir = y >= lastScrollY ? "down" : "up";
        lastScrollY = y;
      }
      targetP = computeTarget();
      if (!active) {
        active = true;
        if (!rafId) rafId = window.requestAnimationFrame(render);
      }
    }

    // Snap initial state immediately without entrance jitter
    targetP = computeTarget();
    currentP = targetP;
    if (reducedQuery.matches || !desktopQuery.matches) {
      applyFlat();
    } else {
      render();
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    reducedQuery.addEventListener?.("change", schedule);
    desktopQuery.addEventListener?.("change", schedule);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reducedQuery.removeEventListener?.("change", schedule);
      desktopQuery.removeEventListener?.("change", schedule);
    };
  }, [maxDeg, hinge, depthPx]);

  return (
    <div ref={outerRef} className={`coax-fold-stage ${className}`}>
      <div ref={innerRef} className="coax-fold-inner">
        {children}
      </div>
    </div>
  );
}
