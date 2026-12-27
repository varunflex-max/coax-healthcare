"use client";

import { usePathname } from "next/navigation";

/**
 * AmbientBackdrop — Soft ambient drift orbs strictly on public marketing routes.
 * Renders a static, GPU-light surface on clinic dashboards (`/site/[slug]/admin/*`)
 * and `/platform-admin` to protect battery and frame budgets.
 */
export function AmbientBackdrop() {
  const pathname = usePathname() ?? "";
  const isAppWorkspace =
    pathname.startsWith("/platform-admin") ||
    pathname.includes("/admin");

  if (isAppWorkspace) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-coax-bg"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="coax-ambient-canvas pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="coax-ambient-drift-a absolute -top-[18%] -left-[12%] h-[58vw] w-[58vw] max-h-[52rem] max-w-[52rem] rounded-full" />
      <div className="coax-ambient-drift-b absolute top-[24%] -right-[14%] h-[54vw] w-[54vw] max-h-[48rem] max-w-[48rem] rounded-full" />
      <div className="coax-ambient-drift-c absolute -bottom-[22%] left-[22%] h-[52vw] w-[52vw] max-h-[46rem] max-w-[46rem] rounded-full" />
    </div>
  );
}
