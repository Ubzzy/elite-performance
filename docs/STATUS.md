# Project status

As of 2026-12-26, commit `db56640` on `main`. Package version `0.1.0`; no tagged releases.

## Current milestone

**0.1.0, portfolio release candidate.** The product is feature-complete for a first release in demo mode and is live as a demo. It is not release-ready: the CI end-to-end job is failing, the database and AI coach are not connected in production, and the food dataset is not built.

## Completed

- Onboarding (5 steps) and a deterministic plan generator: splits for 1–7 days, equipment and movement-limitation filtering with substitutes, session time budget, weekly volume balancing, priority muscles, six goals, plain-language rationale.
- Plan editor: reorder, swap, add and remove exercises; edit sets, reps, RIR and rest; move days; live duration and volume warnings; pause, resume and regenerate the program.
- Workout logger with prefilled progression suggestions, rest timer, swaps, warm-ups, per-exercise notes, live personal-best feedback and offline-safe autosave; editing past workouts.
- Exercise library of 78 original entries with body diagrams, technique guides and common mistakes.
- Interactive muscle map (original SVG, 20 muscle groups, keyboard and screen-reader support) on its own page and as a dashboard module.
- Dashboard with nine modules that can be hidden and reordered.
- Progress: overview, body, strength, records, volume, nutrition and photos (photos need an account).
- Nutrition targets, quick add, from-a-label entry, saved meals, water, meal ideas, provenance badges and a food search UI.
- Recovery check-in with readiness estimate, mobility routines, supplements with sourced information.
- Coach: rule-based insights, weekly summary and answers, with citations from a hand-checked registry of 28 sources; optional AI answers behind consent, caps, caching and citation validation.
- Supabase schema in 4 migrations with RLS on every table; JSON export and account deletion.
- CI: lint, typecheck, unit tests, build, database RLS tests, Playwright journeys and axe accessibility checks.
- Deployed to Vercel in demo mode.

## In progress

- Making the CI end-to-end job pass (two failing tests, below).
- Building the Canadian Nutrient File dataset: the build script and tests exist; the official download has not been run through it ([data/FOODS.md](data/FOODS.md)).

## Outstanding issues

1. **Accessibility test failure:** axe reports `label-content-name-mismatch` (serious) on 4 saved-meal buttons on `/app/nutrition`. Their `aria-label` ("Add {meal} to {slot}, … grams protein") doesn't contain the visible text ("{meal} {kcal} kcal · {g} g protein"): `src/components/nutrition/nutrition-view.tsx:536`.
2. **Mobile navigation test failure:** on the Pixel 7 profile, clicking the tab bar's **Progress** link after opening Nutrition times out because `<ul class="flex flex-col gap-3">` in the main content "intercepts pointer events" (`tests/e2e/mobile.spec.ts:9`). It has failed on every CI run since `f45a2aa`; adding `isolate` to `<main>` in `db56640` (`src/components/app/app-shell.tsx:76`) did not fix it. The tab bar is `fixed … z-30` (`src/components/app/mobile-nav.tsx:46`). Root cause not confirmed; it may also affect real phones.
3. **Not connected:** no Supabase project is linked to the deployment, so sign-up, accounts, photos and the AI coach are not live. The migrations have only run on vanilla PostgreSQL with a stub ([ADR 0004](decisions/0004-rls-tests-on-vanilla-postgres.md)).
4. **Food dataset empty:** `src/lib/domain/nutrition/foods/foods.json` has `"status": "empty"` and no foods; search shows an empty state and its e2e test is skipped.
5. **AI cost controls:** the budget check is not atomic across concurrent requests; the burst limiter is per server instance; expired `ai_cache` rows are never purged.
6. **Non-text contrast:** text-field boundaries are 1.08–1.31:1 against cards ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#measured-contrast)).
7. **Copy and labels:** the readiness card says "Four quick sliders" but the form uses segmented buttons (`src/components/dashboard/readiness-card.tsx:90`). The dashboard's "This week" card covers the last 7 days (`src/components/dashboard/weekly-stats.ts:37`), while the muscle map's "This week" runs Monday to today (`src/lib/domain/training/muscle-activity.ts`, `rangeFor`).
8. **No Content-Security-Policy** (baseline security headers only), no service worker, no dependency or secret scanning in CI.
9. **Stale docs outside `docs/`:** `supabase/README.md` lists only migrations 1 and 2.

