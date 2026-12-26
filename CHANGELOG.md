# Changelog

Milestones from the Git history. All commits so far are dated 2026-12-26. There are no tagged releases; the package version is `0.1.0`. Commit hashes refer to the current `main` history.

## [Unreleased]

### Documentation
- Architecture decision records 0001–0012, project status, design system (with measured contrast), accessibility review, UX review and quality gate; README, architecture, database, security, deployment, features and case study updated to match the code.

## 0.1.0 (in progress, 2026-12-26)

### Accessibility
- `db56640` Fixes for axe findings: logo links take their name from visible text; secondary text colour raised to at least 4.5:1 on all surfaces; no focusable chart surface inside an `aria-hidden` container; food search references its results list only when it exists; main content isolated so it can't sit above the mobile tab bar. CI still reports one axe failure (`/app/nutrition`) and a failing mobile navigation test; see [docs/STATUS.md](docs/STATUS.md).
- `418c752` Automated axe-core checks (WCAG 2.x A/AA tags) on the landing page and nine app screens.
- `83fa2a7` Mobile e2e test targets the main navigation explicitly.

### Database
- `bba8639` Migration 4 renamed to describe its contents (`20261226000004_profile_program_extensions.sql`).

### Plan editing, history edits, research and food search (`6848670`)
- Plan editor: reorder, swap, add and remove exercises; edit sets, reps, RIR and rest; move days; live duration and volume warnings; pause, resume and restart programs.
- Edit past workouts (sets, notes, start time and duration); per-exercise notes in the logger.
- Research source registry (28 sources) with a generated `docs/RESEARCH_SOURCES.md`, and evidence notes.
- Coach retrieval with verified citations only: unknown source ids and model-written links are stripped.
- Food search with a portion picker and provenance badges (Database / Label / Estimate / User); Canadian Nutrient File build script in place, dataset build pending.

### Data model extensions (`ccf5fd2`)
- New goals (strength, general fitness) with matching plan and nutrition logic.
- Priority muscles that add bounded extra weekly volume.
- Program pause and customization flags; `DataStore.updateProgram`.
- Per-exercise session notes, hip measurement, food-entry provenance.
- Caffeine and vitamin/mineral supplement information.
- Migration 4 with constraints; database tests grew to 141.

### Muscle map, dashboard redesign and analytics (`f45a2aa`)
- Original SVG front/back anatomy with 20 selectable muscle groups, keyboard and screen-reader support, activity levels from completed sets (primary 1, secondary 0.5), detail panel and under-trained suggestions; dashboard card.
- Dashboard: hero row, weekly summary with week-over-week deltas, reorderable and hideable modules saved to the profile.
- Exercise library: in-plan section, filters, deep links, muscle diagrams, difficulty and common mistakes for all 78 exercises.
- Workout logger: sticky progress bar, current-set focus, live personal-best feedback, per-muscle session summary.
- Progress: records timeline, previous-period overlays, sessions-per-week chart. Nutrition: weekly calorie and protein trends, macro breakdown.

### Dashboard ordering (`e1eb683`)
- `profiles.dashboard_order` (migration 3); new `weekly_summary` and `muscle_map` modules; optional exercise difficulty and common-mistakes fields.

### Screenshots and polish
- `f4abcb0` Screenshots captured from the running app in demo mode (these predate the redesign).
- `db328c4` Baseline security headers; byte-accurate body limit on the coach route; unsynced workout queue cleared on sign-out; consistent AI cost defaults; UI polish; first full documentation set.
- `c4943df` Screenshots workflow publishing to the `ci-screenshots` branch.
- `cee325a`, `22a286c` End-to-end test fixes (wait for recovery data; strict nutrition locator).

### Product features (`de861a4`)
- Training plan with coverage chart and regeneration, exercise library, workout history.
- Workout logger: previous performance, double-progression suggestions, rest timer, substitutions, offline-safe autosave queue with idempotent upserts, PR summary.
- Dashboard with customizable modules and rule-based insights; progress (body metrics, strength, volume, photos); nutrition targets and logging; recovery check-in with readiness; supplements; five-step onboarding; settings with export and account deletion.
- AI coach route with bearer-token auth, consent check, provider abstraction, per-user and global budget caps, caching, safety screen and rule-based fallback.
- Playwright end-to-end tests for demo journeys.

### CI (`a5bf05f`)
- GitHub Actions workflow for lint, typecheck, unit tests, build and database tests.

### Demo data (`3a79132`)
- Demo seed with six weeks of synthetic history, and schedule helpers.

### Foundation (`08262ea`)
- Dark design system, UI components, responsive shell with sidebar and mobile tab bar.
- `DataStore` contract with `LocalDataStore` and `SupabaseDataStore`.
- Migrations: 13 tables, check constraints, RLS on every table, private photo bucket, account-deletion function; RLS tests against local PostgreSQL with a Supabase stub.
- Training domain: 78-exercise library, plan generator, weekly volume, substitutions, double progression, plateau and deload heuristics, personal records.
- Nutrition targets (Mifflin–St Jeor), meal ideas, readiness scoring, mobility routines, supplement information.

### Scaffold (`be74fc2`)
- Next.js 16 app with TypeScript, Tailwind CSS, Vitest and shared domain types.
