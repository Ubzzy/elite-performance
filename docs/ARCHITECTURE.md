# Architecture

This document describes the system as implemented on 2026-12-26 (commit `db56640`). Decisions are recorded as ADRs in [decisions/](decisions/README.md); deployment is in [DEPLOYMENT.md](DEPLOYMENT.md), the schema in [DATABASE.md](DATABASE.md), security in [SECURITY.md](SECURITY.md) and the visual system in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

## Overview

```mermaid
flowchart TB
  subgraph Browser
    Static["Prerendered shells<br/>(/, /privacy, /login, /demo, /app/*)"]
    Shell["AppShell + pages (client components)"]
    Provider["DataStoreProvider<br/>src/lib/data/provider.tsx"]
    Local["LocalDataStore<br/>localStorage 'ep-demo-v1'"]
    Supa["SupabaseDataStore<br/>supabase-js, user's JWT"]
    Domain["Domain rules<br/>src/lib/domain/**"]
    Research["Research registry + evidence notes<br/>src/lib/research"]
    Foods["Food dataset (lazy import)<br/>foods/foods.json — 252 foods (CNF 2026)"]
    Queue["Pending-writes queue<br/>localStorage 'ep-pending-sets'"]
  end
  subgraph Next["Next.js server (Node.js runtime)"]
    CoachAPI["/api/coach, /api/coach/status<br/>src/app/api/coach/**"]
  end
  subgraph Supabase["Supabase (not yet connected to the deployment)"]
    GoTrue["Auth"]
    REST["PostgREST"]
    PG[("PostgreSQL + RLS")]
    Obj["Storage: progress-photos (private)"]
  end
  LLM["Anthropic Messages API<br/>or OpenAI-compatible API"]

  Static --> Shell --> Provider
  Provider -->|"demo flag"| Local
  Provider -->|"Supabase session"| Supa
  Shell --> Domain
  Shell --> Research
  Shell --> Foods
  Shell --> Queue --> Supa
  Supa --> GoTrue
  Supa --> REST --> PG
  Supa --> Obj
  Shell -->|"fetch with Bearer token"| CoachAPI
  CoachAPI -->|"service-role client"| GoTrue
  CoachAPI -->|"service-role client"| REST
  CoachAPI -->|"evidence built from registry"| Research
  CoachAPI --> LLM
```

## Frontend

- **Next.js 16.5 App Router** with `cacheComponents: true` and `partialPrefetching: true` (`next.config.ts`); Tailwind CSS 4 through the `@tailwindcss/turbopack` loader ([ADR 0012](decisions/0012-cache-components-static-shells.md)).
- **Static shells, client-rendered data.** The production build prerenders 21 of 23 route entries; only the two coach route handlers are dynamic. `src/app/app/layout.tsx` wraps `/app/*` in `DataStoreProvider` and `<Suspense fallback={<AppSkeleton />}>`. Components that read request-time values (`usePathname` in `AppShell`; `useSearchParams` in the workout page, history, progress tabs, muscle map and exercise dialog) render inside `Suspense` boundaries with page-shaped skeletons.
- **Route protection** is a client-side redirect in `AppShell` (signed out → `/login`, no completed profile → `/app/onboarding`). It is navigation only; RLS protects data.
- **Fonts:** Inter (variable, Latin subset) self-hosted through `next/font/local`.
- **Charts:** Recharts wrappers in `src/components/charts`; custom SVG for the muscle map, ring progress and macro donut.
- **Motion:** CSS only, with a global reduced-motion rule ([ADR 0011](decisions/0011-css-only-motion.md)).

### Data layer: one interface, two adapters

`src/lib/data/store.ts` defines `DataStore`, the only persistence contract the UI uses: profile; active program, `activateProgram` and `updateProgram` (plan edits, pause, customization flag); sessions and sets; exercise history; body metrics; photos; food entries and saved meals; supplements; daily logs; recovery check-ins; export and delete ([ADR 0001](decisions/0001-client-side-datastore.md)).

