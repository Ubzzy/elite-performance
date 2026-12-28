# ELITE PERFORMANCE: case study

## 1. Project summary

ELITE PERFORMANCE is a web app for people who train on their own and want one place for their plan, workout log, nutrition and recovery. It generates and lets users edit a weekly training plan, logs workouts with progression suggestions, maps the week's training onto an interactive body diagram, estimates nutrition targets, scores daily readiness, and offers a coach that works without AI, cites only hand-checked research, and can optionally use an AI model. It is a solo portfolio project built with Next.js 16, TypeScript and Supabase.

**Honest status (2026-12-26):** live at <https://elite-performance-ashy.vercel.app> and connected to a hosted Supabase project; demo mode keeps synthetic data in the visitor's browser. Sign-up, workout logging, progress photos, data export and account deletion were checked on the live site with real accounts. Deleting an account that still has photos hasn't been checked. AI answers are off. Food search uses 252 foods from Health Canada's Canadian Nutrient File 2026. All CI jobs passed on `3f61b59`. There are no users and no user testing. Details: [STATUS.md](STATUS.md).

## 2. Problem

Self-coached lifters typically split their training across a program from somewhere, a notes app or spreadsheet for logging, a calorie tracker, and nothing for recovery. Because the data is scattered, no tool can connect "this lift has stalled" with "sleep has been short and protein is low". Generic programs also ignore the equipment people have, how many days and minutes they can train, and movements they want to avoid. Fitness apps that add "AI coaching" often present unsourced claims with confident formatting.

## 3. Solution

- One data model (`src/lib/types.ts`) for profile, plan, sessions and sets, body metrics, food, supplements and recovery.
- A deterministic plan generator that respects equipment, limitations, schedule, session length and priority muscles, explains its choices, and can then be edited by hand.
- A fast logger that prefills from history and suggests the next load or rep target with double progression, and never loses a set to a bad connection.
- A muscle map that shows, from completed sets only, which muscles the week reached.
- Nutrition targets and readiness scores from documented formulas, always labelled as estimates; food entries labelled by where their numbers came from.
- A coach whose default answers are rules over the user's own data, citing a registry of sources checked by hand; an AI model can be added behind consent, caps, a cache and citation validation.
- Privacy built in: database row-level security, export and account deletion.

## 4. Key features (implemented)

