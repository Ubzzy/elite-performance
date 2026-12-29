# Project status

As of 2026-12-27. The live site runs `ca4049f`. `main` is at `9a3ae07` (exercise measures), which waits for Vercel's daily deploy limit to reset. Branch `finish-left` holds the work below that isn't on `main` yet; it goes live only after review. Package version `0.1.0`; no tagged releases.

## Current milestone

**0.1.0, portfolio release candidate.** The product is feature-complete for a first release. The live deployment is connected to a hosted Supabase project, and demo mode still works without an account. Real accounts have been checked on the live site (see [Real-account checks](#real-account-checks)); the AI coach is off. CI is green (all jobs passed on `def3906`).

## Completed

- Onboarding (5 steps) and a deterministic plan generator: splits for 1–7 days, equipment and movement-limitation filtering with substitutes, session time budget, weekly sets per major muscle group (chest, back, side delts, biceps, triceps, quads, hamstrings, glutes) balanced into the range for the user's level where weekly time allows and kept under each group's maximum, priority muscles, six goals, plain-language rationale that names any group left short. Every exercise that needs equipment has a substitute that works without at least one item of it.
- Plan editor: reorder, swap, add and remove exercises; edit sets, reps, RIR and rest; move days; change session length (45/60/75/90 min) with a per-day preview and Undo, re-fitting the current plan instead of regenerating it; live duration and volume warnings; pause, resume and regenerate the program.
- Exercise measures: every exercise counts its sets in reps, seconds (per side where it applies), minutes or metres, the same in the plan, logger, summary, history, records, coach text, plan editor and export; stretches are 2 × 30 s per side; older plans show the hold without rewriting stored data.
- Workout logger additions: add an exercise mid-workout, swap the rest of an exercise after its first set, a plate calculator, and lifting weights in kg or lb per device.
- A set the database refuses no longer holds up the others: it stays on the device marked Not saved, isn't retried until changed, and a Fix banner corrects it (`finish-left`).
- Installable app with offline support: service worker, per-account read cache and version-checked replays of offline workout changes ([OFFLINE.md](OFFLINE.md)).
- Separate vitamin and mineral cards (vitamin D, B12, iron, magnesium, zinc, calcium, iodine, multivitamin) from Health Canada and NIH Office of Dietary Supplements pages (`finish-left`).
- Workout logger with prefilled progression suggestions, new sets starting at the plan's target RIR, a rest timer that can be paused and resumed, each exercise's best from earlier sessions, swaps, warm-ups, per-exercise notes, live personal-best feedback and offline-safe autosave; editing past workouts.
- Exercise library of 78 original entries with body diagrams, technique guides and common mistakes.
- Interactive muscle map (original SVG, 20 muscle groups, keyboard and screen-reader support) on its own page and as a dashboard module.
- Dashboard with nine modules that can be hidden and reordered; the default answers what to do today first (workout, readiness, nutrition), then the week, records and one insight.
- Weekly review: one screen for the week with a rule-based summary, muscle coverage, strength, nutrition and recovery, and suggestions for next week; plan changes only after approval, with undo.
- Progress: overview, body, strength, records, volume, nutrition and photos (photos need an account). Weekly session averages and "planned, not logged" days start at the user's first session or program start.
- Nutrition targets, quick add, from-a-label entry, saved meals, water, meal ideas, provenance badges (Verified · database, Verified · label, User-entered, Estimate) and food search over 252 foods from Health Canada's Canadian Nutrient File 2026 ([data/FOODS.md](data/FOODS.md)).
- Recovery check-in with readiness estimate, mobility routines, supplements with sourced information and an evidence grade per supplement.
- Coach: rule-based insights, weekly summary and answers, with citations from a hand-checked registry of 28 sources, and an evidence grade for each graded research topic; optional AI answers behind consent, caps, caching and citation validation.
- Supabase schema in 6 migrations, each with a rollback script, with RLS on every table; JSON export and account deletion. Migration 5 grants table privileges explicitly, since new Supabase projects no longer do. Migration 6 widens the set value check to 0–1000 so long holds and carries can be stored; it was applied to the hosted database on 2026-12-27 with the owner's approval.
- CI: production dependency vulnerability check, a secret scan of every commit (gitleaks), lint, typecheck, unit tests, build, database RLS tests, Playwright journeys (including a key journey from setup to dashboard), axe accessibility checks and a Content-Security-Policy check.
- Deployed to Vercel and connected to a hosted Supabase project (Free plan, ca-central-1, Postgres 17) with migrations 1–6 applied. Support for Supabase publishable and secret keys, with a guard that refuses a secret key in the public variable (`def3906`).

## In progress

- Branch `invite-ready`: password reset, consent, 18+ sign-up, terms and privacy pages, and a cookie-free visitor counter in place of the visit notice. No database change. Waiting for the owner's settings (email sender, support address) and go-ahead.

- Branch `finish-left`: refused-set handling and per-measure limits, vitamin and mineral cards, the dashboard muscle map on the same Monday-to-today week, a table view for the readiness trend, clearing expired AI answers, secret scanning, a Report-Only Content-Security-Policy and these docs. Waiting for review, then the owner's go-ahead.

## Outstanding issues

1. **Resolved in `50b8f8a`: accessibility test failure.** axe reported `label-content-name-mismatch` (serious) on 4 saved-meal buttons on `/app/nutrition` because their `aria-label` didn't contain the visible text. The `aria-label` was removed; the accessible name now starts with the visible text and ends with visually hidden text ", add to {slot}".
2. **Resolved in `50b8f8a`: mobile navigation test failure.** On the Pixel 7 profile, a list in the Nutrition page's main content intercepted taps on the tab bar's **Progress** link. Cause: single-column grids used an implicit track whose minimum width is `auto`, so wide content (the saved-meal row, macro bars) widened the page past the viewport and over the tab bar. Single-column grids now use a shrinkable track (`grid-cols-1`, i.e. `minmax(0, 1fr)`) and `<main>` has `min-w-0`, so that content scrolls inside its card. The same change fixed horizontal overflow on Nutrition at narrow widths.
3. **Connected and checked with real accounts:** a hosted Supabase project is linked to the deployment and migrations 1–5 are applied. A SQL check on the hosted database (in rolled-back transactions) confirmed that a profile row is created on sign-up, a second user can't see the first user's food entries or programs, a forged `user_id` is blocked, `anon` is blocked and `delete_my_account` works. Supabase's security advisor flagged two intended items only: `ai_cache` has no policies (service role only) and `delete_my_account` can be called by signed-in users. The checks from real browser sessions are listed under [Real-account checks](#real-account-checks). The AI coach is still off.
4. **Resolved in `d59d10d`: food dataset empty.** `src/lib/domain/nutrition/foods/foods.json` now holds 252 foods built from the Canadian Nutrient File 2026, and the food search e2e test runs and passes. Some popular items, such as Greek yogurt, aren't in CNF 2026 under a plain name; Quick add and From a label cover those.
5. **AI cost controls:** the budget check is not atomic across concurrent requests; the burst limiter is per server instance. A user's expired `ai_cache` rows are deleted when they get a new answer (`finish-left`); rows of people who stop using the coach stay until their account is deleted.
6. **Resolved on 2026-12-27: non-text contrast.** Text-field outlines now use a 3.5:1 token ([ACCESSIBILITY.md](ACCESSIBILITY.md)).
7. **Resolved: copy and labels.** The readiness card says "Four quick ratings". The dashboard's week card and its muscle map both cover this week, Monday to today (`finish-left`).
8. **Security headers:** a Content-Security-Policy is sent as Report-Only and allows inline scripts; an end-to-end test fails if the main pages trigger any report (it caught zod's `Function()` probe, now off). What enforcing it takes is in [SECURITY.md](SECURITY.md#content-security-policy). CI scans every commit for secrets (none found in 120 commits) and checks production dependencies with `npm audit`.
9. **Resolved in `d173144`: stale docs outside `docs/`.** `supabase/README.md` now lists all four migrations and their rollback scripts.
10. **Plan editor session length:** the plan doesn't store its own session length, so after saving a re-fitted plan the editor's over-time warnings use the profile's session length. Changing the length in the editor does not change the profile; the editor says so.
11. **Lighthouse** runs in the Screenshots workflow for the public pages only; performance isn't measured in CI.
12. **The database refuses a set:** handled on `finish-left` (see Completed). Before that, one refused value kept the whole batch retrying.

## Decisions

Recorded as ADRs in [decisions/](decisions/README.md): client-side DataStore ([0001](decisions/0001-client-side-datastore.md)), RLS as the authorization boundary ([0002](decisions/0002-rls-authorization-boundary.md)), curated exercise library ([0003](decisions/0003-curated-exercise-library.md)), RLS tests on vanilla Postgres ([0004](decisions/0004-rls-tests-on-vanilla-postgres.md)), AI provider abstraction and caps ([0005](decisions/0005-ai-provider-budget-cache.md)), verified citations ([0006](decisions/0006-verified-citation-registry.md)), offline-safe autosave ([0007](decisions/0007-offline-safe-autosave.md)), SVG muscle map and weighted activity ([0008](decisions/0008-svg-muscle-map-weighted-activity.md)), no third-party exercise media ([0009](decisions/0009-no-third-party-exercise-media.md)), Canadian Nutrient File ([0010](decisions/0010-canadian-nutrient-file.md)), CSS-only motion ([0011](decisions/0011-css-only-motion.md)), Cache Components ([0012](decisions/0012-cache-components-static-shells.md)).

## Next priorities

1. Test deleting an account that still has photos on the live site (see [Real-account checks](#real-account-checks)), using the post-deploy checklist in [DEPLOYMENT.md](DEPLOYMENT.md).
2. Optionally enable the AI coach with a provider-side spending limit, and test it with a real key.
3. Choose a licence.
4. Run Lighthouse and manual accessibility checks (screen readers, 200 % zoom, real phones); extend axe to the mobile profile and dialogs.
5. Enforce the Content-Security-Policy after a real-account check on the live site; atomic budget reservation in SQL.

## Testing status

Run on 2026-12-27 on branch `finish-left`, on the machine used to write these docs:

| Check                | Command               | Result                                                                                                                                                              |
| -------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests           | `npx vitest run`      | 74 files, 971 tests passed                                                                                                                                          |
| Database / RLS tests | `npm run test:db`     | 1 file, 142 tests passed, then the rollback round trip (every rollback newest first, then every migration again) succeeded (PostgreSQL 16, throwaway local cluster) |
| Typecheck            | `npx tsc --noEmit`    | No errors                                                                                                                                                           |
| Lint                 | `npx eslint .`        | No problems reported                                                                                                                                                |
| Production build     | `npx next build`      | Succeeded: 28 route entries, 26 static and 2 dynamic                                                                                                                |
| End-to-end and axe   | `npx playwright test` | Not run locally (no browser installed); see CI                                                                                                                      |

Latest CI results (GitHub Actions, read on 2026-12-27) on `934e23d`, branch `finish-left`: all four jobs passed (secret scan; audit, lint, typecheck, unit tests and build; database RLS tests; end-to-end). The Screenshots workflow passed on `3348526`, and `docs/screenshots/` was refreshed from it. Earlier job details, from `abd1021`, follow:

| Job                                       | Result                                                                                                                                                                                                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Audit, lint, typecheck, unit tests, build | Passed; `npm audit --omit=dev --audit-level=high` found 0 vulnerabilities                                                                                                                                                                     |
| Database RLS tests (PostgreSQL 16)        | Passed                                                                                                                                                                                                                                        |
| End-to-end tests (Playwright, demo mode)  | Passed on `abd1021`: 22 passed, 0 failed, 4 skipped (the food-search empty-state test now that the dataset is built, the mobile-only test on the desktop project, and screenshot capture on both projects). Axe checks passed on all 10 pages |

The end-to-end job failed on every run from the muscle-map and dashboard redesign commit (`f45a2aa`) until `50b8f8a` fixed the two failing tests. The separate `Screenshots` workflow passed on `db56640`; the screenshots in `docs/screenshots/` were refreshed from CI on `b4b4b55`, before the last two commits. Code coverage is not measured.

## Deployment status

- **Live site:** <https://elite-performance-ashy.vercel.app>, deployed on Vercel and connected to a hosted Supabase project. `/login` shows the real Sign in / Create account form; `/demo` still runs demo mode with synthetic data in the visitor's browser.
- **Not configured:** the AI coach (no provider key and no Supabase secret key are set; the secret key is only needed for the coach), so the coach uses its built-in rules. The **Confirm email** setting and the Auth redirect URLs haven't been confirmed.
- Steps to finish: [DEPLOYMENT.md](DEPLOYMENT.md).

## Real-account checks

Checked on the live site, in the hosted database and its logs:

- Sign-up and onboarding from the browser (2026-12-26).
- Logging a workout to the hosted database (2026-12-26).
- Isolation between two real accounts: the second sees none of the first account's data (2026-12-26).
- Progress photos: upload, viewing through a signed link, and deleting a single photo; the bucket is private (2026-12-27).
- Export from _Settings_: every table read returned 200 (2026-12-27). The downloaded file itself wasn't inspected.
- Account deletion from _Settings_: the account and its workouts, sets, plan and profile are gone (2026-12-27).

Not checked yet:

- Deleting an account that still has photos, on the hosted project (the deleted account had none; the database tests cover the storage cleanup rules).
- The **Confirm email** setting and the Auth redirect URLs. Supabase's built-in email sender only delivers to the project's team (2 emails an hour), so confirmation emails won't reach visitors unless **Confirm email** is off or a custom SMTP sender is set up. Magic-link sign-in stays hidden unless `NEXT_PUBLIC_AUTH_MAGIC_LINK=on`.
