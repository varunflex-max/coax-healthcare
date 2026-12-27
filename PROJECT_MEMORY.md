# COAX V1 — Persistent Project Memory

> **Last updated:** 2026-12-25  
> **Companion files:** [AGENTS.md](./AGENTS.md) · [docs/SKILLS_INDEX.md](./docs/SKILLS_INDEX.md) · [PRODUCTION-READINESS-REPORT.md](./PRODUCTION-READINESS-REPORT.md)

---

## 1. Project Purpose, Goals & Requirements

**COAX V1** is a multi-tenant **Dental Clinic Management SaaS** that gives independent dental clinics:
- A public branded clinic website (`/site/[slug]`)
- Online patient appointment booking (`/site/[slug]/book`) and patient portal (`/site/[slug]/patient`)
- Role-scoped clinic administration (`/site/[slug]/admin/...`) covering dashboard, appointments, patients, clinical visits, schedules, staff, website settings, verification, and billing
- Owner & staff onboarding flows (`/onboarding/owner`, `/onboarding/staff`)
- A zero-clinical-data platform admin console (`/platform-admin`)

**Authoritative specs:**
- `COAX-V1-PRD.md`, `COAX-V1-ARCHITECTURE.md`, `COAX-V1-DATABASE.md`, `COAX-V1-API.md`, `COAX-V1-UI-UX.md`
- `docs/ui-ux/README.md` (`01`–`21` + `design-tokens.json`)
- Figma: `https://www.figma.com/design/zGtU4cWTv7cX9ezlQlNp8S`

**Out of scope for V1 (by design, PRD §11):** patient billing, dental imaging, odontogram, e-prescribing, SMS/WhatsApp, native mobile apps, custom domains, multi-currency, offline-first/PWA.

---

## 2. Architecture & Folder Structure

Modular monolith on **Next.js 15 App Router**, deployed to **Cloudflare Workers** via `@opennextjs/cloudflare` (`worker.ts`, `wrangler.jsonc`, `open-next.config.ts`).

```text
.
├── .agents/skills/          # 18 active Antigravity workspace skills
├── docs/
│   ├── SKILLS_INDEX.md      # Central skills catalog & archive audit
│   ├── design/              # improvement-plan.md
│   ├── infrastructure/      # COAX_V1_OPERATIONS_RUNBOOK.md
│   └── ui-ux/               # Primary design system (01–21 + design-tokens.json)
├── public/                  # Static assets
├── skills/                  # Attached raw skill archive (on-demand only; NOT loaded wholesale)
├── src/
│   ├── middleware.ts        # Auth/session & routing middleware
│   ├── app/
│   │   ├── (platform)/      # onboarding/owner, onboarding/staff, platform-admin, reset-password
│   │   ├── api/             # REST routes (auth, clinics/[clinicId]/*, cron, health, legal,
│   │   │                    #   onboarding, platform-admin, site/[slug], telemetry/vitals, webhooks/razorpay)
│   │   ├── legal/[doc]/     # Legal documents
│   │   ├── settings/security/
│   │   └── site/[slug]/     # Public site, /book, /patient, and /admin/* (appointments, billing,
│   │                        #   patients/[id], schedules, staff, verification, website)
│   ├── components/
│   │   ├── auth/            # StepUpDialog.tsx
│   │   ├── billing/         # SubscriptionOptions.tsx, checkout-flow.ts
│   │   ├── layouts/         # AdminShell.tsx
│   │   ├── legal/           # CookieConsentBanner.tsx, LegalAcceptanceCheckbox.tsx
│   │   ├── shared/          # AllergyAlertBanner.tsx
│   │   ├── shell/           # AppHeader.tsx, WebVitalsReporter.tsx
│   │   └── ui/              # Button.tsx, ConfirmDialog.tsx, FormControls.tsx, Motion.tsx, Primitives.tsx
│   ├── lib/                 # env, pagination, appointments, auth, razorpay, resend, supabase, time, validation
│   ├── modules/             # Domain services (appointments, clinical-records, clinics, legal,
│   │                        #   notifications, patients, platform-admin, scheduling, staff,
│   │                        #   subscriptions, website, contracts.ts)
│   └── server/              # auth (session, step-up), authorization (page-context, rbac),
│                            #   errors, http, logging (api-logger, audit), rate-limit
├── supabase/
│   ├── migrations/          # 0001–0013 SQL migrations (NOTE: duplicate migrations/migrations/ subfolder exists!)
│   └── ops/                 # enable_webhook_cleanup_cron.sql, razorpay_reconciliation.sql
└── tests/
    ├── e2e/                 # Playwright specs (foundation, frontend, qa-stage11/12/15)
    ├── integration/         # api-integrations.test.ts
    └── unit/                # 16 Vitest unit test files
```