| Adapter                                   | When                                                      | Storage                                                                   | Notes                                                                                                                                                                                                  |
| ----------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `LocalDataStore` (`local-store.ts`)       | `ep-mode` flag is `demo` and there is no Supabase session | One JSON document in `localStorage` (`ep-demo-v1`), re-read on every call | Mirrors the database rules: upserts by id or natural key, one active program, session delete cascades to sets, sets must reference an existing session. Photos throw "Progress photos need an account" |
| `SupabaseDataStore` (`supabase-store.ts`) | Supabase is configured and a session exists               | Supabase Postgres + Storage                                               | Every request carries the user's JWT. Explicit `user_id` filters are for query plans and defence in depth; RLS is the real boundary. Database errors are mapped to friendly messages                   |

`DataStoreProvider` picks the adapter in an effect (never during render), loads the profile once and listens to `onAuthStateChange`. A real session always wins over the demo flag.

Demo data comes from `demo-seed.ts`: a fictional profile, a plan from the real generator, six weeks of sessions following double progression (two missed sessions; bench press deliberately stalled so plateau detection has a case), weekly body metrics, 15 days of check-ins, a week of food entries (with provenance), saved meals, supplements and daily logs, generated relative to today with a deterministic `noise()` function.

## Backend

- **Supabase Postgres:** 13 tables, all with RLS, defined in five migrations ([DATABASE.md](DATABASE.md)).
- **Supabase Auth:** email + password, and an email magic link that stays hidden unless `NEXT_PUBLIC_AUTH_MAGIC_LINK=on`; PKCE flow, persisted and auto-refreshing session (`src/lib/supabase/client.ts`). A trigger (`handle_new_user`) creates the `profiles` row.
- **Supabase Storage:** private bucket `progress-photos`, objects at `{uid}/{uuid}.{ext}`, read through 600-second signed URLs.
- **Row-level security is the authorization boundary** ([ADR 0002](decisions/0002-rls-authorization-boundary.md)). The browser talks to PostgREST with the user's JWT; there is no custom API for user data.
- **Next.js route handlers exist only for the AI coach.** They use the service-role client (`src/lib/supabase/admin.ts`, `import "server-only"`) to validate the caller's token, read `profiles.ai_consent`, and read and write `ai_usage` and `ai_cache`.

The live deployment is connected to a hosted Supabase project (migrations 1–5 applied); demo mode still runs without it. The AI coach routes are not configured.

## Main data flows

### Sign-in and store selection

```mermaid
sequenceDiagram
  participant U as User
  participant P as DataStoreProvider
  participant A as Supabase Auth
  participant DB as PostgREST + RLS
  U->>A: signInWithPassword / signUp / signInWithOtp
  A-->>P: onAuthStateChange(SIGNED_IN, session)
  P->>P: clear demo flag, new SupabaseDataStore(client, user.id)
  P->>DB: select profiles where id = uid (JWT attached)
  DB-->>P: own profile row only
  alt no profile or onboarding incomplete
    P-->>U: AppShell redirects to /app/onboarding
  else
    P-->>U: status "ready", render /app
  end
```

Without Supabase variables, `isSupabaseConfigured()` is false, sign-in is disabled, and `/demo` sets `ep-mode=demo` and seeds `LocalDataStore` if it is empty.

### Workout logging (offline-safe autosave)

```mermaid
sequenceDiagram
  participant L as Workout logger
  participant Q as Pending queue (localStorage)
  participant S as DataStore
  L->>Q: enqueue(op) with key and rev+1
  Note over L,Q: edits debounced 800 ms, completed sets sent immediately
  L->>S: flushQueue: sessions first, then sets in one batch, then deletes
  alt success
    S-->>L: ok
    L->>Q: markFlushed (only if rev unchanged since send)
  else network or server error
    S-->>L: error
    L->>Q: markFailed (attempts+1, entry kept)
    Note over L,Q: retried on 'online', every 15 s, and when the page is hidden
  end
```

