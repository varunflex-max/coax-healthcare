"use client";

import * as React from "react";
import Link from "next/link";
import { MotionProgressBar, ScrollReveal } from "@/components/ui/Motion";

const CLINICS = [
  { id: "northside", name: "Northside Dental", slug: "brightsmile" },
  { id: "downtown", name: "Downtown Smile", slug: "brightsmile" },
];

const INITIAL_QUEUE = [
  {
    id: "q1",
    time: "09:30",
    patient: "Maya Lin",
    treatment: "Routine Cleaning",
    doctor: "Dr. Chen",
    status: "Checked In" as const,
  },
  {
    id: "q2",
    time: "10:15",
    patient: "David Ross",
    treatment: "Crown Consultation",
    doctor: "Dr. Patel",
    status: "Pending" as const,
  },
  {
    id: "q3",
    time: "11:00",
    patient: "Sarah Kim",
    treatment: "Whitening Review",
    doctor: "Dr. Miller",
    status: "Confirmed" as const,
  },
  {
    id: "q4",
    time: "11:45",
    patient: "Omar Farooq",
    treatment: "Emergency Triage",
    doctor: "Dr. Chen",
    status: "Pending" as const,
  },
];

type QueueStatus = "Pending" | "Confirmed" | "Checked In";

export function HeroWorkspacePreview() {
  const [clinicIdx, setClinicIdx] = React.useState(0);
  const [activeNav, setActiveNav] = React.useState<"Queue" | "Patients" | "Schedules">("Queue");
  const [statuses, setStatuses] = React.useState<Record<string, QueueStatus>>(() =>
    Object.fromEntries(INITIAL_QUEUE.map((row) => [row.id, row.status])),
  );

  const clinic = CLINICS[clinicIdx]!;
  const checkedInCount = Object.values(statuses).filter((s) => s === "Checked In").length;
  const flowPercent = Math.min(100, Math.round(50 + (checkedInCount / INITIAL_QUEUE.length) * 50));

  function advanceStatus(id: string) {
    setStatuses((prev) => {
      const current = prev[id] ?? "Pending";
      const next: QueueStatus =
        current === "Pending"
          ? "Confirmed"
          : current === "Confirmed"
            ? "Checked In"
            : "Pending";
      return { ...prev, [id]: next };
    });
  }

  return (
    <div className="coax-glass-panel coax-pop-depth mx-auto mt-10 max-w-6xl overflow-hidden rounded-2xl border p-2.5 sm:mt-12 sm:p-3">
      <div className="grid gap-2.5 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Dark Forest Pine sidebar */}
        <div className="coax-glass-sidebar flex flex-col justify-between rounded-xl border p-3.5 text-coax-on-dark">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <span className="font-display text-sm font-bold tracking-[-0.03em]">
                COAX
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-coax-sage">
                Live preview
              </span>
            </div>

            <div className="mt-3">
              <label htmlFor="preview-clinic" className="text-[10px] font-semibold uppercase tracking-wider text-coax-sage">
                Active clinic
              </label>
              <select
                id="preview-clinic"
                value={clinicIdx}
                onChange={(e) => setClinicIdx(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-coax-sage/50"
              >
                {CLINICS.map((c, idx) => (
                  <option key={c.id} value={idx} className="bg-[#0e2925] text-white">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <nav aria-label="Preview navigation" className="mt-4 space-y-1">
              {(["Queue", "Patients", "Schedules"] as const).map((tab) => {
                const isActive = activeNav === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveNav(tab)}
                    className={`flex w-full items-center justify-between rounded-full px-3 py-2 text-xs font-medium transition-colors ${
                      isActive
                        ? "border border-coax-sage/35 bg-coax-surface-deep text-white"
                        : "text-white/75 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span>{tab}</span>
                    {tab === "Queue" && (
                      <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                        {INITIAL_QUEUE.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-6 rounded-xl border border-coax-sage/25 bg-white/5 p-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-coax-sage">
                Chair flow
              </p>
              <span className="text-xs font-bold tabular-nums text-white">
                {flowPercent}%
              </span>
            </div>
            <MotionProgressBar
              percent={flowPercent}
              tone="primary"
              className="mt-2 bg-white/15"
              label="Illustrative chair flow"
            />
          </div>
        </div>

        {/* Main preview panel */}
        <div className="flex flex-col gap-3 rounded-xl bg-white/75 p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-coax-border/20 pb-3">
            <div>
              <p className="text-sm font-semibold text-coax-text">
                {clinic.name} — {activeNav}
              </p>
              <p className="text-xs text-coax-subtle">
                Click any row status button to preview front-desk flow
              </p>
            </div>
            <span className="rounded-full border border-coax-primary/20 bg-coax-primary-tint px-3 py-1 text-[11px] font-semibold text-coax-primary">
              clinic.coax.com / admin
            </span>
          </div>

          {/* Pinned allergy banner */}
          <div className="flex items-start gap-2.5 rounded-xl border border-coax-danger-border bg-coax-danger-bg px-3.5 py-2.5 text-xs text-coax-danger">
            <svg className="mt-0.5 h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
            <div>
              <p className="font-semibold">Clinical Safety Summary · Penicillin Allergy</p>
              <p className="mt-0.5 opacity-90">
                Always pinned above every patient chart tab — never buried in notes.
              </p>
            </div>
          </div>

          {/* Interactive queue rows */}
          <ul className="space-y-2">
            {INITIAL_QUEUE.map((row) => {
              const status = statuses[row.id] ?? row.status;
              const badgeStyle =
                status === "Checked In"
                  ? "bg-coax-success-bg text-coax-success border-coax-success-border"
                  : status === "Pending"
                    ? "bg-coax-warning-bg text-coax-warning border-coax-warning-border"
                    : "bg-coax-info-bg text-coax-info border-coax-info-border";
              const actionLabel =
                status === "Pending"
                  ? "Approve"
                  : status === "Confirmed"
                    ? "Check in"
                    : "Reset";
              return (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/80 bg-white/90 px-3.5 py-2.5 shadow-2xs"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="rounded-lg bg-coax-primary-tint px-2 py-1 text-[11px] font-semibold tabular-nums text-coax-primary">
                      {row.time}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-coax-text">
                        {row.treatment}{" "}
                        <span className="font-normal text-coax-subtle">· {row.patient}</span>
                      </p>
                      <p className="truncate text-[11px] text-coax-muted">{row.doctor}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badgeStyle}`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {status}
                    </span>
                    <button
                      type="button"
                      onClick={() => advanceStatus(row.id)}
                      className="rounded-full border border-coax-border/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-coax-text transition-colors hover:bg-coax-primary hover:text-white"
                    >
                      {actionLabel}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

const CORE_CARDS = [
  {
    number: "01",
    tag: "Front Desk",
    title: "Calm daily booking queue",
    body: "Online bookings arrive grouped by day. Approve complex requests, assign chairs, check patients in, and close visits from one screen.",
  },
  {
    number: "02",
    tag: "Safety",
    title: "Allergy-first patient charts",
    body: "Medical conditions and allergy warnings stay pinned above every tab while structured SOAP clinical notes live right below.",
  },
  {
    number: "03",
    tag: "Growth",
    title: "Self-booking clinic website",
    body: "Publish a branded clinic page with live treatment slots. Simple cleanings confirm instantly; complex visits wait for approval.",
  },
  {
    number: "04",
    tag: "Multi-Clinic",
    title: "Up to 5 isolated clinics",
    body: "Switch effortlessly between locations from one owner account with strict Postgres RLS isolation protecting every patient record.",
  },
];

export function CorePlatformGrid() {
  return (
    <div className="mt-7 grid gap-4 md:grid-cols-2">
      {CORE_CARDS.map((item, idx) => (
        <ScrollReveal key={item.number} delayMs={idx * 60}>
          <article className="coax-glass-card-dark coax-card-interactive flex h-full flex-col rounded-2xl border p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-coax-sage tabular-nums">
                {item.number} · {item.tag}
              </span>
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-coax-sage" />
            </div>
            <h3 className="mt-5 text-lg font-semibold tracking-tight text-white">
              {item.title}
            </h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-white/80">
              {item.body}
            </p>
          </article>
        </ScrollReveal>
      ))}
    </div>
  );
}

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Patient picks a slot",
    short: "Books 24/7 from your clinic link—no app, no password.",
    detail:
      "Patients choose a treatment, pick a real-time open slot from your dentist schedules, and receive an instant email confirmation or request receipt.",
  },
  {
    step: "02",
    title: "Smart queue routes it",
    short: "Cleanings confirm instantly. Complex visits wait for approval.",
    detail:
      "Instant-book treatments drop straight into Confirmed. Approval-required procedures land in Pending so your front desk stays in control of chair time.",
  },
  {
    step: "03",
    title: "Desk checks them in",
    short: "One tap updates arrival so the dentist is ready on time.",
    detail:
      "Receptionists update arrival status from the queue without opening clinical visit notes or sensitive SOAP documentation.",
  },
  {
    step: "04",
    title: "Dentist signs the note",
    short: "Allergy warnings stay pinned above every chart tab.",
    detail:
      "Clinicians review allergies and medical conditions immediately, record structured SOAP notes, and preserve an immutable clinic audit trail.",
  },
];

export function InteractiveWorkflowSection() {
  const [activeIdx, setActiveIdx] = React.useState(0);
  const current = WORKFLOW_STEPS[activeIdx]!;

  return (
    <div className="mt-7 space-y-4">
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {WORKFLOW_STEPS.map((item, idx) => {
          const isActive = idx === activeIdx;
          return (
            <li key={item.step}>
              <button
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`coax-glass-card flex h-full w-full flex-col rounded-2xl border p-4 text-left transition-all duration-150 ${
                  isActive
                    ? "border-coax-primary/50 ring-1 ring-coax-primary/25 shadow-[var(--coax-shadow-card-hover)]"
                    : "hover:border-coax-primary/30"
                }`}
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-coax-primary-tint text-[11px] font-bold tabular-nums text-coax-primary">
                  {item.step}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-coax-text">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-coax-muted">
                  {item.short}
                </p>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="coax-glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-coax-primary">
            Step {current.step} · {current.title}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-coax-muted">
            {current.detail}
          </p>
        </div>
        <Link
          href="/site/brightsmile/book"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-coax-primary px-5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-coax-primary-hover sm:min-h-9"
        >
          <span>Try booking flow →</span>
        </Link>
      </div>
    </div>
  );
}

const ROLES = [
  {
    id: "owner",
    title: "Owner & Manager",
    badge: "Full control",
    badgeClass: "bg-coax-primary text-white border-coax-primary",
    summary: "Staff, hours, website, treatments, and billing—up to 5 clinics.",
    pills: ["Queue", "Patients", "Schedules", "Billing"],
    bullets: [
      "Manage staff codes & roles",
      "Edit website & treatment catalogue",
      "Configure billing & up to 5 clinics",
    ],
  },
  {
    id: "desk",
    title: "Front Desk",
    badge: "Operations",
    badgeClass: "bg-coax-surface-muted text-coax-text border-coax-border/40",
    summary: "Approvals, check-ins, and registration. Clinical notes stay hidden.",
    pills: ["Bookings", "Check-in", "Contacts", "No Notes"],
    bullets: [
      "Approve & assign incoming bookings",
      "Check patients in & update contact info",
      "Strictly blocked from SOAP clinical visits",
    ],
  },
  {
    id: "clinical",
    title: "Dentist & Clinical",
    badge: "Clinical",
    badgeClass: "bg-coax-primary-tint text-coax-primary border-coax-primary/20",
    summary: "Assigned chairs, full charts, pinned allergies, and SOAP visits.",
    pills: ["Schedule", "Charts", "Allergies", "SOAP"],
    bullets: [
      "Review pinned allergy & medical alerts",
      "Record structured SOAP clinical notes",
      "View assigned shifts & upcoming patients",
    ],
  },
];

export function InteractiveRbacSection() {
  const [selectedId, setSelectedId] = React.useState("owner");
  const current = ROLES.find((r) => r.id === selectedId) ?? ROLES[0]!;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      {/* Dark forest detail panel */}
      <div className="coax-obsidian-panel flex flex-col justify-between rounded-2xl border border-white/15 p-6 sm:p-8 shadow-[var(--coax-shadow-float)]">
        <div>
          <p className="text-xs font-semibold text-coax-sage">
            Privacy by default
          </p>
          <h2 className="font-hero-display mt-2 text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
            Right screen, right role.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-white/75">
            Click a role card to inspect its exact access boundary.
          </p>
        </div>

        <div className="mt-10 border-t border-white/15 pt-5">
          <p className="text-sm font-semibold text-white">{current.title}</p>
          <ul className="mt-3 space-y-2 text-xs text-white/85">
            {current.bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-coax-sage" />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[11px] text-white/60">
            Platform-wide admin remains isolated.
          </p>
        </div>
      </div>

      {/* Stacked glass role cards */}
      <div className="flex flex-col gap-3">
        {ROLES.map((role) => {
          const isActive = role.id === selectedId;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedId(role.id)}
              className={`coax-glass-card flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-5 text-left transition-all duration-150 ${
                isActive
                  ? "border-coax-primary/50 ring-1 ring-coax-primary/25 shadow-[var(--coax-shadow-card-hover)]"
                  : "hover:border-coax-primary/30"
              }`}
            >
              <div className="min-w-0 flex-1">
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${role.badgeClass}`}
                >
                  {role.badge}
                </span>
                <h3 className="mt-2.5 text-base font-semibold text-coax-text">
                  {role.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-coax-muted">
                  {role.summary}
                </p>
              </div>
              <div className="flex max-w-[13rem] flex-wrap justify-end gap-1.5">
                {role.pills.map((pill) => (
                  <span
                    key={pill}
                    className="rounded-full border border-coax-border/25 bg-white/80 px-2.5 py-1 text-[10px] font-medium text-coax-text"
                  >
                    {pill}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function getMonthlyPrice(clinics: number): number {
  if (clinics <= 1) return 59;
  if (clinics === 2) return 79;
  if (clinics === 3) return 99;
  return 110;
}

function getSixMonthPrice(clinics: number): number {
  return clinics <= 1 ? 329 : 399;
}

export function InteractivePricingSection() {
  const [clinicCount, setClinicCount] = React.useState(1);

  const monthly = getMonthlyPrice(clinicCount);
  const sixMonth = getSixMonthPrice(clinicCount);

  const plans = [
    {
      key: "trial",
      title: "7-Day Free Trial",
      subtitle: "Full access · 1 clinic",
      price: "$0",
      suffix: "",
      breakdown: "No card required · full access for 7 days",
      featured: false,
      cta: "Start free trial",
      features: [
        "1 clinic, every feature included",
        "Branded site & online booking",
        "Patient records + allergy alerts",
      ],
    },
    {
      key: "monthly",
      title: "1-Month Subscription",
      subtitle: `Up to ${clinicCount} clinic${clinicCount > 1 ? "s" : ""} · Auto-renew`,
      price: `$${monthly}`,
      suffix: "/ mo",
      breakdown: "1 clinic $59 · 2 $79 · 3 $99 · 4–5 $110",
      featured: true,
      cta: `Choose monthly (${clinicCount})`,
      features: [
        "Everything in the free trial",
        `Strictly isolated workspace (${clinicCount} clinic${clinicCount > 1 ? "s" : ""})`,
        "SOAP visits, reminders & receipts",
      ],
    },
    {
      key: "six_month",
      title: "6-Month Subscription",
      subtitle: `Up to ${clinicCount} clinic${clinicCount > 1 ? "s" : ""} · Manual renewal`,
      price: `$${sixMonth}`,
      suffix: "/ 6 mo",
      breakdown: "1 clinic $329 · 2–5 clinics $399",
      featured: false,
      cta: `Choose 6-month (${clinicCount})`,
      features: [
        "6 months of full platform access",
        "Best rate for multi-clinic teams",
        "Cancel or upgrade anytime",
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Clinics 1..5 selector */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="mr-1 text-xs font-semibold text-coax-muted">
          Clinics
        </span>
        {[1, 2, 3, 4, 5].map((num) => {
          const active = clinicCount === num;
          return (
            <button
              key={num}
              type="button"
              onClick={() => setClinicCount(num)}
              aria-pressed={active}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-all duration-150 ${
                active
                  ? "bg-coax-primary text-white shadow-sm"
                  : "coax-glass-control text-coax-text hover:bg-white"
              }`}
            >
              {num}
            </button>
          );
        })}
      </div>

      {/* 3 pricing tiers */}
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((plan) => (
          <div
            key={plan.key}
            className={`flex flex-col overflow-hidden rounded-2xl border transition-all duration-150 ${
              plan.featured
                ? "coax-glass-pricing-featured coax-pop-depth"
                : "coax-glass-pricing"
            }`}
          >
            <div
              className={
                plan.featured
                  ? "bg-gradient-to-br from-[#123530] via-[#17423b] to-[#0d2723] p-5 text-white"
                  : "border-b border-coax-border/15 p-5"
              }
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-sm font-semibold ${plan.featured ? "text-white" : "text-coax-text"}`}>
                  {plan.title}
                </h3>
                {plan.featured && (
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#123530]">
                    Best value
                  </span>
                )}
              </div>
              <p className={`mt-1 text-[11px] ${plan.featured ? "text-white/80" : "text-coax-subtle"}`}>
                {plan.subtitle}
              </p>
              <p className={`mt-4 text-3xl font-bold tracking-tight tabular-nums ${plan.featured ? "text-white" : "text-coax-text"}`}>
                {plan.price}
                {plan.suffix && (
                  <span className={`ml-1 text-xs font-normal ${plan.featured ? "text-white/75" : "text-coax-subtle"}`}>
                    {plan.suffix}
                  </span>
                )}
              </p>
              <p className={`mt-1 text-[11px] ${plan.featured ? "text-white/85" : "text-coax-muted"}`}>
                {plan.breakdown}
              </p>
            </div>

            <div className="flex flex-1 flex-col p-5">
              <ul className="space-y-2 text-[13px] text-coax-muted">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <svg
                      aria-hidden="true"
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-coax-primary"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12l5 5L20 7" />
                    </svg>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto pt-5">
                <Link
                  href="/onboarding/owner"
                  className={`inline-flex min-h-11 w-full items-center justify-center rounded-full text-xs font-semibold transition-all duration-150 sm:min-h-10 ${
                    plan.featured
                      ? "bg-coax-primary text-white shadow-xs hover:bg-coax-primary-hover hover:shadow-md"
                      : "coax-glass-control text-coax-text hover:bg-white"
                  }`}
                >
                  {plan.cta}
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Policy & payment security card */}
      <div className="coax-glass-card grid gap-4 rounded-2xl border p-5 sm:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-coax-primary">
            Renewal Policy
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-coax-muted">
            Monthly plans renew automatically; 6-month plans renew manually with
            advance email reminders. Upgrade or cancel anytime from clinic billing.
          </p>
        </div>
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-coax-primary">
            Terms &amp; Payment Security
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-coax-muted">
            Card payments are processed by Razorpay with HMAC-verified webhooks
            and atomic server-side fulfillment. COAX never stores card details.
          </p>
        </div>
      </div>
    </div>
  );
}
