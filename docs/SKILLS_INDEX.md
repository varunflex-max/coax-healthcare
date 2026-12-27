# COAX V1 — Central Skills Index

This index maps every **active workspace skill** (`.agents/skills/`), **relevant global skill/plugin**, and **archived pack** (`skills/`) so future sessions activate the right skill without blowing up Antigravity's context budget.

---

## 1. Active Workspace Skills (`.agents/skills/` — 18 Skills)

Antigravity natively discovers these automatically via `.agents/skills/<name>/SKILL.md` (highest precedence: workspace scope).

| Skill | Category | When to Activate | Location |
|---|---|---|---|
| `03-nextjs` | Coding | Next.js 15 App Router patterns, server/client boundaries, routing, metadata, caching, Cloudflare OpenNext compatibility | `.agents/skills/03-nextjs/SKILL.md` |
| `frontend-ui-engineering` | UI/UX & Coding | Building or modifying UI pages/components, responsive layouts, accessible state handling, avoiding generic AI aesthetics | `.agents/skills/frontend-ui-engineering/SKILL.md` |
| `apple-design` | Design & UI/UX | Reviewing or improving visual polish, HIG clarity, typography, spacing, dark mode, or selective glass treatments (pre-existing) | `.agents/skills/apple-design/SKILL.md` |
| `figma-designer` | Design | Creating, editing, or reviewing Figma screens, variables, text styles, auto layout, or components via Figma MCP | `.agents/skills/figma-designer/SKILL.md` |
| `landing-page-design` | Design & UI/UX | Structuring or styling marketing/landing pages (`/` and `/site/[slug]`); COAX design tokens always take precedence | `.agents/skills/landing-page-design/SKILL.md` |
| `50-motion-accessibility` | Animation & A11y | Motion reduced-motion handling, sensible durations, focus behavior, non-motion alternatives | `.agents/skills/50-motion-accessibility/SKILL.md` |
| `51-animation-performance` | Animation & Perf | GPU-only transforms/opacity, composite properties, preventing jank and dropped frames | `.agents/skills/51-animation-performance/SKILL.md` |
| `accessibility` | Testing & A11y | WCAG 2.2 AA audits, contrast, keyboard navigation, ARIA, screen reader checks | `.agents/skills/accessibility/SKILL.md` |
| `core-web-vitals` | Performance | Diagnosing and optimizing LCP, INP, CLS using lab/field evidence | `.agents/skills/core-web-vitals/SKILL.md` |
| `web-quality-audit` | Testing & QA | Comprehensive audit covering performance, accessibility, SEO, and best practices | `.agents/skills/web-quality-audit/SKILL.md` |
| `browser-testing-with-devtools` | Testing & Debugging | Verifying live UI behavior, responsive layouts, console errors, and network requests in browser | `.agents/skills/browser-testing-with-devtools/SKILL.md` |
| `test-driven-development` | Testing | Red-green-refactor loop for bug fixes and new logic | `.agents/skills/test-driven-development/SKILL.md` |
| `debugging-and-error-recovery` | Debugging | Systematic root-cause triage when tests, builds, or runtime flows fail | `.agents/skills/debugging-and-error-recovery/SKILL.md` |
| `code-review-and-quality` | Coding & Review | Multi-axis review (correctness, readability, architecture, security, performance) before finishing changes | `.agents/skills/code-review-and-quality/SKILL.md` |
| `security-and-hardening` | Security | Auth, RBAC, RLS, input validation, OWASP Top Ten, headers/CSP, PHI privacy checks | `.agents/skills/security-and-hardening/SKILL.md` |
| `supabase` | Database & Backend | Supabase Auth, SSR (`@supabase/ssr`), Storage, Realtime, Edge Functions, RLS (pre-existing, locked in `skills-lock.json`) | `.agents/skills/supabase/SKILL.md` |
| `supabase-postgres-best-practices` | Database & Backend | Postgres schemas, migrations, indexes, RLS policies, triggers, query tuning (pre-existing, locked in `skills-lock.json`) | `.agents/skills/supabase-postgres-best-practices/SKILL.md` |
| `ponytail` | Coding Discipline | Minimal, simplest-solution changes without bloat or over-engineering (pre-existing) | `.agents/skills/ponytail/SKILL.md` |

---

## 2. Relevant Global Skills & Plugins (Already Installed)

- **Plugins (`~/.gemini/config/plugins/`):** `cloudflare`, `figma`, `ponytail`, `stripe`, `supabase`
  - Key Cloudflare skills: `workers-best-practices`, `workers-profiling`, `web-perf`, `wrangler`
  - Key Figma skills: `figma-use`, `figma-create-new-file`, `figma-generate-design`, `figma-generate-library`
- **Global skills (`~/.agents/skills/`):** `ui-ux-pro-max`, `design`, `design-system`, `brand`, `banner-design`, `slides`, `humanizer`, `impeccable`, `diagram-design`, `archify`, `archify-pr`, `project-graveyard`, `reverse-engineer-anything`, plus 23 `expo-*`/`eas-*` skills (mobile — not needed for COAX V1 web).
- **Global agency agents (`~/.gemini/config/skills/`):** 284 converted `agency-*` role skills (already installed globally; NOT duplicated into workspace).

