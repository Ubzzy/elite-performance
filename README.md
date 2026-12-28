# ELITE PERFORMANCE

ELITE PERFORMANCE is a web app for strength training, nutrition and recovery. It builds a weekly training plan from a short onboarding questionnaire and lets the user edit it, logs workouts set by set with suggestions for the next load or rep target, shows which muscles the week's training reached on an interactive body map, estimates calorie and macro targets, turns a quick recovery check-in into a readiness estimate, and includes a coach that answers from the user's own data with deterministic rules, cites a hand-checked research list, and can optionally call an AI model. It is built with Next.js 16, TypeScript and Supabase (PostgreSQL, Auth, Storage), and has a demo mode that runs entirely in the browser with no account and no backend.

> **Status (2026-12-27):** live on Vercel and connected to a hosted Supabase project, so `/login` offers real sign-in and account creation; demo mode still works without an account. Sign-up, workout logging, progress photos, data export and account deletion were checked on the live site with real accounts. Deleting an account that still has photos hasn't been checked. AI answers are off. Food search uses 252 common foods built from Health Canada's Canadian Nutrient File 2026. The live site runs `ca4049f`; exercise measures (`9a3ae07`) and the latest work (branch `finish-left`, all CI jobs passing) are waiting to go live. Details: [docs/STATUS.md](docs/STATUS.md).

## Try it