---

## 3. Frameworks, Libraries & Versions (`package.json`)

| Package | Version | Role |
|---|---|---|
| `next` | `^15.3.2` | Framework (App Router) |
| `react` / `react-dom` | `^19.1.0` | UI runtime |
| `typescript` | `^5.8.3` | Strict typing (`strict: true`, `noUncheckedIndexedAccess: true`) |
| `tailwindcss` / `@tailwindcss/postcss` | `^4.1.7` | Styling (Tailwind CSS v4) |
| `@supabase/supabase-js` | `^2.49.4` | Database, Auth, Storage client |
| `@supabase/ssr` | `^0.6.1` | SSR cookie-based auth |
| `zod` | `^4.6.6` | Request/schema validation |
| `@opennextjs/cloudflare` | `^1.20.19` | Cloudflare Workers adapter |
| `wrangler` | `^4.176.0` | Cloudflare CLI & types |
| `vitest` | `^5.1.2` | Unit & integration tests |
| `@playwright/test` | `^1.52.0` | E2E browser tests |
| `eslint` / `eslint-config-next` | `^9.27.0` / `^15.3.2` | Linting |

**Overrides:** `postcss: ^8.5.35`, `terser: ^5.51.4`.

---

## 4. Coding Conventions & Implementation Patterns

- **Path alias:** `@/*` → `./src/*` (`tsconfig.json`, `vitest.config.ts`).
- **Strict TypeScript:** `allowJs: false`, `strict: true`, `noUncheckedIndexedAccess: true`.
- **Server-side RBAC:** Every non-public API route enforces `requireClinicPermission` / `requirePlatformAdmin` / `requireAuthenticatedUser` in `src/server/authorization/rbac.ts` — never rely on client-only checks.
- **Validation:** Zod validation on API bodies/params (`src/lib/validation/common.ts`, `src/modules/contracts.ts`).
- **Security headers & CSP:** Defined in `next.config.ts` (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `HSTS`, `Permissions-Policy`, strict CSP allowing only self, Google Fonts, Razorpay, and Supabase). `'unsafe-eval'` is dev-only.
- **No mock/demo success paths:** Production code must never fake success when API calls fail (demo codes and `DEMO_CLINICS` fallbacks were removed on 2026-12-20).
- **Minimal dependencies:** Reuse `src/components/ui/` and existing utilities; avoid unnecessary packages.

---

## 5. UI/UX Design System, Components & Animation Guidelines

