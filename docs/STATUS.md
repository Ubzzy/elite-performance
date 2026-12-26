# Project status

As of 2026-12-26, commit `b4b4b55` on `main`. Package version `0.1.0`; no tagged releases.

## Current milestone

**0.1.0, portfolio release candidate.** The product is feature-complete for a first release in demo mode and is live as a demo. It is not release-ready: the database and AI coach are not connected in production, and the food dataset is not built. CI is green again (all jobs passed on `50b8f8a` and `d173144`).

## Completed

- Onboarding (5 steps) and a deterministic plan generator: splits for 1–7 days, equipment and movement-limitation filtering with substitutes, session time budget, weekly volume balancing, priority muscles, six goals, plain-language rationale.
- Plan editor: reorder, swap, add and remove exercises; edit sets, reps, RIR and rest; move days; live duration and volume warnings; pause, resume and regenerate the program.
- Workout logger with prefilled progression suggestions, new sets starting at the plan's target RIR, a rest timer that can be paused and resumed, each exercise's best from earlier sessions, swaps, warm-ups, per-exercise notes, live personal-best feedback and offline-safe autosave; editing past workouts.
- Exercise library of 78 original entries with body diagrams, technique guides and common mistakes.
- Interactive muscle map (original SVG, 20 muscle groups, keyboard and screen-reader support) on its own page and as a dashboard module.
- Dashboard with nine modules that can be hidden and reordered.
- Progress: overview, body, strength, records, volume, nutrition and photos (photos need an account). Weekly session averages and "planned, not logged" days start at the user's first session or program start.
- Nutrition targets, quick add, from-a-label entry, saved meals, water, meal ideas, provenance badges and a food search UI.
- Recovery check-in with readiness estimate, mobility routines, supplements with sourced information and an evidence grade per supplement.
- Coach: rule-based insights, weekly summary and answers, with citations from a hand-checked registry of 28 sources, and an evidence grade for each graded research topic; optional AI answers behind consent, caps, caching and citation validation.
- Supabase schema in 4 migrations, each with a rollback script, with RLS on every table; JSON export and account deletion.
- CI: lint, typecheck, unit tests, build, database RLS tests, Playwright journeys and axe accessibility checks.
- Deployed to Vercel in demo mode.

## In progress

- Building the Canadian Nutrient File dataset: the build script and tests exist; the official download has not been run through it ([data/FOODS.md](data/FOODS.md)).

## Outstanding issues

1. **Resolved in `50b8f8a`: accessibility test failure.** axe reported `label-content-name-mismatch` (serious) on 4 saved-meal buttons on `/app/nutrition` because their `aria-label` didn't contain the visible text. The `aria-label` was removed; the accessible name now starts with the visible text and ends with visually hidden text ", add to {slot}".
2. **Resolved in `50b8f8a`: mobile navigation test failure.** On the Pixel 7 profile, a list in the Nutrition page's main content intercepted taps on the tab bar's **Progress** link. Cause: single-column grids used an implicit track whose minimum width is `auto`, so wide content (the saved-meal row, macro bars) widened the page past the viewport and over the tab bar. Single-column grids now use a shrinkable track (`grid-cols-1`, i.e. `minmax(0, 1fr)`) and `<main>` has `min-w-0`, so that content scrolls inside its card. The same change fixed horizontal overflow on Nutrition at narrow widths.
3. **Not connected:** no Supabase project is linked to the deployment, so sign-up, accounts, photos and the AI coach are not live. The migrations have only run on vanilla PostgreSQL with a stub ([ADR 0004](decisions/0004-rls-tests-on-vanilla-postgres.md)).
4. **Food dataset empty:** `src/lib/domain/nutrition/foods/foods.json` has `"status": "empty"` and no foods; search shows an empty state and its e2e test is skipped.
5. **AI cost controls:** the budget check is not atomic across concurrent requests; the burst limiter is per server instance; expired `ai_cache` rows are never purged.
6. **Non-text contrast:** text-field boundaries are 1.08–1.31:1 against cards ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#measured-contrast)).
7. **Copy and labels:** the readiness card says "Four quick sliders" but the form uses segmented buttons (`src/components/dashboard/readiness-card.tsx:90`). The dashboard's "This week" card covers the last 7 days (`src/components/dashboard/weekly-stats.ts:37`), while the muscle map's "This week" runs Monday to today (`src/lib/domain/training/muscle-activity.ts`, `rangeFor`).
8. **No Content-Security-Policy** (baseline security headers only), no service worker, no dependency or secret scanning in CI.
9. **Resolved in `d173144`: stale docs outside `docs/`.** `supabase/README.md` now lists all four migrations and their rollback scripts.

