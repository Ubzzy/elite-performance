# ELITE PERFORMANCE

ELITE PERFORMANCE is a web app for strength training, nutrition and recovery. It builds a weekly training plan from a short onboarding questionnaire, logs workouts set by set and suggests the next load or rep target, estimates calorie and macro targets, turns a 30-second recovery check-in into a readiness estimate, and includes a coach that answers from the user's own data with deterministic rules and can optionally call an AI model. It is built with Next.js 16, TypeScript and Supabase (PostgreSQL, Auth, Storage), and has a demo mode that runs entirely in the browser with no account and no backend.

> **Status:** feature-complete for a first release and tested (see [Testing](#testing)). It is **not deployed yet**: deploying needs the author's own Supabase and Vercel accounts. Step-by-step instructions are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Problem

People who train on their own usually juggle several tools: one for a program, a notes app or spreadsheet for logging, a calorie tracker, and nothing for recovery. The tools don't share data, so none of them can say "you've stalled on bench, your sleep has been short and your protein is low". Generic programs also ignore the equipment people actually have, their schedule, and movements they want to avoid.

ELITE PERFORMANCE keeps the plan, the log, nutrition and recovery in one data model and connects them with plain, testable rules: progression suggestions, plateau detection, weekly volume per muscle, readiness and coach insights. An AI model is optional and only adds to those rules.

## Try it

- **Live demo:** [not yet deployed]
- **Locally, no setup beyond Node:** run the app (see [Local setup](#local-setup)) and open <http://localhost:3000/demo>. Demo mode seeds a fictional "Demo Athlete" with six weeks of synthetic history in your browser's `localStorage`. Nothing is sent to a server. "Reset demo" in Settings restores the sample data.

## Features

| Area | Feature | Status |
| --- | --- | --- |
| Onboarding | Multi-step profile (goal, experience, schedule, session length, equipment, movements to avoid, diet, allergies, units); the draft survives a refresh (`sessionStorage`) | Implemented |
| Training plan | Deterministic plan generator: split chosen by number of training days, equipment and limitation filtering with substitutes, sets/reps/RIR/rest by goal and experience, sessions trimmed to the time budget, weekly volume capped per muscle, plain-language rationale | Implemented |
| Training plan | Active-recovery and rest days with mobility drills and optional zone 2 cardio | Implemented |
| Exercise library | 78 exercises written for this project (cues, muscles, equipment, substitutes); search and filters, detail view | Implemented |
| Workout logging | Logger prefilled from history with a progression suggestion, steppers, rest timer, exercise swap, warm-up toggle, finish summary | Implemented |
| Workout logging | Autosave: every edit is queued in `localStorage` first, then sent as idempotent upserts; failed saves retry on reconnect, on an interval and when the page is hidden | Implemented |
| Offline | Full offline use (service worker, offline page loads) | Not implemented: only workout set logging survives a dropped connection |
| Progression | Double progression with RIR, plateau detection, personal records (Epley e1RM), deload heuristics | Implemented |
| Progress | Overview, strength, weekly volume, body measurements and nutrition tabs with charts | Implemented |
| Progress photos | Upload to a private bucket, view through 10-minute signed URLs, delete | Implemented for accounts only (not in demo mode) |
| Nutrition | Calorie, macro, fibre and water estimates (Mifflin–St Jeor), user overrides, quick add, saved meals, water tracking, meal ideas filtered by diet and allergens, pre/post-workout guidance; can be switched off | Implemented |
| Nutrition | Food database or barcode scanning | Not implemented |
| Recovery | Daily check-in → readiness estimate (train / reduce / recover) with reasons; a pain flag always means "recover"; trend chart; mobility routines | Implemented |
| Supplements | Track protein, creatine, electrolytes and others; information cards; optional in-app reminder on the dashboard | Implemented |
| Notifications | Push or email notifications | Not implemented |
| Dashboard | Today's workout, readiness, nutrition, hydration and supplements, strength, trend and insight modules; modules can be hidden | Implemented |
| Coach | Rule-based insights, weekly summary and question answering from the user's own data (no AI, no network) | Implemented |
| Coach | AI answers through Anthropic or an OpenAI-compatible API, with opt-in consent, per-user and global caps, caching and fallback to the rules | Implemented, but needs provider keys configured by whoever deploys it; not available in demo mode |
| Accounts | Email + password and email magic link (Supabase Auth); row-level security on every table | Implemented; not yet run against a hosted Supabase project |
| Privacy | JSON export of all data; account deletion (photos, then the auth user, which cascades to every table) | Implemented |
| Units | Metric storage, imperial display option | Implemented |
| Install | Web app manifest | Partial: manifest only, no service worker |

The complete list, with precise limitations, is in [docs/FEATURES.md](docs/FEATURES.md).

## Screenshots

Demo mode with synthetic data.

| Dashboard | Training plan |
| --- | --- |
| ![Dashboard (demo mode with synthetic data)](docs/screenshots/desktop/dashboard.png) | ![Training plan (demo mode with synthetic data)](docs/screenshots/desktop/training.png) |
| **Strength progress** | **Nutrition** |
| ![Strength progress (demo mode with synthetic data)](docs/screenshots/desktop/progress-strength.png) | ![Nutrition (demo mode with synthetic data)](docs/screenshots/desktop/nutrition.png) |
| **Coach (built-in guidance)** | **Mobile dashboard** |
| ![Coach (demo mode with synthetic data)](docs/screenshots/desktop/coach.png) | ![Mobile dashboard (demo mode with synthetic data)](docs/screenshots/mobile/dashboard.png) |

Screenshots are captured from the running app by `tests/e2e/screenshots.spec.ts` (`SCREENSHOTS=1 npx playwright test screenshots`), which the `Screenshots` GitHub Actions workflow runs.

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 16.5 (App Router, Turbopack, `cacheComponents`, `partialPrefetching`), React 19.3 | Static marketing pages and a static app shell, plus server route handlers for the one feature that needs a server (the AI coach) |
| Language | TypeScript 5 (`strict`) | One set of domain types (`src/lib/types.ts`) shared by the UI, domain logic and both storage adapters |
| Styling | Tailwind CSS 4, small in-repo UI components, lucide-react icons | No component-library dependency; one consistent dark design |
| Charts | Recharts 3 | Line, column and sparkline charts for progress data |
| Validation | Zod 4 | Profile/auth forms and the coach API request body |
| Backend | Supabase: PostgreSQL, Auth, Storage (`@supabase/supabase-js` 2) | Managed Postgres with row-level security as the authorization layer; a free plan exists |
| AI (optional) | Anthropic Messages API or any OpenAI-compatible chat completions API, called with plain `fetch` | Provider is configurable; no SDK dependency |
| Unit tests | Vitest 5 | Fast tests for pure domain logic, adapters and the coach handler |
| Database tests | Vitest + `pg` against real PostgreSQL 16 | Runs the real migrations and checks RLS without needing Supabase |
| End-to-end tests | Playwright 1.66 (Chromium; desktop and Pixel 7 projects) | Critical journeys in demo mode |
| Tooling | ESLint 10 (`eslint-config-next`), Prettier 3, GitHub Actions | Lint, typecheck, tests and build on every push to `main` and every pull request |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Pages["Next.js pages<br/>(static HTML shell)"]
    UI["Client components<br/>under /app"]
    Domain["src/lib/domain<br/>pure TypeScript rules"]
    Provider["DataStoreProvider"]
    Local["LocalDataStore<br/>(demo, localStorage)"]
    SupaStore["SupabaseDataStore<br/>(user's JWT)"]
    Queue["Pending-sets queue<br/>(localStorage)"]
  end
  subgraph Server["Next.js route handlers"]
    Coach["POST /api/coach<br/>GET /api/coach/status"]
  end
  subgraph Supabase
    Auth["Auth"]
    PG[("PostgreSQL<br/>RLS on every table")]
    Storage["Storage<br/>private progress-photos bucket"]
  end
  AI["AI provider<br/>(Anthropic or OpenAI-compatible)"]

  Pages --> UI
  UI --> Domain
  UI --> Provider
  Provider --> Local
  Provider --> SupaStore
  UI --> Queue
  Queue --> SupaStore
  SupaStore --> Auth
  SupaStore --> PG
  SupaStore --> Storage
  UI -->|"Bearer token, question,<br/>summarized context"| Coach
  Coach -->|"service role: verify token,<br/>read consent, usage ledger, cache"| Supabase
  Coach -->|"only with consent<br/>and within caps"| AI
```

- Every `/app` page is a client component that reads and writes through one `DataStore` interface (`src/lib/data/store.ts`). In demo mode that is `LocalDataStore`; with an account it is `SupabaseDataStore`, which sends every query with the signed-in user's token so PostgreSQL row-level security decides what they can see.
- Business rules (plan generation, progression, volume, nutrition targets, readiness, insights) are pure functions in `src/lib/domain` with unit tests beside them.
- The only server code is the AI coach's two route handlers. They use the Supabase service-role key to verify tokens, read the consent flag and write the usage ledger and cache.

More detail, data-flow diagrams and trade-offs: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Database

13 tables in `public` (`profiles`, `programs`, `workout_sessions`, `workout_sets`, `body_metrics`, `progress_photos`, `saved_meals`, `food_entries`, `user_supplements`, `daily_logs`, `recovery_checkins`, `ai_usage`, `ai_cache`) and one private Storage bucket. Every row belongs to an `auth.users` row with `ON DELETE CASCADE`. RLS is enabled on every table, `anon` has no table privileges, and composite foreign keys stop a row from pointing at another user's session, program or saved meal. ER diagram, constraints, policies and functions: [docs/DATABASE.md](docs/DATABASE.md).

## Local setup

Requirements: Node.js ≥ 20.9 (CI uses Node 22) and npm.

```bash
npm ci
cp .env.example .env.local   # optional: the app runs in demo mode without any env vars
npm run dev                  # http://localhost:3000
```

Without Supabase variables, sign-in is disabled and only demo mode is available. To use real accounts locally, create a Supabase project, apply the migrations (below) and fill in the Supabase variables in `.env.local`.

### Environment variables

All are optional. `.env.example` contains placeholders only. Never commit real values (`.env*` is gitignored, except `.env.example`).

| Variable | Used in | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server | Supabase project URL. Inlined at build time |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser | Supabase anon (public) key. Safe to expose because RLS is the gate. Inlined at build time |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only (`src/lib/supabase/admin.ts`) | Verifies access tokens, reads AI consent, writes the AI usage ledger and cache. Bypasses RLS: never expose it |
| `SUPABASE_URL` | Server only | Optional URL override for the service-role client (defaults to `NEXT_PUBLIC_SUPABASE_URL`) |
| `AI_PROVIDER` | Server only | `anthropic`, `openai` (any OpenAI-compatible endpoint) or `none`. Missing or unknown values mean AI is off |
| `AI_API_KEY` | Server only | Provider API key. Empty means AI is off |
| `AI_MODEL` | Server only | Model id. Required for `openai`; for `anthropic` it defaults to `DEFAULT_ANTHROPIC_MODEL` in `src/lib/ai/config.ts` |
| `AI_BASE_URL` | Server only | For OpenAI-compatible providers other than OpenAI. Must be `https` (plain `http` only for localhost) |
| `AI_MONTHLY_BUDGET_USD` | Server only | Global estimated spend cap per UTC month. Code default 5 |
| `AI_DAILY_REQUESTS_PER_USER` | Server only | Per-user AI requests per UTC day. Code default 20 |
| `AI_MONTHLY_REQUESTS_PER_USER` | Server only | Per-user AI requests per UTC month. Code default 200 |
| `AI_WARN_AT_FRACTION` | Server only | Show a warning once estimated spend reaches this fraction of the budget. Code default 0.8 |
| `AI_INPUT_COST_PER_MTOK`, `AI_OUTPUT_COST_PER_MTOK` | Server only | Estimated USD per million tokens, used for spend estimates. Defaults are 4 / 20 (code and `.env.example`). For models listed in `KNOWN_MODEL_PRICES` the higher of this value and the listed price is used |

### Database migrations and seed

- Migrations are plain SQL files in `supabase/migrations/`, applied in filename order: paste each file into the Supabase SQL editor, or run `supabase link --project-ref <ref>` and then `supabase db push`. See [supabase/README.md](supabase/README.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- **There is no database seed.** Demo data is generated in the browser by `src/lib/data/demo-seed.ts` when someone opens `/demo`, and it is stored only in that browser. Real accounts start empty; the `handle_new_user` trigger creates their `profiles` row on sign-up.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (Vitest, `src/**/*.test.ts`) |
| `npm run test:watch` | Unit tests in watch mode |
| `npm run test:db` | Applies a Supabase stub and the real migrations to a throwaway PostgreSQL cluster, then runs the RLS and constraint tests (`scripts/test-db.sh`). Needs PostgreSQL server binaries, or `DATABASE_URL` pointing at an empty, disposable database |
| `npm run test:e2e` | Playwright end-to-end tests. Run `npm run build` and `npx playwright install chromium` first |
| `npm run format` | Prettier |
| `npm run check` | Typecheck, lint and unit tests |

## Testing

Results observed on 2026-12-26 when this documentation was written:

| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `npx vitest run` | 36 files, 496 tests passed |
| Database / RLS tests | `npm run test:db` | 1 file, 130 tests passed (PostgreSQL 16, throwaway local cluster) |
| Typecheck | `npx tsc --noEmit` | No errors |
| Lint | `npx eslint .` | No problems reported |
| Production build | `npm run build` | Succeeded; 21 routes (19 static, 2 dynamic: `/api/coach` and `/api/coach/status`) |
| End-to-end | `npx playwright test` | Not run locally (Chromium could not be downloaded in the environment used). Runs in the CI `e2e` job: 7 desktop journeys and 1 mobile navigation test, all in demo mode |

What the tests cover:

- **Domain logic:** plan generation (day counts, equipment and limitation combinations, time budgets, volume caps), progression and plateaus, volume, nutrition targets and overrides, readiness, insights, meal suggestions, mobility, unit conversion.
- **Data layer:** `LocalDataStore` behaviour, row mappers, `SupabaseDataStore` against a fake client, the pending-sets queue, the workout start and logging flow.
- **AI coach:** request handler paths (401, 400, 403, 429, 502, 503, 200), budget caps, cache keys, providers with a mocked `fetch`, the safety screen, the summary builder and the rule-based fallback.
- **Database:** RLS isolation for every table, `anon` lockout, check constraints, cascades, the one-active-program rule, AI-table permissions, storage policies and account deletion. [tests/db/README.md](tests/db/README.md) explains what the Supabase stub does and does not cover.
- **Code coverage:** [not measured].

CI (`.github/workflows/ci.yml`) runs three jobs on every push to `main` and on pull requests: lint + typecheck + unit tests + build; database tests against a `postgres:16` service; Playwright end-to-end tests.

## Deployment

Not deployed yet. The intended setup is Vercel (Hobby plan) for the Next.js app and Supabase (Free plan) for database, auth and storage; nothing requires a paid plan. Exact steps, environment variables, a post-deploy checklist and rollback: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Privacy and security

- Row-level security on every table is the authorization boundary; hidden UI is never relied on. Storage policies limit each user to their own folder in a private bucket.
- Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY`) are read only in modules that import `server-only`, so importing them from a client component fails the build.
- The AI coach stays off unless it is configured on the server **and** the user turns on consent in Settings. It then receives the question, recent coach exchanges and a capped plain-text summary that leaves out name, email, photos, free-text notes and food names.
- Users can export all their data as JSON and delete their account from Settings.

Data inventory, threat notes and known gaps: [docs/SECURITY.md](docs/SECURITY.md).

## Known limitations and future improvements

- Not deployed. The migrations have only been run against vanilla PostgreSQL with a Supabase stub, not against a hosted Supabase project.
- No service worker: the app needs a connection to load. Only workout set logging is protected against dropped connections.
- No food database, barcode scanning, wearable integrations or notifications.
- Progress photos and AI answers need an account; demo mode uses the rule-based coach only.
- AI budget checks are not atomic across concurrent requests, and the burst limiter is in memory per server instance.
- Expired `ai_cache` rows are not cleaned up automatically.
- Next steps: deploy and verify on hosted Supabase; scheduled cleanup of expired cache rows; an atomic budget reservation in SQL; a service worker for offline loading; a food database integration.

## Project status

Portfolio project. Feature work for the first release is complete; the next step is deployment and verification on real infrastructure. History: [CHANGELOG.md](CHANGELOG.md). Case study: [docs/PORTFOLIO_CASE_STUDY.md](docs/PORTFOLIO_CASE_STUDY.md).

## License

No license has been chosen yet; all rights reserved by the author.

The bundled Inter font (`src/app/fonts/InterVariable-latin.woff2`) is licensed under the SIL Open Font License 1.1.

## Disclaimer

ELITE PERFORMANCE provides general fitness information. It is not medical advice. Calorie targets, readiness scores and one-rep-max figures are estimates. The app does not diagnose or treat any condition. Talk to a qualified professional before making significant changes to your training or diet, and stop any exercise that causes pain.
