# AGENTS.md — COAX V1 Persistent Project Instructions

## Project Overview
**COAX V1** is a multi-tenant Dental Clinic Management SaaS built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Supabase**, **Zod**, **Resend** (transactional email), and **Razorpay**, hosted on **Cloudflare Workers** (`@opennextjs/cloudflare`, `wrangler.jsonc`).

## Authoritative Documentation
- **Persistent Memory:** `PROJECT_MEMORY.md` (read relevant sections before starting work; update after significant changes)
- **Skills Index:** `docs/SKILLS_INDEX.md` (18 active workspace skills in `.agents/skills/` + archived packs in `skills/`)
- **Product & Architecture:** `COAX-V1-PRD.md`, `COAX-V1-ARCHITECTURE.md`, `COAX-V1-DATABASE.md`, `COAX-V1-API.md`
- **UI/UX Design System (Primary Source of Truth):** `docs/ui-ux/README.md` (files `01`–`21` + `docs/ui-ux/design-tokens.json`)
- **Figma File:** `https://www.figma.com/design/zGtU4cWTv7cX9ezlQlNp8S`

## Mandatory Engineering & Design Rules
1. **Workflow Gate:** Follow `Approved docs/ui-ux/ -> Figma Design -> Frontend Implementation (src/) -> Browser Visual & Performance QA`. Do not alter backend/database schemas during UI/UX tasks.
2. **Design Tokens:** Use centralized CSS custom properties (`--coax-primary: #0F766E`, `--clinic-primary`, `--coax-bg: #F8FAFC`) and `docs/ui-ux/design-tokens.json` — never hardcode ad-hoc colors or spacing.
3. **Clinical Safety & RBAC:** Keep `AllergyAlertBanner` pinned above patient tabs, hide `Clinical Visits` from Receptionists, enforce server-side RBAC on every non-public API route, and preserve zero clinical data access on `/platform-admin`.
4. **Accessibility & Performance:** Target WCAG 2.2 AA (contrast >= 4.5:1, 44px mobile targets, no color-only status badges), GPU-only animations (`transform`, `opacity`) respecting `prefers-reduced-motion`, and Core Web Vitals (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`).
5. **Reuse Existing Stack:** Extend `src/components/ui/`, `src/components/layouts/AdminShell.tsx`, and `src/components/shared/AllergyAlertBanner.tsx` without introducing unnecessary dependencies. Offline-first/PWA functionality is out of scope for V1.
6. **Cloudflare CLI:** This project has `wrangler.jsonc`, so use `npm run deploy` / `npm run preview` / `npm run cf-typegen` (Wrangler/OpenNext).

## Autonomous Development Rules
- Read `AGENTS.md` and the relevant sections of `PROJECT_MEMORY.md` before starting any task.
- Automatically select and read relevant skills from `.agents/skills/` (see `docs/SKILLS_INDEX.md`) before coding, debugging, reviewing, auditing, or designing.
- Understand existing code and git status before editing; preserve current architecture unless a change is explicitly required.
- Use browser and terminal tools when appropriate to verify UI behavior, responsive layouts, and interactions.
- Run appropriate checks after code changes: `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` (plus Playwright E2E when applicable).
- Update `PROJECT_MEMORY.md` after important architectural, schema, dependency, or status changes.
- Keep progress and completion reports grounded strictly in actual tool output — never claim unverified passes.
- **Ask for explicit approval before:** destructive file/git operations, database schema/migration changes, adding dependencies, or deploying to production.
