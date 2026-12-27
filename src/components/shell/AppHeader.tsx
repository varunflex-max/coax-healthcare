import Link from "next/link";

export function AppHeader() {
  return (
    <header className="coax-layer-chrome sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="coax-glass coax-pill-nav coax-header-glass mx-auto flex h-12 max-w-6xl items-center justify-between gap-3 rounded-full border px-3 pl-5 sm:h-13 sm:px-4 sm:pl-6">
        <Link
          href="/"
          className="font-display inline-flex items-center rounded-full text-lg font-bold tracking-[-0.04em] text-[#0c1614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coax-primary focus-visible:ring-offset-2 sm:text-xl"
        >
          COAX
        </Link>

        {/* Translucent floating pill links matching live site */}
        <nav
          aria-label="Section navigation"
          className="hidden items-center gap-1 rounded-full border border-white/40 bg-white/15 p-1 lg:flex"
        >
          <Link
            href="/#capabilities-heading"
            className="font-display rounded-full px-3.5 py-1 text-xs font-medium text-[#0c1614] transition-colors hover:bg-white/45"
          >
            Features
          </Link>
          <Link
            href="/#workflow-heading"
            className="font-display rounded-full px-3.5 py-1 text-xs font-medium text-[#0c1614] transition-colors hover:bg-white/45"
          >
            Workflow
          </Link>
          <Link
            href="/#pricing"
            className="font-display rounded-full px-3.5 py-1 text-xs font-medium text-[#0c1614] transition-colors hover:bg-white/45"
          >
            Pricing
          </Link>
          <Link
            href="/onboarding/staff"
            className="font-display rounded-full px-3.5 py-1 text-xs font-medium text-[#0c1614] transition-colors hover:bg-white/45"
          >
            Staff Join
          </Link>
          <Link
            href="/settings/security"
            className="font-display rounded-full px-3.5 py-1 text-xs font-medium text-[#0c1614] transition-colors hover:bg-white/45"
          >
            Security
          </Link>
        </nav>

        <nav
          aria-label="Account navigation"
          className="flex items-center gap-2"
        >
          <Link
            href="/onboarding/staff"
            className="font-display hidden min-h-11 items-center rounded-full px-3 text-xs font-medium text-[#0c1614] transition-colors hover:bg-white/40 sm:inline-flex lg:hidden sm:min-h-9"
          >
            Staff Join
          </Link>
          <Link
            href="/onboarding/owner"
            className="font-display inline-flex min-h-11 items-center justify-center rounded-full bg-coax-primary px-5 text-xs font-semibold text-white shadow-xs transition-[background-color,box-shadow,transform] duration-150 hover:bg-coax-primary-hover hover:shadow-md active:scale-[0.97] sm:min-h-9 sm:text-sm"
          >
            Sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}
