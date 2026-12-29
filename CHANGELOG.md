# Changelog

Milestones from the Git history. All commits so far are dated 2026-12-26. There are no tagged releases; the package version is `0.1.0`. Commit hashes refer to the current `main` history.

## [Unreleased]

### Added (ready for other people, 2026-12-29)

- Password reset by email: a "Forgot your password?" link, a `/reset` page that works in any browser, and other devices signed out after a reset. Needs a custom email sender in Supabase.
- Agreement before any health detail is stored, with the reason for each kind; accounts made earlier are asked once.
- Sign-up is for people 18 and older, with terms at `/terms` and a rewritten privacy page.
- Sign-ups remember the name of the link that brought them (`?from=`).
- App name, support address and wordmark in one file (`src/lib/brand.ts`).

### Changed (ready for other people)

- The visit notice to the owner's site is gone. A visitor counter without cookies replaces it on the live site.
- The landing page and the coach page no longer promise an AI coach, which is switched off.

### Added (workout and readability, 2026-12-27)

- Swap an exercise after its first set: logged sets stay on the exercise they were done on, and the sets left move to the new exercise right after it. Works offline through the sync queue.
- Logged a food to the wrong meal? The "Added" notice has buttons to move it to another meal, with Undo.
- Charts can be shown as tables with the same numbers (progress, volume and trend charts), for small screens and screen readers.
- Lifting weights in kg or lb, chosen in Settings on each device, separate from body weight, food and water. Weights are still stored in kg.
- Plate calculator on barbell sets: the plates per side under the weight field, the nearest loadable weights when the exact one can't be made, and the bar and plates on hand, remembered on the device.

### Added (install and offline, 2026-12-27)

- Installable app: manifest with PNG and maskable icons, iPhone icon, install offer in Settings and once on the dashboard after a finished workout (Share, then Add to Home Screen on iPhone).
- Service worker: pages and build files stored so the dashboard, plan and a workout open with no signal; offline page for anything else; never stores the coach API or Supabase responses; "Update available" notice that reloads only when tapped and waits until a workout is over.
- Signed-in reads kept per account on the device; offline workout changes replayed with a version check and a conditional update, so a newer change from another device is never overwritten (both versions shown to choose from); sign-out warns about unsynced changes. Details: docs/OFFLINE.md.

### Changed (redesign, 2026-12-27)

- New "Ember" brand: forward-E mark, ember accent, condensed Archivo display type with Inter for text, tonal surfaces instead of outlined cards, tighter radii.
- Light theme alongside the dark one; follows the device, with System, Light and Dark in Settings (stored on the device, no flash on load).
- Workout focus mode: no tab bar, tabs or demo strip while a workout runs; the current set fills the screen with large weight and reps fields and one Log button; logged sets and other exercises fold away; tips, notes and technique sit behind one line; discard moved out of the thumb zone.
- Dashboard hero draws today's session on the body figure; rest days lead with rest, the next session and a mobility routine; readiness, calories and protein share one row on phones.
- Landing page: one-line intro, one main button, real product screens.
- Exercise library filters (muscles, equipment, difficulty, fits my equipment) start closed on every screen behind one Filters button that shows how many are on.

### Added (redesign)

- Branded share image.
- docs/UX_AUDIT.md; brand section in docs/DESIGN_SYSTEM.md.

### Fixed

- The plan page no longer says the next workout is today on a rest day.
- The weekly review counts every notable record, and an unfinished workout is shown as not finished instead of missed.

### Added

- UX research notes ([docs/UX_RESEARCH.md](docs/UX_RESEARCH.md)).
- Weekly review screen with a rule-based summary, muscle coverage, strength, nutrition and recovery, and suggestions for next week; plan changes only after approval, with undo.

### Changed

- Phone navigation: Recovery replaces Coach in the bottom tab bar; Coach is a labelled link in the top bar.
- Faster set logging: hold-to-repeat steppers, select on focus, a starting weight for empty fields, and reps carried to the next set.
- Rest timer keeps a "Rest over" state with the next set and keeps the screen awake while resting where supported; toasts sit above it.
- Undo toasts last at least 10 s and pause on interaction; text-field outlines meet 3:1; recovery check-in starts unselected.
- Tab rows show when they scroll; library filters start closed on phones; the dashboard's Log link opens at Log food.
- One week definition everywhere (Monday to Sunday, compared with the same days of the week before); rolling windows are labelled "Last 7 days".
- Stricter rule for notable records.
- Shorter phone dashboard: readiness and nutrition side by side, a compact week card, records only when there are some, Customize below the content; stock layouts follow the new default.