## Decisions

Recorded as ADRs in [decisions/](decisions/README.md): client-side DataStore ([0001](decisions/0001-client-side-datastore.md)), RLS as the authorization boundary ([0002](decisions/0002-rls-authorization-boundary.md)), curated exercise library ([0003](decisions/0003-curated-exercise-library.md)), RLS tests on vanilla Postgres ([0004](decisions/0004-rls-tests-on-vanilla-postgres.md)), AI provider abstraction and caps ([0005](decisions/0005-ai-provider-budget-cache.md)), verified citations ([0006](decisions/0006-verified-citation-registry.md)), offline-safe autosave ([0007](decisions/0007-offline-safe-autosave.md)), SVG muscle map and weighted activity ([0008](decisions/0008-svg-muscle-map-weighted-activity.md)), no third-party exercise media ([0009](decisions/0009-no-third-party-exercise-media.md)), Canadian Nutrient File ([0010](decisions/0010-canadian-nutrient-file.md)), CSS-only motion ([0011](decisions/0011-css-only-motion.md)), Cache Components ([0012](decisions/0012-cache-components-static-shells.md)).

## Next priorities

1. Fix issues 1 and 2 and get the CI `e2e` job green.
2. Create the Supabase project, apply the four migrations, set the environment variables in Vercel and run the post-deploy checklist in [DEPLOYMENT.md](DEPLOYMENT.md), including the two-account RLS check.
3. Download the Canadian Nutrient File and build the food dataset.
4. Optionally enable the AI coach with a provider-side spending limit.
5. Run Lighthouse and manual accessibility checks (screen readers, 200 % zoom, real phones); extend axe to the mobile profile and dialogs.
6. Atomic budget reservation in SQL, scheduled `ai_cache` cleanup, a nonce-based CSP.

## Testing status

Run on 2026-12-26 on the machine used to write these docs:

| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `npx vitest run` | 57 files, 785 tests passed (4.94 s) |
| Database / RLS tests | `npm run test:db` | 1 file, 141 tests passed (PostgreSQL 16, throwaway local cluster) |
| Typecheck | `npx tsc --noEmit` | No errors |
| Lint | `npx eslint .` | No problems reported |
| Production build | `npx next build` | Succeeded: 23 route entries, 21 static and 2 dynamic |
| End-to-end and axe | `npx playwright test` | Not run locally (no browser installed); see CI |

Latest CI run (GitHub Actions run 51919474164 on `db56640`, read on 2026-12-26):

| Job | Result |
| --- | --- |
| Lint, typecheck, unit tests, build | Passed |
| Database RLS tests (PostgreSQL 16) | Passed |
| End-to-end tests (Playwright, demo mode) | **Failed**: 19 passed, 2 failed (`/app/nutrition` axe check; mobile navigation), 4 skipped (food search with an empty dataset; the mobile-only test on the desktop project; screenshot capture on both projects) |

The last fully green CI run was before the muscle-map and dashboard redesign commit (`f45a2aa`). The separate `Screenshots` workflow passed on `db56640`. Code coverage is not measured.

## Deployment status

- **Live demo:** <https://elite-performance-ashy.vercel.app>, deployed on Vercel in **demo mode only** (synthetic data in the visitor's browser). The URL could not be reached from the machine these docs were written on, so availability was not re-checked today.
- **Not configured:** Supabase (accounts, sync, photos) and the AI coach. Until then, sign-in is disabled on the deployment and the coach uses its built-in rules.
- Steps to finish: [DEPLOYMENT.md](DEPLOYMENT.md).