- Onboarding and plan generation (1–7 training days, six goals, 78-exercise library written for the project, substitutions, time budget, weekly sets per major muscle group balanced into the range for the user's level where time allows, priority muscles, rationale).
- Plan editor: reorder, swap, add and remove exercises, edit prescriptions, move days, change session length by re-fitting the current plan, with live duration and volume warnings; pause and resume.
- Workout logger with rest timer, swaps, warm-ups, per-exercise notes, live personal bests, a plate calculator, kg or lb for lifting weights, exercises added mid-workout and offline-safe autosave; each exercise counted in reps, seconds, minutes or metres; editing past workouts.
- Interactive muscle map and exercise detail with a body diagram and technique guide.
- Progress analytics: overview, strength, records, weekly volume per muscle, body measurements, nutrition; progress photos for accounts.
- Nutrition targets, quick add, from-a-label entry, one-tap saved meals, water, meal ideas, provenance badges, and food search over 252 foods from the Canadian Nutrient File 2026.
- Recovery check-in → readiness estimate; mobility routines; supplements with sourced information, including separate cards for eight vitamins and minerals.
- Installable app that opens and logs a planned workout without a signal.
- Dashboard with nine modules that can be hidden and reordered; the default answers what to do today first (workout, readiness, nutrition), then the week, records and one insight.
- Weekly review: one screen for the week with a rule-based summary, muscle coverage, strength, nutrition and recovery, and suggestions for next week; plan changes only after approval, with undo.
- Coach with rule-based insights, weekly summary and Q&A with citations; optional AI answers.

Not implemented: notifications, barcode scanning, wearables. See [FEATURES.md](FEATURES.md).

## 5. Architecture

```mermaid
flowchart LR
  UI["Client components (/app)"] --> DS["DataStore interface"]
  DS --> L["LocalDataStore<br/>(demo, localStorage)"]
  DS --> S["SupabaseDataStore<br/>(user's JWT)"]
  S --> PG[("Supabase Postgres<br/>RLS on every table")]
  S --> ST["Supabase Storage<br/>(private bucket)"]
  UI --> D["Pure domain rules<br/>src/lib/domain"]
  UI --> RR["Research registry<br/>src/lib/research"]
  UI -->|"Bearer token + summary"| API["Next.js route handler<br/>/api/coach"]
  API -->|"service role:<br/>token check, consent,<br/>ledger, cache"| PG
  API -->|"evidence from registry;<br/>consent + within caps"| LLM["AI provider"]
  API -->|"validateCitations"| RR
```

Pages are prerendered as static shells; data loads in the browser through the `DataStore` interface. With an account, the browser queries Supabase directly with the user's token, and PostgreSQL row-level security is the authorization boundary. The only server code is the coach's route handlers. Business rules are pure TypeScript functions with unit tests. Details: [ARCHITECTURE.md](ARCHITECTURE.md); decisions: [decisions/](decisions/README.md).

## 6. Engineering challenges

**Offline-safe workout autosave.** Every edit is written to a `localStorage` queue before it is sent. Entries carry a revision number; a flush removes an entry only if its revision hasn't changed meanwhile, so an edit made during a save isn't lost. Client-generated UUIDs and upserts make retries idempotent; sessions flush before their sets; a delete cancels a queued upsert. Retries run on `online`, every 15 s and when the page is hidden ([ADR 0007](decisions/0007-offline-safe-autosave.md)). A batch the database refuses for one bad value is sent again one set at a time, so the good sets save and only the refused one waits, marked on screen, until it's changed: retrying the same value forever would never work.

**Proving row-level security without Supabase.** A small SQL stub recreates just enough of Supabase (roles, `auth.uid()` reading PostgREST's request settings, storage tables, default grants) for the real migrations to run on vanilla PostgreSQL 16 in CI. Each test sets JWT claims and `set local role authenticated` in a transaction and rolls back. 142 tests cover isolation on every table, constraints, cascades, the AI tables, storage policies and account deletion; the stub's limits are documented ([ADR 0004](decisions/0004-rls-tests-on-vanilla-postgres.md)).

**AI cost caps that fail closed.** Per-user and global caps come from a ledger users can read but not write. A pessimistic worst-case estimate must fit the budget before each call; if the ledger is unavailable, there is no call. Replies are cached per user for 24 hours; every refusal falls back to the rule-based coach ([ADR 0005](decisions/0005-ai-provider-budget-cache.md)).

**Citation integrity.** A model can invent references. The server picks evidence notes for the question with a deterministic keyword matcher, builds the evidence block from the registry, and after every reply keeps only citation markers whose id is both in the registry and among those supplied; Markdown links lose their URL, bare URLs and domains are removed, and the user is told when something was removed. The citation list's titles and URLs always come from the registry ([ADR 0006](decisions/0006-verified-citation-registry.md)).

**An accessible muscle map.** The figure is original SVG: each shape is drawn once and mirrored, so the body is exactly symmetric. Each of the 20 muscle groups is one button (both sides together) with a name that includes its level; arrow keys move between muscles and Escape clears. The numbers behind the colours count only completed working sets, with secondary muscles at half a set, matching the plan's volume convention ([ADR 0008](decisions/0008-svg-muscle-map-weighted-activity.md)).

**A plan editor that keeps the plan honest.** Every edit is a pure function that returns a new plan with recomputed minutes and weekly volume, so the editor can show live totals and warn when a session runs more than 10 minutes over the user's limit or a muscle exceeds 22 weekly sets. Reordering uses Move up/down buttons with announced results instead of drag and drop, which keeps it keyboard-accessible.

**Next.js 16 Cache Components.** Pages are prerendered as static shells and anything that reads request-time data must sit behind `Suspense`. The app shell and every page that reads search params have page-shaped skeleton fallbacks; the build lists 21 static entries and only the 2 coach routes as dynamic ([ADR 0012](decisions/0012-cache-components-static-shells.md)).

## 7. Research approach

- **Registry first.** 38 sources across 16 topics (volume, frequency, proximity to failure, rest, progression, protein, energy deficits, BMR, creatine, caffeine, fluids and electrolytes, vitamin D, supplement quality, sleep, deloads, the exercise library) live in `src/lib/research/sources.ts`. Each entry is recorded as opened and checked by hand on its access date (title, authors, year, venue and the specific claim) and lists its limitations. [RESEARCH_SOURCES.md](RESEARCH_SOURCES.md) is generated from that file so the two can't drift.
- **Five kinds of information kept apart:** verified external information, values the app calculates, user-entered data, estimates, and AI suggestions. Evidence notes say when a number is the app's own heuristic (for example the weekly volume ranges).
- **Conservative wording.** Ranges are "typical", not targets; readiness and calorie numbers are estimates; a pain flag always means "recover".
- **Limits:** a curated list assembled by the author, not a systematic review, and not reviewed by a coach, dietitian or clinician.

## 8. UX decisions

From the expert review in [UX_REVIEW.md](UX_REVIEW.md) (no user testing has been done):

- **Two taps to log a set** from the dashboard when the prefilled suggestion is right (Start workout, Complete set); the rest timer starts automatically.
- **One-tap saved meals** with Undo instead of a confirmation dialog, and the meal slot preselected by time of day.
- **A one-screen check-in** with typical sleep prefilled and four 1–5 scales.
- **Provenance in plain sight:** every food entry carries a "Verified · database", "Verified · label", "User-entered" or "Estimate" badge.
- **No third-party exercise media:** a body diagram and a written technique guide instead ([ADR 0009](decisions/0009-no-third-party-exercise-media.md)).
- **Reorderable dashboard without holes:** modules pack a 12-column grid in the user's order, and visual order always equals focus order.
- Known friction is listed honestly in the review (meal slot chosen before the tap, neutral check-in defaults, and Recovery missing from the mobile tab bar, since fixed).

## 9. Testing, accessibility and security

- **Observed on 2026-12-27:** 971 unit tests in 74 files passed (`npx vitest run`); 142 database tests and a migration rollback round trip passed (`npm run test:db`, PostgreSQL 16); `tsc --noEmit` and ESLint reported no problems; `npx next build` succeeded.
- **CI (read 2026-12-26):** all jobs passed on `50b8f8a`, `d173144`, `b4b4b55` and `abd1021`; the first job now also runs `npm audit --omit=dev --audit-level=high` (0 vulnerabilities). Playwright on `abd1021`: 22 passed, 0 failed, 4 skipped (the food-search empty-state test now that the dataset is built, the mobile-only test on the desktop project, and screenshot capture on both projects), with axe passing on all 10 checked pages. A key-journey test covers setup, a new plan, a logged workout, the muscle map, progress, food and the dashboard. The first axe run failed all 10 pages (contrast, label-in-name, a missing `aria-controls` target, a focusable element in an `aria-hidden` container); `db56640` fixed those, and `50b8f8a` fixed the last two failures (label-in-name on the saved-meal buttons, and the mobile navigation test).
- **Accessibility:** measured contrast for every text token on every surface is ≥ 5.09:1; keyboard-operable composite widgets; reduced-motion handling. Gaps and an expert WCAG 2.2 AA review: [ACCESSIBILITY.md](ACCESSIBILITY.md).
- **Security:** RLS on all 13 tables, `anon` locked out, same-owner composite foreign keys, private photo bucket, server-only secrets, consent checked on the server, AI caps, emergency screen, citation stripping, export and deletion, a secret scan of every commit in CI, and a Report-Only Content-Security-Policy whose first test run caught a library compiling code with `Function()`. Gaps: [SECURITY.md](SECURITY.md#known-gaps).
- **Coverage percentage:** not measured.

## 10. Performance and cost

Measured on 2026-12-26 from a local production build (`npx next build`, Next.js 16.5.3 with Turbopack), before the food dataset was built (`d59d10d`); not re-measured since:

| Measurement                      | Value                                                                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Route entries                    | 23: 21 prerendered static, 2 dynamic (`/api/coach`, `/api/coach/status`)                                                   |
| All JavaScript in `.next/static` | 55 files, 2,665,567 bytes (2,603.1 KiB) uncompressed; 817.4 KiB when each file is gzipped (level 9) and the results summed |
| CSS                              | 1 file, 71,439 bytes (69.8 KiB); 12.7 KiB gzipped                                                                          |
| Font                             | 1 WOFF2, 48,368 bytes                                                                                                      |

JavaScript per route, uncompressed and gzipped. **Method:** for each prerendered HTML file in `.next/server/app`, collect every `/_next/static/…` `.js` file it references (script tags, preload hints and the inline React Server Components payload), then sum those files' sizes on disk and their individual gzip (level 9) sizes. This approximates what a first visit downloads; it excludes chunks loaded later by dynamic import (such as the food dataset) and doesn't account for Brotli or HTTP caching.

| Route                   | JS files | Uncompressed (KiB) | Gzipped (KiB) |
| ----------------------- | -------- | ------------------ | ------------- |
| `/`, `/privacy`         | 9        | 603.5              | 187.9         |
| `/demo`                 | 11       | 703.5              | 218.9         |
| `/login`                | 11       | 967.4              | 286.7         |
| `/app` (dashboard)      | 18       | 1,510.3            | 454.7         |
| `/app/training`         | 16       | 1,067.2            | 321.5         |
| `/app/training/workout` | 16       | 1,068.1            | 321.2         |
| `/app/training/edit`    | 16       | 1,035.5            | 311.9         |
| `/app/training/library` | 17       | 1,051.5            | 318.4         |
| `/app/training/muscles` | 15       | 1,032.9            | 311.0         |
| `/app/training/history` | 15       | 1,032.4            | 309.3         |
| `/app/nutrition`        | 20       | 1,551.3            | 464.3         |
| `/app/progress`         | 20       | 1,578.3            | 474.3         |
| `/app/recovery`         | 16       | 1,028.6            | 309.1         |
| `/app/supplements`      | 16       | 1,049.6            | 317.8         |
| `/app/coach`            | 18       | 1,108.3            | 340.5         |
| `/app/settings`         | 17       | 1,151.4            | 344.3         |
| `/app/onboarding`       | 17       | 1,156.1            | 347.1         |

The two largest chunks are Recharts (397,504 bytes, referenced by the dashboard, nutrition and progress pages) and supabase-js (249,152 bytes, referenced by every `/app` page and `/login`, including in demo mode where it isn't used). These are the main candidates for reduction.

Not measured: Lighthouse scores and Core Web Vitals (no browser was available on the machine used; no field data exists), API latency, and real AI cost.

Cost: demo mode needs no backend and is hosted on Vercel. The Supabase Free and Vercel Hobby setup costs $0 within their limits (plan terms change; re-check them). AI is optional and off by default, bounded by the app's caps (default `AI_MONTHLY_BUDGET_USD=5`) and a provider-side spending limit.

## 11. What I learned

I learned how to deploy, from start to finish, an entire working app.

- Treating the database as the authorization layer only works if it is tested like code, against real PostgreSQL.
- Idempotent upserts with client-generated ids make offline retry logic much simpler.
- Cost controls for an LLM feature need a pessimistic estimate before the call and a fail-closed default.
- If an app shows citations, it must control them: generating the evidence on the server and validating every reply was simpler than trying to trust model output.
- Keeping business rules pure and framework-free made the most important logic the easiest to test.
- Automated accessibility checks found real problems (contrast, label-in-name) on the first run; adding them earlier would have been cheaper.
- A CSS grid's implicit track has a minimum width of `auto`, so one wide child (a scrolling row of chips) widened the whole page on phones and pushed content over the fixed tab bar, which broke taps in the mobile test. Giving single-column grids a `minmax(0, 1fr)` track fixed it.

## 12. Future work

1. Test deleting an account that still has photos on the hosted project; the other real-account checks (sign-up, logging, isolation, photos, export, deletion) are done.
2. Test the AI coach with a real provider key, and choose a licence.
3. Measure with Lighthouse; trim JavaScript (load supabase-js only with an account; lighter charts).
4. Enforce the Content-Security-Policy, then move to nonces; atomic AI budget reservation in SQL.
5. Manual accessibility testing with screen readers and on real phones; usability testing with real users.
