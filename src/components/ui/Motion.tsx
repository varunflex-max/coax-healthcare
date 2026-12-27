"use client";

import * as React from "react";

/**
 * ScrollReveal — GPU-composited (transform + opacity) viewport reveal.
 * Renders content immediately for users with `prefers-reduced-motion: reduce`.
 * Layer delays are adaptive: dashboard (shorter), public pages (moderate), homepage (limited).
 */
export function ScrollReveal({
  children,
  delayMs = 0,
  layer = 2,
  className = "",
  context = "dashboard", // "dashboard" | "public" | "homepage"
}: {
  children: React.ReactNode;
  delayMs?: number;
  layer?: 1 | 2 | 3;
  className?: string;
  context?: "dashboard" | "public" | "homepage";
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -28px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Adaptive layer delays based on context
  const contextDelay: Record<
    "dashboard" | "public" | "homepage",
    number
  > = {
    dashboard: layer === 1 ? 0 : layer === 2 ? 30 : 50,
    public: layer === 1 ? 0 : layer === 2 ? 50 : 80,
    homepage: layer === 1 ? 0 : layer === 2 ? 20 : 30,
  };

  const layerDelay = contextDelay[context];
  const totalDelay = delayMs + layerDelay;

  return (
    <div
      ref={ref}
      data-visible={visible ? "true" : "false"}
      className={`coax-reveal ${className}`}
      style={totalDelay > 0 ? { transitionDelay: `${totalDelay}ms` } : undefined}
    >
      {children}
    </div>
  );
}

/**
 * AmbientTealWash — strictly non-text background light wash with soft
 * deep forest-teal motion blur behind panels. Pointer-events disabled and
 * automatically suppressed for `prefers-reduced-motion`.
 */
export function AmbientTealWash({
  variant = "hero",
}: {
  variant?: "hero" | "section";
}) {
  if (variant === "section") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="coax-ambient-orb-sage absolute -top-24 right-[-6rem] h-[24rem] w-[24rem] rounded-full" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="coax-ambient-orb absolute -top-28 right-[4%] h-[30rem] w-[30rem] rounded-full sm:h-[36rem] sm:w-[36rem]" />
      <div className="coax-ambient-orb-sage absolute top-[32%] -left-24 h-[22rem] w-[22rem] rounded-full sm:h-[28rem] sm:w-[28rem]" />
    </div>
  );
}

/**
 * AnimatedNumber — crisp tabular-nums count-up for dashboard KPI counters.
 * Honors `prefers-reduced-motion` by jumping straight to the target value.
 * Duration adaptive by context: dashboard (fast), public (moderate).
 */
export function AnimatedNumber({
  value,
  durationMs,
  prefix = "",
  suffix = "",
  className = "",
  context = "dashboard", // "dashboard" | "public"
}: {
  value: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  context?: "dashboard" | "public";
}) {
  const [display, setDisplay] = React.useState(value);
  const prevRef = React.useRef(value);

  React.useEffect(() => {
    const startValue = prevRef.current;
    const target = Number.isFinite(value) ? value : 0;
    prevRef.current = target;

    if (
      startValue === target ||
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    // Adaptive durations
    const durations = {
      dashboard: 320,
      public: 520,
    };

    const duration =
      typeof durationMs === "number" ? durationMs : durations[context];

    function tick(now: number) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const next = Math.round(startValue + (target - startValue) * eased);
      setDisplay(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, durationMs, context]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}

/**
 * MotionProgressBar — GPU-scaled horizontal progress bar (`scaleX`).
 * Duration adaptive by context: dashboard (fast), public (moderate).
 */
export function MotionProgressBar({
  percent,
  tone = "primary",
  className = "",
  label,
  context = "dashboard", // "dashboard" | "public"
}: {
  percent: number;
  tone?: "primary" | "success" | "warning" | "danger" | "info";
  className?: string;
  label?: string;
  context?: "dashboard" | "public";
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const colorClass = {
    primary: "bg-coax-primary",
    success: "bg-coax-success",
    warning: "bg-coax-warning",
    danger: "bg-coax-danger",
    info: "bg-coax-info",
  }[tone];

  // Static class map so Tailwind v4 always generates both transition durations
  const durationClass =
    context === "public" ? "duration-[600ms]" : "duration-[400ms]";

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={`h-2 w-full overflow-hidden rounded-full bg-coax-surface-muted ${className}`}
    >
      <div
        className={`h-full w-full origin-left rounded-full transition-transform ${durationClass} ease-[cubic-bezier(0.19,1,0.22,1)] motion-reduce:transition-none ${colorClass}`}
        style={{ transform: `scaleX(${clamped / 100})` }}
      />
    </div>
  );
}