### Documentation

- Architecture decision records 0001–0012, project status, design system (with measured contrast), accessibility review, UX review and quality gate; README, architecture, database, security, deployment, features and case study updated to match the code.
- Status, features, accessibility, UX review, quality gate and portfolio docs updated for `50b8f8a`, `d173144` and `b4b4b55`.
- README, status, features, architecture, security, deployment, quality gate, UX review, accessibility, ADR 0010 and case study updated for `d59d10d` and `abd1021`.
- README, status, features, architecture, database, security, deployment, quality gate and case study updated for `def3906` and the hosted Supabase connection.

## 0.1.0 (in progress, 2026-12-26)

### Hosted Supabase connection (2026-12-26)

- The Vercel deployment is connected to a hosted Supabase project (Free plan, ca-central-1, Postgres 17) with migrations 1–5 applied. `/login` shows the real Sign in / Create account form; `/demo` still works without an account.
- A SQL check on the hosted database, run in rolled-back transactions, confirmed: a profile row is created on sign-up, a second user can't see the first user's food entries or programs, a forged `user_id` is blocked, `anon` is blocked, and `delete_my_account` works. Supabase's security advisor flagged two intended items only (`ai_cache` has no policies; `delete_my_account` is callable by signed-in users).
- Not yet checked from the browser: sign-up, logging a workout, photo upload, export, two-account isolation and account deletion. The AI coach is still off.

### Supabase publishable and secret keys, explicit grants (`def3906`)

- Accepts `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`; the legacy anon and service_role variable names still work. A secret or service-role key in the public variable is refused, as is a publishable or anon key where the server needs elevated access (tested).
- Migration 5 (`20261226000005_explicit_grants.sql`, with a rollback script) grants table privileges explicitly, because Supabase projects created since mid-2026 no longer grant them automatically. The database test stub now matches that default, and the tests fail without the migration.
- Magic-link sign-in is hidden unless `NEXT_PUBLIC_AUTH_MAGIC_LINK=on`, since Supabase's built-in email sender only reaches the project's own team.
- CI and Screenshots workflows passed. Unit tests: 60 files, 833 tests; database tests: 141 plus the rollback round trip.

### Volume ranges, equipment swaps, session length, setup notes and dashboard defaults (`abd1021`)