- **Source of truth:** `docs/ui-ux/README.md` (`01`–`21`) and `docs/ui-ux/design-tokens.json`.
- **Core tokens:** `--coax-primary: #0F766E`, `--clinic-primary`, `--coax-bg: #F8FAFC`. Current git branch (`main`) also includes recent UI commits (`8e16344`: deep forest teal palette, selective glass, editorial type, layered motion).
- **Shared primitives:** `src/components/ui/{Button,ConfirmDialog,FormControls,Motion,Primitives}.tsx`, `src/components/layouts/AdminShell.tsx`, `src/components/shared/AllergyAlertBanner.tsx`.
- **Animation direction** (see `ANIMATION-IMPLEMENTATION-SUMMARY.md`): *"Balanced: cinematic where it matters, functional everywhere else"*:
  - Homepage opening: 650–850ms expanding hero, one-time per session (`localStorage`).
  - Public clinic pages: 550ms adaptive fades.
  - Dashboards & booking: fast, functional (300–500ms); `AnimatedNumber context="dashboard"` (500ms).
  - Route transitions, modal dialogs, and toasts in `src/app/globals.css`.
  - Mobile (`<= 640px`) and tablet (`641–1024px`) responsive duration overrides.
  - Full `prefers-reduced-motion: reduce` support; GPU-only `transform` and `opacity`.
- **Accessibility:** WCAG 2.2 AA (`>= 4.5:1` contrast, `44px` mobile touch targets, no color-only status badges).

---

## 6. Database, APIs, Authentication & Integrations

- **Database:** Supabase Postgres with Row Level Security (RLS) across tenant tables; migrations `0001`–`0013` in `supabase/migrations/`:
  - `0001_extensions_and_types`, `0002_core_tables_and_indexes`, `0003_rls_and_security`, `0004_rls_and_security_hardening`, `0005_stage12_security_and_performance`, `0006_security_and_rpc_hardening`, `0007_webhook_events_ttl_cleanup`, `0008_storage_buckets_and_policies`, `0009_profiles_co_member_read`, `0010_security_hardening_and_verification_layers`, `0011_audit_security_improvements`, `0012_clinical_visit_draft_id`, `0013_payments_and_cancellation`.
- **Auth:** Supabase Auth with `@supabase/ssr` cookies, MFA (`/api/auth/mfa`), step-up auth (`/api/auth/step-up`, `StepUpDialog.tsx`), password reset, email verification resend.
- **Clinical safety:** `AllergyAlertBanner` pinned above patient tabs; Receptionists blocked from Clinical Visits; `/platform-admin` has zero clinical/patient data access.
- **Email:** Brevo (transactional email; note helper folder is still named `src/lib/resend/client.ts` — verify before renaming).
- **Payments:** Razorpay USD one-time Orders (raw `fetch`, no SDK); HMAC-verified webhooks at `/api/webhooks/razorpay` with idempotency and authoritative order re-fetch; reconciliation SQL in `supabase/ops/razorpay_reconciliation.sql`.
- **Cron:** Hourly Cloudflare Workers trigger (`"0 * * * *"` in `wrangler.jsonc`) hitting appointment reminders with timing-safe secret; webhook TTL cleanup cron needs manual `pg_cron` setup (`supabase/ops/enable_webhook_cleanup_cron.sql`).
- **Observability:** Web Vitals reporter (`src/components/shell/WebVitalsReporter.tsx` → `/api/telemetry/vitals`), API logger, immutable audit log (migration `0005`), `/api/health` and `/api/health/ready`.

---

## 7. Build, Development, Testing & Deployment Workflows

```bash
npm run dev          # Next.js dev server (initOpenNextCloudflareForDev enabled)
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .
npm test             # vitest run (tests/unit + tests/integration)
npm run test:watch   # vitest watch mode
npm run test:e2e     # playwright test (chromium, runs `npm run start -- --port 3000`)
npm run build        # next build
npm run preview      # opennextjs-cloudflare build && opennextjs-cloudflare preview
npm run deploy       # opennextjs-cloudflare build && opennextjs-cloudflare deploy
npm run upload       # opennextjs-cloudflare build && opennextjs-cloudflare upload
npm run cf-typegen   # wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts
```

- **Cloudflare Worker name:** `coax-healthcare1` (`compatibility_date: 2026-12-01`, `nodejs_compat`, `global_fetch_strictly_public`).
- **Env templates:** `.env.example`, `.dev.vars.example`. Never commit `.env.local`.

---

## 8. Existing Features & Implementation Status