- **Live demo:** <https://elite-performance-ashy.vercel.app>. Open it and choose "Explore the demo", or go straight to `/demo`; no account is needed. It seeds a fictional "Demo Athlete" with six weeks of synthetic history in your browser's `localStorage`. None of that data is sent to a server (opening the live site does send the owner a visit notice with the page and referring site; see [docs/SECURITY.md](docs/SECURITY.md#external-services-and-what-each-receives)). "Reset demo" in Settings restores the sample data.
- **Locally:** see [Local setup](#local-setup) and open <http://localhost:3000/demo>.

## Problem

People who train on their own usually juggle several tools: one for a program, a notes app or spreadsheet for logging, a calorie tracker, and nothing for recovery. The tools don't share data, so none of them can say "you've stalled on bench, your sleep has been short and your protein is low". Generic programs also ignore the equipment people have, their schedule, and movements they want to avoid.

ELITE PERFORMANCE keeps the plan, the log, nutrition and recovery in one data model and connects them with plain, testable rules: progression suggestions, plateau detection, weekly volume per muscle, readiness and coach insights. Evidence-based statements point to a registry of sources checked by hand. An AI model is optional and only adds to those rules.

## Features

| Area                                       | Feature                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Status                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Onboarding                                 | Five steps: goal (six options), experience, schedule, session length, equipment, movements to avoid, up to four priority muscles, body stats, diet, allergies, units; each optional field says what its answer is used for; the draft survives a refresh                                                                                                                                                                                                                        | Implemented                                                            |
| Training plan                              | Deterministic generator: split by number of training days, equipment and limitation filtering with substitutes, sets/reps/RIR/rest by goal and experience, sessions trimmed to the time budget, weekly sets per major muscle group balanced into the range for the user's level where time allows and kept under its maximum, bounded extra volume for priority muscles, plain-language rationale that names any group left short; active-recovery and rest days                | Implemented                                                            |
| Plan editor                                | Reorder, swap, add and remove exercises; edit sets, reps, RIR and rest; move days; change session length (45/60/75/90 min) with a per-day preview and Undo, re-fitting the current plan rather than regenerating it; live duration and volume warnings; pause, resume and regenerate the program                                                                                                                                                                                | Implemented                                                            |
| Exercise library                           | 78 exercises written for this project: cues, common mistakes, difficulty, muscles, equipment, substitutes; body diagram of the muscles worked; search, filters and deep links. No third-party photos or videos ([ADR 0009](docs/decisions/0009-no-third-party-exercise-media.md))                                                                                                                                                                                               | Implemented                                                            |
| Muscle map                                 | Original front/back SVG figure with 20 selectable muscle groups; weighted working sets per muscle (primary 1, secondary 0.5) for this week, 7 or 30 days; detail panel and under-trained suggestions; keyboard and screen-reader support                                                                                                                                                                                                                                        | Implemented                                                            |
| Workout logging                            | Logger prefilled from history with a progression suggestion and the plan's target RIR, steppers, rest timer with pause and resume, each exercise's best from earlier sessions, swaps, warm-ups, per-exercise notes, live personal-best feedback, finish summary; edit past workouts; each exercise counted in reps, seconds (per side where it applies), minutes or metres; add an exercise mid-workout; swap the rest of an exercise after its first set                       | Implemented                                                            |
| Plate calculator                           | Plates per side for barbell sets, nearest loadable weights when the exact one isn't possible, bar and plates set per device; lifting weights in kg or lb per device                                                                                                                                                                                                                                                                                                             | Implemented                                                            |
| Workout logging                            | Offline-safe autosave: edits are queued in `localStorage` and sent as idempotent upserts, retried on reconnect, on an interval and when the page is hidden; replays after a delay are checked against the server copy and never overwrite a newer change from another device; a set the database refuses no longer holds up the others: it stays on the device marked Not saved until it is fixed                                                                               | Implemented                                                            |
| Install and offline                        | Installable app (manifest, icons, iOS and Android install help); service worker stores the app's pages and code so the dashboard, plan and a workout open with no signal; plan and recent history kept per account on the device; update notice that reloads only when tapped ([docs/OFFLINE.md](docs/OFFLINE.md))                                                                                                                                                              | Implemented; installs on real phones not tested                        |
| Progress                                   | Overview, body, strength, records, volume and nutrition tabs with charts and tables                                                                                                                                                                                                                                                                                                                                                                                             | Implemented                                                            |
| Progress photos                            | Private bucket, 10-minute signed URLs, delete                                                                                                                                                                                                                                                                                                                                                                                                                                   | Implemented for accounts only; not live on the demo                    |
| Nutrition                                  | Calorie, macro, fibre and water estimates (Mifflin–St Jeor), overrides, quick add, from-a-label entry, one-tap saved meals, water, meal ideas filtered by diet and allergens, provenance badges (Verified · database / Verified · label / User-entered / Estimate)                                                                                                                                                                                                              | Implemented                                                            |
| Nutrition                                  | Food database search with portions: 252 common foods from Health Canada's Canadian Nutrient File 2026 (Open Government Licence – Canada), loaded only when search opens ([docs/data/FOODS.md](docs/data/FOODS.md))                                                                                                                                                                                                                                                              | Implemented                                                            |
| Recovery                                   | Check-in → readiness estimate (train / reduce / recover) with reasons; a pain flag always means "recover"; trend chart with a table view; mobility routines                                                                                                                                                                                                                                                                                                                     | Implemented                                                            |
| Supplements                                | Track protein, creatine, electrolytes, caffeine, vitamins/minerals and others; information cards with sources and an evidence grade; separate cards for vitamin D, B12, iron, magnesium, zinc, calcium, iodine and a multivitamin from Health Canada and NIH pages; optional dashboard reminder                                                                                                                                                                                 | Implemented                                                            |
| Look and feel                              | "Ember" brand: dark and light themes following the device, with System, Light and Dark in Settings; condensed display type; a workout screen where the current set fills the phone ([docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md))                                                                                                                                                                                                                                             | Implemented                                                            |
| Dashboard                                  | Nine modules that can be hidden and reordered. A dashboard nobody has customised leads with today's session drawn on a body figure (or, on a rest day, the next session and a mobility routine), with readiness, calories and protein in one row on phones, a compact "This week" card with a link to the weekly review, notable records (only when there are some) and one coaching insight; the muscle map, weight trend and hydration/supplements are available in Customize | Implemented                                                            |
| Weekly review                              | One screen for the week (Monday to Sunday): a rule-based summary, what went well and what needs a look, muscle coverage, strength, nutrition and recovery, and suggestions for next week; plan changes are applied only after approval and can be undone                                                                                                                                                                                                                        |
| Coach                                      | Rule-based insights, weekly summary and answers with citations from a registry of 38 hand-checked sources                                                                                                                                                                                                                                                                                                                                                                       | Implemented                                                            |
| Coach                                      | AI answers through Anthropic or an OpenAI-compatible API, with opt-in consent, per-user and global caps, caching, citation validation, evidence grades in the model's context and fallback to the rules                                                                                                                                                                                                                                                                         | Implemented; needs Supabase and provider keys, so not live on the demo |
| Accounts                                   | Email + password and magic link (Supabase Auth); row-level security on every table                                                                                                                                                                                                                                                                                                                                                                                              | Implemented; email and password checked on the live site               |
| Privacy                                    | JSON export of all data; account deletion                                                                                                                                                                                                                                                                                                                                                                                                                                       | Implemented                                                            |
| Notifications, barcode scanning, wearables | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Not implemented                                                        |

Complete list with limitations: [docs/FEATURES.md](docs/FEATURES.md).

## Screenshots

Demo mode with synthetic data, in the current design. The app has a dark and a light theme and follows the device's setting by default.

![Weekly review in the dark and light themes (demo mode with synthetic data)](docs/screenshots/dark-and-light.png)

| Dashboard                                                                                            | Training plan                                                                              |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| ![Dashboard (demo mode with synthetic data)](docs/screenshots/desktop/dashboard.png)                 | ![Training plan (demo mode with synthetic data)](docs/screenshots/desktop/training.png)    |
| **Strength progress**                                                                                | **Nutrition**                                                                              |
| ![Strength progress (demo mode with synthetic data)](docs/screenshots/desktop/progress-strength.png) | ![Nutrition (demo mode with synthetic data)](docs/screenshots/desktop/nutrition.png)       |
| **Workout**                                                                                          | **Mobile dashboard**                                                                       |
| ![Workout (demo mode with synthetic data)](docs/screenshots/desktop/workout.png)                     | ![Mobile dashboard (demo mode with synthetic data)](docs/screenshots/mobile/dashboard.png) |

Screenshots are captured from the running app by `tests/e2e/screenshots.spec.ts` (`SCREENSHOTS=1 npx playwright test screenshots`), which the `Screenshots` GitHub Actions workflow runs and publishes to the `ci-screenshots` branch for review.

## Tech stack

| Layer         | Choice                                                                                                                   | Why                                                                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework     | Next.js 16.5 (App Router, Turbopack, Cache Components, partial prefetching), React 19.3                                  | Static pages and app shells, plus server route handlers for the one feature that needs a server (the AI coach) ([ADR 0012](docs/decisions/0012-cache-components-static-shells.md)) |
| Language      | TypeScript 5 (`strict`)                                                                                                  | One set of domain types (`src/lib/types.ts`) shared by the UI, domain logic and both storage adapters                                                                              |
| Styling       | Tailwind CSS 4, small in-repo UI components, lucide-react icons, CSS-only motion                                         | One dark design system with no component-library dependency ([docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md))                                                                       |
| Charts        | Recharts 3, plus custom SVG for the muscle map, rings and donut                                                          |                                                                                                                                                                                    |
| Validation    | Zod 4                                                                                                                    | Profile and auth forms, the coach API body                                                                                                                                         |
| Backend       | Supabase: PostgreSQL, Auth, Storage (`@supabase/supabase-js` 2)                                                          | Managed Postgres with row-level security as the authorization layer                                                                                                                |
| AI (optional) | Anthropic Messages API or any OpenAI-compatible chat completions API, via plain `fetch`                                  | Configurable provider, no SDK ([ADR 0005](docs/decisions/0005-ai-provider-budget-cache.md))                                                                                        |
| Tests         | Vitest 5 (unit), Vitest + `pg` on PostgreSQL 16 (database), Playwright 1.66 with axe-core (end-to-end and accessibility) |                                                                                                                                                                                    |
| Tooling       | ESLint 10, Prettier 3, GitHub Actions                                                                                    | Lint, typecheck, tests and build on every push to `main` and every pull request                                                                                                    |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Pages["Static page and app shells"]
    UI["Client components under /app"]
    Domain["src/lib/domain<br/>pure TypeScript rules"]
    Research["Research registry<br/>src/lib/research"]
    Provider["DataStoreProvider"]
    Local["LocalDataStore<br/>(demo, localStorage)"]
    SupaStore["SupabaseDataStore<br/>(user's JWT)"]
    Queue["Pending-writes queue<br/>(localStorage)"]
    Foods["foods.json<br/>(lazy import, 252 foods)"]
  end
  subgraph Server["Next.js route handlers"]
    Coach["POST /api/coach<br/>GET /api/coach/status"]
  end
  subgraph Supabase["Supabase (not yet connected)"]
    Auth["Auth"]
    PG[("PostgreSQL<br/>RLS on every table")]
    Storage["Storage<br/>private progress-photos"]
  end
  AI["AI provider<br/>(Anthropic or OpenAI-compatible)"]

  Pages --> UI
  UI --> Domain
  UI --> Research
  UI --> Foods
  UI --> Provider
  Provider --> Local
  Provider --> SupaStore
  UI --> Queue --> SupaStore
  SupaStore --> Auth
  SupaStore --> PG
  SupaStore --> Storage
  UI -->|"Bearer token, question,<br/>summarized context"| Coach
  Coach -->|"service role: verify token,<br/>consent, usage ledger, cache"| Supabase
  Coach -->|"evidence from registry;<br/>only with consent and within caps"| AI
```

- Every `/app` page is a client component that reads and writes through one `DataStore` interface: `LocalDataStore` in demo mode, `SupabaseDataStore` with an account, where PostgreSQL row-level security decides what the user can see ([ADR 0001](docs/decisions/0001-client-side-datastore.md), [ADR 0002](docs/decisions/0002-rls-authorization-boundary.md)).
- Business rules are pure functions in `src/lib/domain` with unit tests beside them.
- The only server code is the coach's two route handlers. Replies are checked so they can cite only registry sources supplied for that question ([ADR 0006](docs/decisions/0006-verified-citation-registry.md)).

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Database

13 tables in `public` and one private Storage bucket, defined in four plain-SQL migrations. Every row belongs to an `auth.users` row with `ON DELETE CASCADE`; RLS is enabled on every table; `anon` has no table privileges; composite foreign keys stop a row from pointing at another user's session, program or saved meal. ER diagram, constraints, policies and functions: [docs/DATABASE.md](docs/DATABASE.md).

## Local setup

Requirements: Node.js ≥ 20.9 (CI uses Node 22) and npm.

```bash
npm ci
cp .env.example .env.local   # optional: the app runs in demo mode without any env vars
npm run dev                  # http://localhost:3000
```

Without Supabase variables, sign-in is disabled and only demo mode is available. To use accounts, create a Supabase project, apply the migrations and fill in the Supabase variables ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

### Environment variables

All are optional. `.env.example` contains placeholders only; never commit real values (`.env*` is gitignored except `.env.example`).

| Variable                                                                           | Used in                                   | Purpose                                                                                                                                                   |
| ---------------------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                                                         | Browser and server                        | Supabase project URL. Inlined at build time                                                                                                               |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | Browser                                   | Supabase publishable (or legacy anon) key; a secret key here is refused. Safe to expose because RLS is the gate. Inlined at build time                    |
| `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`)                      | Server only (`src/lib/supabase/admin.ts`) | Verifies access tokens, reads AI consent, writes the AI usage ledger and cache. Bypasses RLS: never expose it                                             |
| `SUPABASE_URL`                                                                     | Server only                               | Optional URL override for the service-role client (defaults to `NEXT_PUBLIC_SUPABASE_URL`)                                                                |
| `AI_PROVIDER`                                                                      | Server only                               | `anthropic`, `openai` (any OpenAI-compatible endpoint) or `none`. Missing or unknown means AI is off                                                      |
| `AI_API_KEY`                                                                       | Server only                               | Provider API key. Empty means AI is off                                                                                                                   |
| `AI_MODEL`                                                                         | Server only                               | Model id. Required for `openai`; for `anthropic` it defaults to `DEFAULT_ANTHROPIC_MODEL` in `src/lib/ai/config.ts`                                       |
| `AI_BASE_URL`                                                                      | Server only                               | For OpenAI-compatible providers other than OpenAI. Must be `https` (plain `http` only for localhost)                                                      |
| `AI_MONTHLY_BUDGET_USD`                                                            | Server only                               | Global estimated spend cap per UTC month. Default 5                                                                                                       |
| `AI_DAILY_REQUESTS_PER_USER`                                                       | Server only                               | Per-user AI requests per UTC day. Default 20                                                                                                              |
| `AI_MONTHLY_REQUESTS_PER_USER`                                                     | Server only                               | Per-user AI requests per UTC month. Default 200                                                                                                           |
| `AI_WARN_AT_FRACTION`                                                              | Server only                               | Warn once estimated spend reaches this fraction of the budget. Default 0.8                                                                                |
| `AI_INPUT_COST_PER_MTOK`, `AI_OUTPUT_COST_PER_MTOK`                                | Server only                               | Estimated USD per million tokens for spend estimates. Defaults 4 / 20. For models in `KNOWN_MODEL_PRICES` the higher of this and the listed price is used |

### Database migrations and seed

- Migrations are plain SQL files in `supabase/migrations/`, applied in filename order (SQL editor, or `supabase link` then `supabase db push`). See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- **There is no database seed.** Demo data is generated in the browser by `src/lib/data/demo-seed.ts`. Real accounts start empty; the `handle_new_user` trigger creates their `profiles` row on sign-up.

### Food dataset

`src/lib/domain/nutrition/foods/foods.json` holds 252 common foods built from Health Canada's Canadian Nutrient File 2026, downloaded from open.canada.ca on 2026-12-26 (about 91 KB, loaded only when food search opens). To rebuild it, download the files and run `node scripts/build-food-db.mjs` as described in [docs/data/FOODS.md](docs/data/FOODS.md). Nutrition values are never typed in by hand.

## Scripts

| Script                                          | What it does                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                   | Development server                                                                                                                                                                                                                                                                                                  |
| `npm run build` / `npm run start`               | Production build / serve it                                                                                                                                                                                                                                                                                         |
| `npm run lint`                                  | ESLint                                                                                                                                                                                                                                                                                                              |
| `npm run typecheck`                             | `tsc --noEmit`                                                                                                                                                                                                                                                                                                      |
| `npm test`                                      | Unit tests (Vitest, `src/**/*.test.ts` and `tests/unit`)                                                                                                                                                                                                                                                            |
| `npm run test:watch`                            | Unit tests in watch mode                                                                                                                                                                                                                                                                                            |
| `npm run test:db`                               | Applies a Supabase stub and the real migrations to a throwaway PostgreSQL cluster, then runs the RLS and constraint tests and a rollback round trip (every rollback script newest first, then every migration again). Needs PostgreSQL server binaries, or `DATABASE_URL` pointing at an empty, disposable database |
| `npm run test:e2e`                              | Playwright end-to-end and axe tests. Run `npm run build` and `npx playwright install chromium` first                                                                                                                                                                                                                |
| `npm run format`                                | Prettier                                                                                                                                                                                                                                                                                                            |
| `npm run check`                                 | Typecheck, lint and unit tests                                                                                                                                                                                                                                                                                      |
| `node scripts/build-research-doc.mjs [--check]` | Regenerates (or checks) `docs/RESEARCH_SOURCES.md` from the registry                                                                                                                                                                                                                                                |
| `node scripts/build-food-db.mjs …`              | Builds the food dataset from an official download                                                                                                                                                                                                                                                                   |

## Testing

Observed on 2026-12-27:

| Check                | Command                    | Result                                                                                                                                                                                                                                                                                                       |
| -------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit tests           | `npx vitest run`           | 74 files, 971 tests passed                                                                                                                                                                                                                                                                                   |
| Database / RLS tests | `npm run test:db`          | 1 file, 142 tests passed, plus the rollback round trip (PostgreSQL 16, throwaway local cluster)                                                                                                                                                                                                              |
| Typecheck            | `npx tsc --noEmit`         | No errors                                                                                                                                                                                                                                                                                                    |
| Lint                 | `npx eslint .`             | No problems reported                                                                                                                                                                                                                                                                                         |
| Production build     | `npx next build`           | Succeeded; 28 route entries (26 static, 2 dynamic: `/api/coach`, `/api/coach/status`)                                                                                                                                                                                                                        |
| End-to-end + axe     | `npx playwright test` (CI) | CI on `934e23d` (2026-12-27): all four jobs passed. End-to-end: 71 passed, 0 failed, 59 skipped, 1 flaky (the light-theme axe check on the landing page reported a figure caption's contrast once and passed on retry); the new Content-Security-Policy check passed. Not run locally (no browser available) |

What the tests cover:

- **Domain logic:** plan generation (including onboarding with every optional field skipped), progression and plateaus, volume and muscle activity, nutrition targets, readiness, insights, meals, mobility, units, plan and history edit operations.
- **Data layer:** both storage adapters (Supabase against a fake client), row mappers, the pending-writes queue, the workout start and logging flow.
- **AI coach:** every handler status path, budget caps, cache keys, providers with mocked `fetch`, the safety screen, evidence retrieval, citation validation and the rule-based fallback.
- **Research and food data:** registry integrity, evidence grades, food search, portions, provenance, and the food build script.
- **Database:** RLS isolation for every table, `anon` lockout, check constraints, cascades, the one-active-program rule, AI-table permissions, storage policies and account deletion, plus a rollback round trip ([tests/db/README.md](tests/db/README.md)).
- **End-to-end (demo mode):** landing to demo, logging and finishing a workout, pausing and resuming the rest timer, quick add, recovery check-in, coach, sign-in redirect, coach API 401, plan editing, editing a past workout, food search with portions, a key journey (setup again skipping optional steps, new plan, log a set and finish, muscle map and progress update, quick-add food, dashboard calories), mobile navigation, and axe checks on 10 pages.
- **Code coverage:** not measured.

CI (`.github/workflows/ci.yml`) runs three jobs on every push to `main` and on pull requests: production dependency vulnerability check (`npm audit --omit=dev --audit-level=high`) + lint + typecheck + unit tests + build; database tests on a `postgres:16` service; Playwright tests. Current results and history: [docs/STATUS.md](docs/STATUS.md#testing-status).

## Install and offline

The app installs to a phone's home screen and opens without a signal. A hand-written service worker (`src/lib/pwa/sw-source.ts`, served at `/sw.js`) stores page shells and hashed build files; it never handles `/api/*` (the coach) or Supabase requests. Signed-in reads the training screens need are kept per account on the device, and workout writes made offline wait in the existing queue. Each deploy installs as an update, shown as an "Update available" notice that reloads only when tapped and waits until a workout is over. How it works, how to switch it off and how to test it: [docs/OFFLINE.md](docs/OFFLINE.md).

## Deployment

Deployed on Vercel at <https://elite-performance-ashy.vercel.app>, connected to a hosted Supabase project for accounts and photos; demo mode needs no account. An AI provider is optional and not connected. Steps, checklist and rollback: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Privacy and security

- Row-level security on every table is the authorization boundary; hidden UI is never relied on. Storage policies limit each user to their own folder in a private bucket.
- Server-only secrets are read only in modules that import `server-only`, so importing them from a client component fails the build.
- The AI coach stays off unless it is configured on the server **and** the user turns on consent. It then receives the question, recent coach exchanges and a capped summary without name, email, photos, free-text notes or food names. Citations in replies are limited to the verified registry; model-written links are removed.
- Users can export all their data as JSON and delete their account.

Details and known gaps: [docs/SECURITY.md](docs/SECURITY.md).

## Documentation

| Document                                                                           | Contents                                                                            |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [docs/STATUS.md](docs/STATUS.md)                                                   | Current milestone, outstanding issues, test and CI status, next priorities          |
| [docs/FEATURES.md](docs/FEATURES.md)                                               | Every feature and its limitations                                                   |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)                                       | System design, data flows, algorithms, trade-offs                                   |
| [docs/DATABASE.md](docs/DATABASE.md)                                               | Schema, migrations, RLS model, functions, storage, how the RLS tests work           |
| [docs/SECURITY.md](docs/SECURITY.md)                                               | Data inventory, external services, threat notes, known gaps                         |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)                                           | Supabase, Vercel and AI setup, checklist, rollback                                  |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)                                     | Tokens, measured contrast, typography, layout, components, charts, muscle-map scale |
| [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md)                                     | Automated checks, CI results, expert WCAG 2.2 AA review, known gaps                 |
| [docs/UX_REVIEW.md](docs/UX_REVIEW.md)                                             | Expert review of key journeys with tap counts                                       |
| [docs/UX_RESEARCH.md](docs/UX_RESEARCH.md)                                         | Design guidance read (Apple, NN/g, Material, WCAG 2.2) and where the app stands     |
| [docs/QUALITY_GATE.md](docs/QUALITY_GATE.md)                                       | Quality gate across twelve areas                                                    |
| [docs/decisions/](docs/decisions/README.md)                                        | Architecture decision records 0001–0012                                             |
| [docs/RESEARCH_SOURCES.md](docs/RESEARCH_SOURCES.md)                               | The verified research registry (generated)                                          |
| [docs/data/FOODS.md](docs/data/FOODS.md)                                           | Food dataset source, licence and build                                              |
| [docs/PORTFOLIO_CASE_STUDY.md](docs/PORTFOLIO_CASE_STUDY.md)                       | Case study                                                                          |
| [CHANGELOG.md](CHANGELOG.md)                                                       | History by milestone                                                                |
| [supabase/README.md](supabase/README.md), [tests/db/README.md](tests/db/README.md) | Migrations; database test harness                                                   |

## Known limitations

- The deployment is connected to a hosted Supabase project. RLS was checked there with SQL, and real accounts were checked from the browser (sign-up, logging, two-account isolation, photos, export, deletion); deleting an account that still has photos is not tested there. The AI coach is not connected.
- The food dataset covers 252 generic foods; branded items and some popular foods (for example Greek yogurt) need Quick add or From a label. Vitamins and minerals are not tracked per food.
- No notifications, barcode scanning or wearable integrations. Offline: a workout can start without a signal only after the app has been opened online once on that device (that visit stores the plan and history), and installing on a real iPhone or Android phone has not been tested.
- AI budget checks are not atomic and the burst limiter is per server instance; a user's expired cache rows are deleted only when they get a new answer.
- The Content-Security-Policy is Report-Only and allows inline scripts ([docs/SECURITY.md](docs/SECURITY.md#content-security-policy)).

## License

No license has been chosen yet; all rights reserved by the author.

The bundled Inter font (`src/app/fonts/InterVariable-latin.woff2`) is licensed under the SIL Open Font License 1.1.

## Disclaimer

ELITE PERFORMANCE provides general fitness information. It is not medical advice. Calorie targets, readiness scores, one-rep-max figures and muscle-volume ranges are estimates. The app does not diagnose or treat any condition. Talk to a qualified professional before making significant changes to your training or diet, and stop any exercise that causes pain.