## Decisions

Recorded as ADRs in [decisions/](decisions/README.md): client-side DataStore ([0001](decisions/0001-client-side-datastore.md)), RLS as the authorization boundary ([0002](decisions/0002-rls-authorization-boundary.md)), curated exercise library ([0003](decisions/0003-curated-exercise-library.md)), RLS tests on vanilla Postgres ([0004](decisions/0004-rls-tests-on-vanilla-postgres.md)), AI provider abstraction and caps ([0005](decisions/0005-ai-provider-budget-cache.md)), verified citations ([0006](decisions/0006-verified-citation-registry.md)), offline-safe autosave ([0007](decisions/0007-offline-safe-autosave.md)), SVG muscle map and weighted activity ([0008](decisions/0008-svg-muscle-map-weighted-activity.md)), no third-party exercise media ([0009](decisions/0009-no-third-party-exercise-media.md)), Canadian Nutrient File ([0010](decisions/0010-canadian-nutrient-file.md)), CSS-only motion ([0011](decisions/0011-css-only-motion.md)), Cache Components ([0012](decisions/0012-cache-components-static-shells.md)).

## Next priorities

1. Create the Supabase project, apply the four migrations, set the environment variables in Vercel and run the post-deploy checklist in [DEPLOYMENT.md](DEPLOYMENT.md), including the two-account RLS check.
2. Download the Canadian Nutrient File and build the food dataset.
3. Optionally enable the AI coach with a provider-side spending limit.
4. Run Lighthouse and manual accessibility checks (screen readers, 200 % zoom, real phones); extend axe to the mobile profile and dialogs.
5. Atomic budget reservation in SQL, scheduled `ai_cache` cleanup, a nonce-based CSP.

## Testing status

Run on 2026-12-26 on the machine used to write these docs:

| Check                | Command               | Result                                                                                                                                                              |
| -------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests           | `npx vitest run`      | 58 files, 797 tests passed                                                                                                                                          |
| Database / RLS tests | `npm run test:db`     | 1 file, 141 tests passed, then the rollback round trip (every rollback newest first, then every migration again) succeeded (PostgreSQL 16, throwaway local cluster) |
| Typecheck            | `npx tsc --noEmit`    | No errors                                                                                                                                                           |
| Lint                 | `npx eslint .`        | No problems reported                                                                                                                                                |
| Production build     | `npx next build`      | Succeeded: 23 route entries, 21 static and 2 dynamic                                                                                                                |
| End-to-end and axe   | `npx playwright test` | Not run locally (no browser installed); see CI                                                                                                                      |

Latest CI results (GitHub Actions, read on 2026-12-26). All three jobs passed on `50b8f8a` and on `d173144`:

| Job                                      | Result                                                |
| ---------------------------------------- | ----------------------------------------------------- |
| Lint, typecheck, unit tests, build       | Passed                                                |
| Database RLS tests (PostgreSQL 16)       | Passed                                                |
| End-to-end tests (Playwright, demo mode) | Passed on `b4b4b55`: 21 passed, 0 failed, 4 skipped (food search with an empty dataset, the mobile-only test on the desktop project, and screenshot capture on both projects). Axe checks passed on all 10 pages |

The end-to-end job failed on every run from the muscle-map and dashboard redesign commit (`f45a2aa`) until `50b8f8a` fixed the two failing tests. The separate `Screenshots` workflow passed on `db56640`. Code coverage is not measured.

## Deployment status

- **Live demo:** <https://elite-performance-ashy.vercel.app>, deployed on Vercel in **demo mode only** (synthetic data in the visitor's browser). The URL could not be reached from the machine these docs were written on, so availability was not re-checked today.
- **Not configured:** Supabase (accounts, sync, photos) and the AI coach. Until then, sign-in is disabled on the deployment and the coach uses its built-in rules.
- Steps to finish: [DEPLOYMENT.md](DEPLOYMENT.md).
