import * as React from "react";

/**
 * BentoPopCard — Purely static 3D glassmorphic bento panel.
 * Always-visible spatial elevation, blur, and subtle glass reflections.
 * No hover animations, no cursor effects, and no click-triggered state.
 */
export function BentoPopCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <article className={`coax-pop-depth relative ${className}`}>{children}</article>;
}