- Session and set ids are client-generated UUIDs and saves are upserts on `id`, so a retry can't create a duplicate ([ADR 0007](decisions/0007-offline-safe-autosave.md)).
- The revision check keeps an edit made during an in-flight save queued. A set delete cancels a queued upsert of the same set and vice versa; sets whose session failed are held back. After a reload, `mergePending` overlays queued writes.
- Starting a workout (`src/lib/training/start.ts`) fetches up to 20 sessions of history per exercise, prefills sets with `suggestNext`, queues the new session and primes an in-memory cache so the logger opens without a round trip.
- Editing a past workout (`history-edit.tsx`, pure helpers in `src/lib/training/history-edits.ts`) validates a draft and saves through the `DataStore` directly, not through the queue.

### Plan generation and editing

`generatePlan(profile, now)` in `src/lib/domain/training/program.ts` is pure and deterministic:

1. **Split** by number of training days: 1–3 → Full Body (A/B/C); 4 → Upper/Lower; 5 → body-part focus rotation; 6+ → Push/Pull/Legs ×2 (a seventh day becomes active recovery).
2. **Resolve slots** to the first exercise allowed by equipment and flagged limitations, falling back through curated substitutes; a forced swap gets a note.
3. **Prescribe** sets, rep range, target RIR and rest from role, goal and experience.
4. **Fit the time budget:** session time is an 8-minute warm-up plus, per set, 45 s of work and the prescribed rest. `fitDay` trims low-priority slots and accessory sets first; when it must remove an exercise, it removes the one whose muscles get the most work elsewhere in the week.
5. **Balance weekly volume** (1 set per primary muscle, 0.5 per secondary): cap muscles above min(22, experience maximum); add a conditioning finisher for general fitness; `balanceGroups` brings the weekly sets of eight pooled groups (chest, back, side delts, biceps, triceps, quads, hamstrings, glutes; `TARGET_GROUPS` in `volume.ts`) into the experience range where the weekly time allows, one set at a time for the group furthest below its minimum (on an exercise that already trains it, otherwise as a new exercise on a suitable day), paying for it when a session is full by trimming sets from exercises whose muscles stay at or above their minimum, and never past a group's maximum; give up to four priority muscles up to 2 extra weekly sets within the caps.
6. **Rationale:** up to five plain-language sentences, naming any group left below its minimum.

Tests in `program.test.ts` run every level × 2–6 days × 45–90 minutes × goal with a full gym and with home dumbbells and a bench. Maximums always hold. Two cases are documented exceptions to the minimum: not enough weekly time (for example intermediate or advanced on 2 days), and dumbbells and a bench at home (up to 2.5 sets short). `substitutions.test.ts` checks that every exercise needing equipment has a substitute that works without at least one item of that equipment.

The plan is stored as JSON in `programs.plan`; `activate_program()` swaps the active plan in one transaction. The **plan editor** (`src/components/plan-editor`) works on a copy using pure, immutable operations in `src/lib/training/plan-edits.ts` (`moveExercise`, `swapExercise`, `addExercise`, `removeExercise`, `updatePrescription`, `moveDay`), each returning a new plan with recomputed minutes and weekly volume. `planWarnings` flags sessions more than 10 minutes over the chosen length, muscles above 22 weekly sets and empty training days. `fitSessionLength` re-fits every training day to 45, 60, 75 or 90 minutes with the generator's own `fitPlanToSessionLength`, keeping swaps, moved days and custom sets instead of regenerating; the editor shows a per-day preview first and offers Undo. It doesn't change the profile's session length, and because the plan doesn't store its own length, the editor's over-time warnings use the profile's value after saving. Saving calls `updateProgram` with `customized: true`.

### Muscle map

`computeMuscleActivity(sessions, range)` (`src/lib/domain/training/muscle-activity.ts`) counts completed, non-warm-up sets in finished sessions whose local start date is in the range: primary muscles 1 set, secondary 0.5; conditioning and mobility excluded. The weekly average is compared with the experience-based typical range to give a level 0–4, which drives the fill of the original SVG figure (`src/components/muscle-map`). The page reads `?range=` and `?muscle=` from the URL. See [ADR 0008](decisions/0008-svg-muscle-map-weighted-activity.md).

### Nutrition targets and food logging

