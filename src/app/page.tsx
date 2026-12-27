import Link from "next/link";
import { AppHeader } from "@/components/shell/AppHeader";
import { ScrollReveal } from "@/components/ui/Motion";
import {
  CorePlatformGrid,
  HeroWorkspacePreview,
  InteractivePricingSection,
  InteractiveRbacSection,
  InteractiveWorkflowSection,
} from "@/components/marketing/LandingShowcase";

export default function HomePage() {
  return (
    <div className="min-h-screen text-coax-text">
      {/* Hero with Warm Cream Veil over architectural backdrop */}
      <div className="coax-hero-backdrop relative overflow-x-clip border-b border-coax-border/25">
        <AppHeader />

        <main>
          <section className="mx-auto max-w-6xl px-4 pt-12 pb-14 sm:px-6 sm:pt-16 sm:pb-20">
            <div className="coax-homepage-enter mx-auto max-w-3xl text-center">
              <h1 className="font-hero-display text-balance text-4xl font-bold leading-[1.06] tracking-[-0.034em] text-[#0b1311] sm:text-5xl lg:text-[3.75rem]">
                Run your dental clinic from one{" "}
                <span className="text-coax-primary">calm workspace.</span>
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-coax-muted sm:text-base">
                Online bookings, safety-first patient charts, SOAP clinical
                notes, role-based staff access, and your public clinic website —
                engineered for one practice or five, with strict tenant isolation.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/onboarding/owner"
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-coax-primary px-6 text-sm font-semibold text-white shadow-sm transition-[background-color,box-shadow,transform] duration-150 hover:bg-coax-primary-hover hover:shadow-md active:scale-[0.98]"
                >
                  Start 7-day free trial
                </Link>
                <Link
                  href="/site/brightsmile"
                  className="coax-glass-control inline-flex min-h-11 items-center justify-center rounded-full border px-6 text-sm font-semibold text-[#0b1311] transition-all duration-150 hover:bg-white active:scale-[0.98]"
                >
                  View example site
                </Link>
              </div>
            </div>

            {/* Full-width interactive workspace preview */}
            <HeroWorkspacePreview />
          </section>
        </main>
      </div>

      {/* Built for clinics strip + 2x2 dark forest bento */}
      <section
        aria-labelledby="capabilities-heading"
        className="coax-atmosphere-panel border-b border-coax-border/20"
      >
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <ScrollReveal>
            <div className="coax-glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-6 py-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-coax-primary">
                Built for clinics
              </p>
              <p className="max-w-2xl text-sm text-coax-muted">
                Safety &amp; clarity first — online bookings, allergy-safe patient
                records, and role-enforced clinical notes in one dependable platform.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal>
            <div className="mt-10 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-coax-primary">
                Core platform
              </p>
              <h2
                id="capabilities-heading"
                className="font-hero-display mt-2 text-balance text-3xl font-bold tracking-[-0.025em] text-coax-text sm:text-4xl"
              >
                Built for calm mornings.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-coax-muted sm:text-base">
                Purpose-built workflows for front desk coordinators, dentists,
                and patients — without bloated enterprise clutter.
              </p>
            </div>
          </ScrollReveal>

          <CorePlatformGrid />
        </div>
      </section>

      {/* Workflow — interactive 4-step grid + bottom detail bar */}
      <section
        aria-labelledby="workflow-heading"
        className="coax-cream-band border-b border-coax-border/20"
      >
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <ScrollReveal>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-coax-primary">
                  How it flows
                </p>
                <h2
                  id="workflow-heading"
                  className="font-hero-display mt-2 text-3xl font-bold tracking-[-0.025em] text-coax-text sm:text-4xl"
                >
                  Booking to signed note.
                </h2>
              </div>
              <Link
                href="/site/brightsmile/book"
                className="coax-glass-control inline-flex min-h-11 items-center rounded-full border px-4 text-xs font-semibold text-coax-text transition-colors hover:bg-white sm:min-h-9"
              >
                Try the booking flow
              </Link>
            </div>
          </ScrollReveal>

          <InteractiveWorkflowSection />
        </div>
      </section>

      {/* RBAC — interactive dark forest panel + 3 glass role cards */}
      <section className="coax-cream-band border-b border-coax-border/20">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <InteractiveRbacSection />
        </div>
      </section>

      {/* Pricing with interactive clinic 1-5 selector */}
      <section id="pricing" className="coax-pricing-backdrop border-b border-coax-border/20">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <ScrollReveal>
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-coax-primary">
                Transparent pricing
              </p>
              <h2 className="font-hero-display mt-2 text-3xl font-bold tracking-[-0.025em] text-coax-text sm:text-4xl">
                Simple plans that scale with your clinics.
              </h2>
              <p className="mt-2.5 text-sm text-coax-muted">
                Start free for 7 days. Pick the number of clinics you operate to
                preview exact monthly or 6-month pricing.
              </p>
            </div>
          </ScrollReveal>

          <InteractivePricingSection />
        </div>
      </section>

      {/* Bottom CTA banner */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="coax-obsidian-panel relative overflow-hidden rounded-3xl border border-white/15 px-6 py-12 text-center shadow-[var(--coax-shadow-float)] sm:px-10 sm:py-14">
          <h2 className="font-hero-display text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
            Ready to streamline your practice?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/80 sm:text-base">
            Launch your branded clinic site, online booking queue, and role-scoped
            clinical workspace in minutes.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/onboarding/owner"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-[#123530] shadow-xs transition-colors hover:bg-white/90"
            >
              Start 7-day free trial
            </Link>
            <Link
              href="/onboarding/staff"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/30 bg-white/10 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/20"
            >
              Have a staff join code?
            </Link>
          </div>
        </div>
      </section>

      {/* Clean 3-column white footer */}
      <footer className="border-t border-coax-border bg-coax-surface text-coax-text">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-3">
            <div>
              <p className="font-display text-lg font-bold tracking-[-0.04em] text-coax-text">
                COAX
              </p>
              <p className="mt-2 max-w-xs text-xs leading-relaxed text-coax-muted">
                Multi-tenant dental clinic management SaaS built for clarity,
                clinical safety, and calm daily operations.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-coax-subtle">
                Product
              </p>
              <ul className="mt-3 space-y-2 text-xs text-coax-muted">
                <li>
                  <Link href="/#capabilities-heading" className="hover:text-coax-text">
                    Core Platform
                  </Link>
                </li>
                <li>
                  <Link href="/#workflow-heading" className="hover:text-coax-text">
                    Workflow
                  </Link>
                </li>
                <li>
                  <Link href="/#pricing" className="hover:text-coax-text">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/site/brightsmile" className="hover:text-coax-text">
                    Example Clinic Site
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-coax-subtle">
                Access &amp; Legal
              </p>
              <ul className="mt-3 space-y-2 text-xs text-coax-muted">
                <li>
                  <Link href="/onboarding/owner" className="hover:text-coax-text">
                    Owner Sign In
                  </Link>
                </li>
                <li>
                  <Link href="/onboarding/staff" className="hover:text-coax-text">
                    Staff Join Code
                  </Link>
                </li>
                <li>
                  <Link href="/settings/security" className="hover:text-coax-text">
                    Security Settings
                  </Link>
                </li>
                <li>
                  <Link href="/legal/terms" className="hover:text-coax-text">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/legal/privacy" className="hover:text-coax-text">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/legal/cookies" className="hover:text-coax-text">
                    Cookie Notice
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-coax-border/25 pt-6 text-[11px] text-coax-subtle">
            <span className="font-semibold tracking-wider">BY – VARUN VERMA</span>
            <span>All clinic data is isolated per tenant.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