- Plan generator balances weekly sets for eight muscle groups (chest, back, side delts, biceps, triceps, quads, hamstrings, glutes) into the range for the user's level where weekly time allows, and keeps every group under its maximum; the rationale names any group left short. Tests cover every level × 2–6 days × 45–90 min × goal with a full gym and with home dumbbells and a bench. Two documented exceptions to the minimum: not enough weekly time (for example intermediate or advanced on 2 days) and dumbbells and a bench at home (up to 2.5 sets short). Maximums always hold.
- Every exercise that needs equipment has a substitute that works without at least one item of its equipment (tested). Data fixes: doorframe row added as a substitute for the pull-up and lat pulldown; Prone Y-T raise lists traps as a primary muscle.
- Plan editor: "Session length" control (45/60/75/90 min) with a per-day preview and a "Fit sessions to N min" button with Undo. It re-fits the current plan, keeping swaps, moved days and custom sets, instead of regenerating, and does not change the profile's session length; a note says so. Known limitation: after saving, the editor's over-time warnings use the profile's session length because the plan doesn't store its own.
- Onboarding and profile fields say what each optional answer is used for (for example, body fat isn't used in calculations yet; the free-text limitation note isn't read by the plan; allergies filter meal ideas but not food search).
- Dashboard: new profiles and the demo show six modules by default (today's workout, readiness, weekly summary, nutrition, muscle map, insight); strength, the 6-week trend and hydration/supplements are hidden by default but available in Customize, and "Reset to default" restores that set. Existing stored profiles are not changed. The muscle map card heading is an `h2` like the others.
- Food entries label provenance explicitly: "Verified · database", "Verified · label", "User-entered", "Estimate"; nutrition targets read "Calculated estimate · not medical advice".
- Exercise library badge reads "In your plan".
- CI's first job is now "Audit, lint, typecheck, unit tests, build" and runs `npm audit --omit=dev --audit-level=high` (0 vulnerabilities found).
- New end-to-end test `tests/e2e/key-journey.spec.ts` (desktop): setup again skipping optional steps → new plan → log a set and finish → muscle map total sets and progress session count go up → quick-add food → dashboard calories ring shows +450.
- All three CI jobs passed; Playwright 22 passed, 0 failed, 4 skipped. Unit tests: 59 files, 830 tests.

### Food database from the Canadian Nutrient File 2026 (`d59d10d`)

- `foods.json` built from Health Canada's Canadian Nutrient File 2026 (Open Government Licence – Canada), downloaded from open.canada.ca on 2026-12-26: 252 common foods with calories, protein, carbs, fat and fibre per 100 g and the source's household measures; about 91 KB, loaded only when food search opens.
- The build script reads the 2026 column layout, uses gram measure weights as published and skips refuse and yield rows; a unit test covers the 2026 layout.
- Some popular items, such as Greek yogurt, aren't in CNF 2026 under a plain name; Quick add and From a label cover those.
- The food-search end-to-end test now runs and passes (it was skipped while the dataset was empty).

### Research and evidence grades (`b4b4b55`)

- Every evidence topic records the graded claim, a grade (strong, moderate, limited, conflicting or insufficient), the population, agreement between sources and limitations, with a statement that the grading is the project's own and not a formally validated system. Supplement regulation and exercise-library licensing are rules or licences and are not graded. `docs/RESEARCH_SOURCES.md` renders the grades.
- Supplement information cards show an "Evidence grade" block per supplement (vitamins use the vitamin D grade; "Other" is not graded).
- The AI coach's evidence context includes each note's grade, and the system prompt tells the model to match its confidence to the grade; the evidence block cap rose from 4,000 to 4,500 characters.
- Progress overview: sessions per week and "planned, not logged" calendar days start at the first session or program start, whichever is earlier; the hint says "since you started on {date}" when that applies.

### Workout logger, demo data and rollbacks (`d173144`)

- Rest timer can be paused and resumed; the logging e2e journey covers it.
- Each exercise card shows "Your best:" from earlier sessions (heaviest load, estimated 1RM, or reps for unloaded work; "no record yet" otherwise).
- New sets start at the plan's target RIR and added sets copy the last set's RIR; cardio and timed work have no RIR.
- Demo history no longer logs every last set below the RIR target, so the demo shows load and rep increases instead of "repeat" everywhere.
- Copy fix: "1 rep in reserve".
- Unit test: onboarding with every optional field skipped yields a valid plan and generic nutrition targets.
- A rollback script for every migration in `supabase/rollbacks/`, documented in `supabase/README.md` and `docs/DEPLOYMENT.md`; `npm run test:db` runs a round trip (every rollback newest first, then every migration again).

### Accessibility

- `50b8f8a` Nutrition no longer overflows horizontally on narrow screens: single-column grids across the app use a shrinkable track (`grid-cols-1`, i.e. `minmax(0, 1fr)`) and `<main>` has `min-w-0`, so wide content (the saved-meal row, macro bars) scrolls inside its card. This also fixed the mobile navigation e2e test, where a list in the main content intercepted taps on the bottom tab bar. Saved-meal quick-add buttons no longer have an `aria-label`; their accessible name starts with the visible text and ends with visually hidden text ", add to {slot}", which fixed the `label-content-name-mismatch` failure. All CI jobs passed, with axe passing on all 10 pages.
- `db56640` Fixes for axe findings: logo links take their name from visible text; secondary text colour raised to at least 4.5:1 on all surfaces; no focusable chart surface inside an `aria-hidden` container; food search references its results list only when it exists; main content isolated so it can't sit above the mobile tab bar. CI still reported one axe failure (`/app/nutrition`) and a failing mobile navigation test after this commit; both were fixed in `50b8f8a`.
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