`calculateTargets()` (`src/lib/domain/nutrition/targets.ts`): Mifflin–St Jeor BMR × activity factor (1.2 / 1.375 / 1.55 / 1.725) = TDEE, then a goal adjustment (fat loss −20 %, muscle gain +10 %, recomposition −5 %, strength +5 %, performance and general fitness 0 %), with any deficit floored at max(BMR, 1200 kcal). Protein: 2.0 g/kg (fat loss, recomposition), 1.8 g/kg (muscle gain, strength, performance), 1.6 g/kg (general fitness). Fat is max(0.7 g/kg, 20 % of kcal), carbs take the remainder, fibre is 14 g/1000 kcal and water about 35 ml/kg. Per-kg values use a reference weight capped at BMI 30. `applyOverrides()` layers user-set numbers on top. Everything is labelled as an estimate.

Food entries record their provenance (`source`: `database`, `label`, `estimate`, `user`; plus `foodRef` and `portionGrams` for database foods). Food search loads `foods.json` with a dynamic import, normalizes case and accents, and ranks exact > prefix > word prefix > contains. The dataset holds 252 common foods built from Health Canada's Canadian Nutrient File 2026 (about 91 KB, loaded only when food search opens; [ADR 0010](decisions/0010-canadian-nutrient-file.md), [data/FOODS.md](data/FOODS.md)). The UI shows provenance as "Verified · database", "Verified · label", "User-entered" or "Estimate" (`PROVENANCE_LABEL` in `src/lib/nutrition-ui/food-log.ts`).

### Readiness

`assessReadiness()` (`src/lib/domain/recovery/readiness.ts`) weights the check-in (sleep hours 15, sleep quality 20, energy 25, soreness 20 inverted, stress 20 inverted) into a 0–100 score, subtracts 5 when the three previous check-ins average below 50, and maps ≥ 70 to train, 45–69 to reduce and < 45 to recover. A pain flag always returns "recover" (score capped at 44) with advice not to train through pain.

### Coach request

```mermaid
sequenceDiagram
  participant UI as Coach view (browser)
  participant R as POST /api/coach
  participant SA as Supabase (service role)
  participant LLM as AI provider
  UI->>UI: demo mode or consent off → rule-based answer with registry citations, no request
  UI->>UI: build summary (summarizeContext, ≤ 6000 chars)
  UI->>R: Bearer token + question + last ≤ 3 AI exchanges + summary
  R->>SA: auth.getUser(token)
  alt no or invalid token
    R-->>UI: 401
  end
  R->>R: Zod-validate body (else 400)
  R->>SA: profiles.ai_consent
  alt consent false
    R-->>UI: 403 fallback no_consent
  end
  R->>R: emergency phrase screen → fixed safety reply, no model call
  R->>R: provider or ledger not configured → 503 fallback
  R->>R: burst limit (5 per 60 s per instance) → 429
  R->>R: retrieve ≤ 5 evidence notes for the question (keyword matcher, registry only)
  R->>SA: ai_cache lookup (key includes user id and the supplied source ids)
  alt cache hit
    R->>SA: record usage (cached, $0)
    R-->>UI: 200 origin cache, reply re-validated
  end
  R->>SA: count today's and this month's requests, sum month's spend
  R->>R: refuse if a cap is hit or spend + worst-case estimate > budget → 429
  R->>LLM: system prompt + history + summary + evidence block (20 s timeout)
  alt provider error
    R-->>UI: 502 fallback provider_error
  end
  R->>SA: insert ai_usage, upsert ai_cache (24 h)
  R->>R: validateCitations: keep only supplied registry ids, strip links
  R-->>UI: 200 origin ai + citations {id, title, url} from the registry + usage
  Note over UI: any fallback → rule-based answer plus a one-line reason
```

If the ledger can't be read or written before the provider call, the handler returns 503 and makes no provider call (fail closed). All request logic is in `src/lib/ai/handler.ts` with injected dependencies; the route files only translate `Request`/`Response`. Citation rules: [ADR 0006](decisions/0006-verified-citation-registry.md).

## AI provider abstraction and cost control

