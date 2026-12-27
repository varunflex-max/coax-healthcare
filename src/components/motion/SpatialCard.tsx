import * as React from "react";

/**
 * SpatialCard — Static 3D glassmorphic container.
 * Depth, translucency, blur, and reflections remain permanently visible.
 */
export function SpatialCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`coax-spatial-card relative ${className}`}>{children}</div>;
}