- **Codebase status:** Substantially complete modular monolith with 16 unit test files, 1 integration test file, and 5 Playwright E2E specs.
- **Last verified run (`PRODUCTION-READINESS-REPORT.md`, 2026-12-20):**
  - `typecheck`: pass
  - `lint`: 0 errors, 2 pre-existing unused-import warnings (`portal/route.ts`, `scheduling/service.ts`)
  - `vitest`: 70/70 passed (14 files at that time; now 16 unit + 1 integration file present)
  - `build`: pass
- **Recent git history (`main`):**
  - `8e16344` — `feat(ui): deep forest teal palette, selective glass, editorial type, and layered motion`
  - `e1c868c` — `feat(ui): redesign COAX V1 design system, motion layer, and app routes`
  - `ed46411` / `846132f` / `2af8226` — `Update wrangler.jsonc`
- **Current uncommitted WIP (as of 2026-12-25):** 19 modified UI/animation files (`globals.css`, `Motion.tsx`, `Button.tsx`, `Primitives.tsx`, `AdminShell.tsx`, `AppHeader.tsx`, `StepUpDialog.tsx`, `ConfirmDialog.tsx`, `FormControls.tsx`, `CookieConsentBanner.tsx`, landing/clinic/admin/onboarding/legal pages), plus `ANIMATION-IMPLEMENTATION-SUMMARY.md`, `.agents/skills/`, `skills/`, and duplicate `supabase/migrations/migrations/`.

---

## 9. Known Issues, Technical Debt & Pending Work

1. **Production blockers (external/operator):**
   - Apply pending Supabase migrations (notably `0005`+ and verify up to `0013` on live DB) and enable `pg_cron` for webhook cleanup (`supabase/ops/enable_webhook_cleanup_cron.sql`).
   - Live sandbox testing for Razorpay (keys + webhook secret) and Brevo email delivery.
   - Seeded staging DB (`brightsmile` clinic + treatments) needed for Playwright booking/admin E2E and live cross-tenant RLS write tests.
   - Automated DB backups/PITR not yet configured.
   - Field Core Web Vitals and alert delivery not live-verified.
2. **Working tree & repo hygiene:**
   - Uncommitted UI/animation changes on `main` (per `ANIMATION-IMPLEMENTATION-SUMMARY.md`, QA checklist items are still unchecked).
   - Duplicate nested folder `supabase/migrations/migrations/` mirrors `supabase/migrations/` — inspect and clean up deliberately (with user approval).
   - `skills/` archive sits in the repo root (large; consider adding to `.gitignore` or moving outside repo after confirming).
   - `src/lib/resend/client.ts` naming vs Brevo integration (minor naming debt).
   - `.claude/worktrees/` and `claude/*` branches exist from prior sessions.

---

## 10. Important Architectural Decisions & Restrictions

- **Workflow gate:** `docs/ui-ux/` → Figma → `src/` → Browser Visual & Performance QA.
- **Zero backend/schema changes during UI/UX tasks.**
- **Zero clinical data on `/platform-admin`.**
- **Receptionists never see Clinical Visits.**
- **Always pin `AllergyAlertBanner` above patient tabs.**
- **Use `wrangler` / OpenNext** (because `wrangler.jsonc` is present).
- **No Razorpay SDK** — raw `fetch` with HMAC verification & authoritative order re-fetch for Cloudflare Workers compatibility.
- **No offline-first / PWA in V1.**
- **Approval required** before destructive operations, database migrations, dependency additions, or production deployments.

---

## 11. Installed Skills & Activation Instructions