- `AiProvider` (`src/lib/ai/providers.ts`): one method, `complete({ system, messages, maxTokens })`, returning text and token counts. Two `fetch` implementations: Anthropic Messages (`/v1/messages`) and OpenAI-compatible chat completions. Upstream errors become an `AiProviderError` with a fixed code; upstream bodies are never surfaced or logged.
- `createProviderFromEnv` returns `null` (AI off) for a missing or unknown provider, an empty key, no model, or an `AI_BASE_URL` that is not `https` (plain `http` only for localhost).
- **Cost controls** ([ADR 0005](decisions/0005-ai-provider-budget-cache.md)): per-user daily and monthly request caps and a global monthly spend cap from the `ai_usage` ledger; a worst-case pre-flight estimate (prompt characters ÷ 3 plus the full 2048-token output allowance); prices never below `KNOWN_MODEL_PRICES` for listed models; a warning at `AI_WARN_AT_FRACTION`; a 24-hour per-user cache; bounded inputs (question ≤ 1000 chars, ≤ 6 history messages of ≤ 2000 chars, summary ≤ 6000 chars, evidence ≤ 4500 chars built on the server, body ≤ 32 KiB); low reasoning effort on Anthropic models that support it; and a rule-based fallback so the feature never depends on spending money.

## Important trade-offs

| Decision                                                          | Why                                                                                                   | Cost                                                                                                                                        |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Client-side data layer instead of server components fetching data | One UI for a zero-infrastructure demo and real accounts; RLS makes browser queries safe; static build | No server-rendered personal data; skeletons on first paint; every page needs loading and error states                                       |
| The browser builds the coach's context summary                    | It already holds the user's data; no extra server queries                                             | The server never trusts it for identity, authorization, limits or billing; the prompt marks it as data                                      |
| Curated exercise library (78) instead of wger                     | No licence obligations or runtime dependency; generator-specific fields                               | Smaller library; no media ([ADR 0003](decisions/0003-curated-exercise-library.md), [0009](decisions/0009-no-third-party-exercise-media.md)) |
| Citations limited to a hand-checked registry                      | No fabricated or unverifiable references reach the user                                               | Limited coverage; manual upkeep                                                                                                             |
| Original SVG anatomy                                              | No image licence; accessible, per-muscle controls                                                     | Hand-drawn shapes; small regions on phones                                                                                                  |
| Best-effort in-memory burst limiter                               | Cheap, no extra infrastructure                                                                        | Not global on serverless; the durable caps are in the ledger                                                                                |
| Non-atomic global budget check                                    | No stored procedure or locking for a low-traffic app                                                  | Concurrent requests can overshoot slightly                                                                                                  |
| Plans stored as a JSON document                                   | Generated, edited and read as a whole; versioned (`version: 1`)                                       | Not queryable relationally                                                                                                                  |
| Client-generated UUIDs + upserts                                  | Idempotent retries; identical behaviour in both adapters                                              | Every insert must generate an id                                                                                                            |
| supabase-js in every app page                                     | One code path for both modes                                                                          | About 243 KiB of uncompressed JavaScript loaded in demo mode where it isn't used                                                            |

## Testing strategy