---

## 3. Attached `skills/` Archive Audit (On-Demand Reference Only)

The `skills/` folder at the repository root contains raw cloned repositories, scripts, and unrelated tools. **Do NOT bulk-copy these into `.agents/skills/`** (it would overflow Antigravity's customization context budget). Read individual files on demand only when a task specifically needs them.

| Folder | `SKILL.md` Count | Category | Status / Action |
|---|---:|---|---|
| `agent-skills-main/` | 26 | Coding, Debugging, Review, Security, Testing | **Curated 6 installed** into `.agents/skills/`. Others available on demand (`api-and-interface-design`, `ci-cd-and-automation`, `documentation-and-adrs`, `observability-and-instrumentation`, etc.). |
| `web-quality-skills-main/` | 6 | QA, A11y, Perf, SEO | **Curated 3 installed** (`accessibility`, `core-web-vitals`, `web-quality-audit`). Remaining 3 (`best-practices`, `performance`, `seo`) available on demand. |
| `frontend-ai-skills-main/` | 70 | Frontend, UI/UX, Motion, Testing | **Curated 3 installed** (`03-nextjs`, `50-motion-accessibility`, `51-animation-performance`). Remaining 67 (e.g., `02-react`, `04-typescript`, `06-css`, `25-framer-motion`, `37-micro-interactions`, `55-frontend-testing`, `67-figma-to-code`) available on demand. |
| `ai-design-skills-main/` | 2 | Design & Figma | **Both installed** (`figma-designer`, `landing-page-design`). |
| `agency-agents/` | 283 | Multi-domain agent personas | **Duplicate of global install** (`~/.gemini/config/skills/`). Archive only. |
| `ponytail-main/` | 14 (7 unique, 2× dup) | Coding discipline | **Already installed** (`.agents/skills/ponytail/` + global plugin). Archive only. |
| `ui-ux-pro-max-skill-main/` | 13 (7 unique, 2× dup) | UI/UX & Design | **Already installed globally** (`~/.agents/skills/`). Archive only. |
| `qaskills-main/` | 453 | Testing & QA | Archive only. Reference `packs/qa-essentials/skills/` (`playwright-e2e`, `playwright-api`, `api-testing-rest`, `k6-performance`) or `seed-skills/a11y-automation-axe/` on demand. |
| `DevOps-Security-Agent-Skills-main/` | 163 | DevOps, Security, Compliance | Archive only. Reference HIPAA/GDPR/SOC2/audit logging skills on demand. |
| `devops-skills-main/` | 88 | DevOps, CI/CD, Observability | Archive only. Reference on demand. |
| `agent-rules-books-main/` | 14 | Software architecture books | Archive only. Reference `clean-architecture`, `domain-driven-design`, `refactoring` on demand. |
| `100x-engineer-skill-main/` | 30 (15 unique, 2× dup) | Workflow orchestration | Skipped (workflow-heavy, duplicated in `plugins/100x/skills/`). |
| `n8n-as-code-main/` | 6 (1 unique, 6× dup) | n8n automation | Irrelevant to COAX V1. Skipped. |
| `Vibe-Skills-main/` | 258 | Mixed / Bio / Codex-style | Archive only; mostly irrelevant to COAX V1. |
| `skillspector/` | 34 (1 real + 33 test fixtures) | Skill security auditing | **Do NOT install fixtures.** Contains intentional malicious/poisoned test fixtures under `tests/fixtures/`. |
| `supabase/` | 24 (internal studio skills) | Full Supabase monorepo clone | Internal Supabase Studio skills; not relevant to COAX V1. Use `.agents/skills/supabase/` instead. |
| `assistant-ui/` | 10 (internal repo skills) | Chat UI library | Unrelated repo. Archive only. |
| `ai-engineering-field-guide-main/`, `AI-Skills-main/`, `awesome-ai-engineering-master/`, `awesome-ux-skills-main/`, `puck/`, `saasfy/`, `sherlock/` | 0 | Reference docs / unrelated repos | Not native Antigravity skills. Archive only. |
| `.venv/`, `~`, `*.lnk`, `*.ps1`, `*.txt` | 0 | Stray environment/shortcuts/scripts | Non-project artifacts in `skills/`. Safe to ignore (or remove outside repo if user chooses). |

---

## 4. Compatibility Notes

- **Native Antigravity format:** `skills/<name>/SKILL.md` inside `.agents/skills/` with YAML frontmatter (`name`, `description`).
- **Rule files:** `AGENTS.md` (and/or `GEMINI.md`), capped at 24 KB per file, always active for directory scope.
- **Duplicate detection:** `ponytail` exists in both `.agents/skills/ponytail/` and global plugin `ponytail`; workspace copy wins by precedence. `supabase` and `supabase-postgres-best-practices` exist in both `.agents/skills/` and global plugin `supabase`; workspace copy wins by precedence.
- **Security note:** Never register `skills/` root via `skills.json` because `skillspector/tests/fixtures/` holds malicious test fixture `SKILL.md` files and unrelated packs would exceed the context budget.