- **18 active workspace skills** are installed in `.agents/skills/` and auto-discovered by Antigravity.
- Full catalog, activation triggers, global plugin references, and `skills/` archive audit live in [docs/SKILLS_INDEX.md](./docs/SKILLS_INDEX.md).
- **Key pairings for COAX V1:**
  - UI/Animation work → `frontend-ui-engineering`, `apple-design`, `50-motion-accessibility`, `51-animation-performance`, `accessibility`
  - Next.js / App Router → `03-nextjs`, `core-web-vitals`, `ponytail`
  - Supabase / DB / RLS → `supabase`, `supabase-postgres-best-practices`, `security-and-hardening`
  - Bugs / QA / Review → `debugging-and-error-recovery`, `test-driven-development`, `browser-testing-with-devtools`, `web-quality-audit`, `code-review-and-quality`
  - Figma & Landing pages → `figma-designer`, `landing-page-design` (+ global `figma-use` / `ui-ux-pro-max`)

---

## 12. Security Verification Audit (2026-12-27)

- Report: [SECURITY-VERIFICATION-REPORT.md](./SECURITY-VERIFICATION-REPORT.md).
- **Low-risk fixes applied:**
  1. `POST /api/legal/accept`: added `assertLegalAcceptanceClinicMembership()` (`src/modules/legal/service.ts`) called from `src/app/api/legal/accept/route.ts` using the user-scoped client, so a supplied `clinicId` must match an active membership before the service-role legal-acceptance insert.
  2. `src/middleware.ts`: added `resolveRequestId()` to accept only `^[A-Za-z0-9._:-]{1,64}$` for `x-request-id` and fall back to a fresh UUID.
- **Regression tests:** `tests/unit/security-audit-fixes.test.ts` (5 tests).
- **Verified after changes:** `npm run typecheck` pass; `npm run lint` pass; `npm test` 109/109 passed (18 files); `npm run build` pass; `npm audit` 0 vulnerabilities.
- **Documented, not changed (need approval/decision):** CSP `'unsafe-inline'` requires nonce CSP; RLS `activity_logs_staff_insert` allows client-side audit inserts (needs migration + service-role write path); `getClientIp` fallback trust outside Cloudflare; rate-limiter in-memory fallback on RPC outage; leave-reason visibility via `leave_requests_read`; public booking email-based patient linkage; duplicate `supabase/migrations/migrations/` cleanup.
- **External verification pending:** live cross-tenant RLS tests and Razorpay sandbox E2E; confirm migrations through `0013` are applied on Supabase.

### Follow-up fixes applied (same day, owner requested remaining fixes)
- Migration `0014_audit_log_and_retention_hardening.sql`: revokes client INSERT/UPDATE/DELETE on `clinic_activity_logs` (drops `activity_logs_staff_insert`); `recordClinicAuditEvent()` now writes via service-role admin client. `cleanup_webhook_events()` preserves `payment:%` markers.
- `src/server/rate-limit/limiter.ts`: durable limiter now fails closed on RPC error/malformed response when Supabase env is configured.
- `src/server/http/request.ts`: production trusts only `cf-connecting-ip`; fallback proxy headers require non-production or `TRUST_PROXY_HEADERS=true`.
- `src/server/authorization/schedule-privacy.ts` + schedules GET: leave reasons hidden from non-owner/manager roles; non-schedulers see only own requests.
- `src/middleware.ts` + `next.config.ts` + `src/app/layout.tsx`: per-request CSP nonce on `script-src` with `strict-dynamic`, `force-dynamic` layout for nonce injection; removed `script-src 'unsafe-inline'` (`style-src 'unsafe-inline'` remains due to React inline styles). Local production runtime spot-check confirmed matching nonces for `/`, `/legal/terms`, `/onboarding/owner`, `/reset-password`, `/platform-admin`.
- `src/modules/subscriptions/service.ts`: payment redemption checks `public.payments` before marker claim.
- Deleted duplicate untracked migration trees `migrations/` and `supabase/migrations/migrations/`; added `/skills/` to `.gitignore`.
- Tests added/updated: `tests/unit/security-audit-fixes.test.ts`, `tests/unit/rate-limit-fail-closed.test.ts`, `tests/unit/database-migrations.test.ts`. Final verification: typecheck pass, lint pass, vitest 124/124 across 19 files, build pass.