- **Unit (Vitest, 833 tests in 60 files on 2026-12-26):** pure domain modules, plan and history edit operations, muscle activity, both storage adapters, the pending queue, the coach handler with injected dependencies, providers with mocked `fetch`, evidence retrieval and citation validation, the research registry, food search and the food build script.
- **Database (Vitest + pg, 141 tests):** the real migrations on PostgreSQL 16 with a minimal Supabase stub ([ADR 0004](decisions/0004-rls-tests-on-vanilla-postgres.md), [DATABASE.md](DATABASE.md#how-the-rls-tests-work)).
- **End-to-end (Playwright, CI):** demo-mode journeys on desktop Chromium and a Pixel 7 profile against a production build, plus axe-core accessibility checks on 10 pages ([ACCESSIBILITY.md](ACCESSIBILITY.md)). `key-journey.spec.ts` (desktop) goes through setup again skipping optional steps, generates a new plan, logs a set and finishes, checks that the muscle map's total sets and the progress session count go up, quick-adds food and checks the dashboard calories ring. The latest run (`abd1021`) had 22 passed, 0 failed, 4 skipped ([STATUS.md](STATUS.md#testing-status)).
- **CI dependency check:** the first CI job runs `npm audit --omit=dev --audit-level=high` before typecheck, lint, unit tests and build.

## Deployment architecture

Deployed on Vercel at <https://elite-performance-ashy.vercel.app>: static assets and prerendered shells on its CDN, and the two coach route handlers as Node.js functions. One hosted Supabase project provides Postgres, Auth and Storage, with environment variables set in Vercel (`NEXT_PUBLIC_*` values are inlined at build time). See [DEPLOYMENT.md](DEPLOYMENT.md).

## Module map (`src/`)

| Path                                                                                                 | Contents                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`                                                                                               | Routes: `/`, `/privacy`, `/login`, `/demo`, `/app/*` (dashboard, training, training/edit, training/workout, training/history, training/library, training/muscles, progress, nutrition, recovery, supplements, coach, onboarding, settings), `api/coach`, `api/coach/status`, manifest, icon, font |
| `components/app/`                                                                                    | Shell, sidebar, mobile header and tab bar, demo banner, page header, skeletons                                                                                                                                                                                                                    |
| `components/{dashboard,training,progress,nutrition,recovery,supplements,coach,onboarding,settings}/` | Feature views                                                                                                                                                                                                                                                                                     |
| `components/muscle-map/`                                                                             | Anatomy paths, the interactive map, legend, detail panel, page and dashboard card                                                                                                                                                                                                                 |
| `components/plan-editor/`                                                                            | Plan editor, day editor, exercise rows, exercise picker                                                                                                                                                                                                                                           |
| `components/exercise-library/`                                                                       | Library filters, tiles, badges, URL-driven detail dialog                                                                                                                                                                                                                                          |
| `components/research/`                                                                               | Source list for citations                                                                                                                                                                                                                                                                         |
| `components/charts/`, `components/ui/`                                                               | Recharts wrappers and theme; UI primitives                                                                                                                                                                                                                                                        |
| `components/marketing/`                                                                              | Landing header and footer, auth form, demo launcher, product preview                                                                                                                                                                                                                              |
| `lib/types.ts`                                                                                       | Shared domain types (metric units)                                                                                                                                                                                                                                                                |
| `lib/data/`                                                                                          | `DataStore`, both adapters, mappers, provider, demo flag and seed                                                                                                                                                                                                                                 |
| `lib/domain/training/`                                                                               | Exercise library, substitutions, plan generator, volume, muscle activity, progression, schedule                                                                                                                                                                                                   |
| `lib/domain/nutrition/`                                                                              | Targets, overrides, meal ideas, food dataset loader and search (`foods/`)                                                                                                                                                                                                                         |
| `lib/domain/recovery/`, `lib/domain/supplements/`, `lib/domain/coach/`                               | Readiness, mobility; supplement information; insights and weekly summary                                                                                                                                                                                                                          |
| `lib/domain/units.ts`                                                                                | Metric/imperial conversion                                                                                                                                                                                                                                                                        |
| `lib/research/`                                                                                      | Source registry, evidence notes, research doc renderer                                                                                                                                                                                                                                            |
| `lib/ai/`                                                                                            | Server-side coach: config, providers, budget, cache keys, burst limiter, safety screen, citations, handler, wiring                                                                                                                                                                                |
| `lib/coach/`                                                                                         | Browser-side coach: summary builder, evidence retrieval, rule-based answers, API client, conversation storage                                                                                                                                                                                     |
| `lib/training/`                                                                                      | Workout start, logger helpers, pending queue and sync hook, rest timer, live PRs, plan edits, history edits, unsaved-changes guard                                                                                                                                                                |
| `lib/nutrition-ui/`, `lib/profile/`                                                                  | Nutrition and recovery view helpers, food log helpers; profile schema and onboarding draft                                                                                                                                                                                                        |
| `lib/supabase/`                                                                                      | Browser client (anon key) and server-only admin client                                                                                                                                                                                                                                            |

Scripts: `scripts/build-research-doc.mjs` (renders [RESEARCH_SOURCES.md](RESEARCH_SOURCES.md)), `scripts/build-food-db.mjs` (food dataset), `scripts/test-db.sh` (database tests).
