# Architecture

This document describes the system as it is implemented in this repository. Deployment specifics are in [DEPLOYMENT.md](DEPLOYMENT.md), the schema is in [DATABASE.md](DATABASE.md), and security details are in [SECURITY.md](SECURITY.md).

## Overview

```mermaid
flowchart TB
  subgraph Browser
    Static["Static HTML from the build<br/>(/, /privacy, /login, /demo, /app/* shells)"]
    Shell["AppShell + pages (client components)"]
    Provider["DataStoreProvider<br/>src/lib/data/provider.tsx"]
    Local["LocalDataStore<br/>localStorage 'ep-demo-v1'"]
    Supa["SupabaseDataStore<br/>supabase-js, user's JWT"]
    Domain["Domain rules<br/>src/lib/domain/**"]
    Queue["Pending-writes queue<br/>localStorage 'ep-pending-sets'"]
  end
  subgraph Next["Next.js server (Node.js runtime)"]
    CoachAPI["/api/coach, /api/coach/status<br/>src/app/api/coach/**"]
  end
  subgraph Supabase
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
  Shell --> Queue --> Supa
  Supa --> GoTrue
  Supa --> REST --> PG
  Supa --> Obj
  Shell -->|"fetch with Bearer token"| CoachAPI
  CoachAPI -->|"service-role client"| GoTrue
  CoachAPI -->|"service-role client"| REST
  CoachAPI --> LLM
```

## Frontend

- **Next.js 16.5 App Router** with `cacheComponents: true` and `partialPrefetching: true` (`next.config.ts`). Tailwind CSS 4 is wired through the `@tailwindcss/turbopack` loader.
- **Static shell, client-rendered app.** The production build prerenders every page as static content; only the two coach route handlers are dynamic. Marketing pages (`/`, `/privacy`, `/login`, `/demo`) are plain static pages. Under `/app`, `src/app/app/layout.tsx` wraps the pages in `DataStoreProvider` and a `<Suspense fallback={<AppSkeleton />}>` boundary, and every page renders client components that load data in the browser. Components that read request-time values (`usePathname` in `AppShell`, `useSearchParams` in the workout logger and history pages) render inside `Suspense` boundaries, because with Cache Components the static shell is prerendered and anything that depends on the request has to sit behind Suspense.
- **Route protection** is a client-side redirect in `AppShell` (signed out → `/login`, no completed profile → `/app/onboarding`). It is navigation only. Data access is protected by RLS (see below).
- **Fonts.** Inter (variable, Latin subset) is self-hosted from `src/app/fonts` through `next/font/local`, with a system-font fallback stack, so builds never need to reach Google Fonts.
- **Charts** use Recharts wrappers in `src/components/charts`.

### Data layer: one interface, two adapters

`src/lib/data/store.ts` defines `DataStore`, the only persistence contract the UI uses (profile, programs, sessions and sets, body metrics, photos, nutrition, supplements, daily logs, recovery, export and delete). UI components never query Supabase directly.

| Adapter | When | Storage | Notes |
| --- | --- | --- | --- |
| `LocalDataStore` (`local-store.ts`) | `ep-mode` flag is `demo` and there is no Supabase session | One JSON document in `localStorage` (`ep-demo-v1`), re-read on every call | Mirrors the database rules: upserts by id or natural key, one active program, session delete cascades to sets, sets must reference an existing session. Photos throw "Progress photos need an account" |
| `SupabaseDataStore` (`supabase-store.ts`) | Supabase is configured and a session exists | Supabase Postgres + Storage | Every request carries the user's JWT. Explicit `user_id` filters are for query plans and defence in depth; RLS is the real boundary. Database errors are mapped to friendly messages |

`DataStoreProvider` picks the adapter in an effect (never during render, so server HTML and the first client render match), loads the profile once, and listens to `onAuthStateChange`. A real session always wins over the demo flag. It wraps the store in a `Proxy` so `saveProfile` and `deleteAllData` keep the provider's copy of the profile current.

Demo data comes from `demo-seed.ts`: a fictional "Demo Athlete" profile, a plan from the real generator, six weeks of sessions following double progression (with two missed sessions and the bench press deliberately stalled so plateau detection has something to report), weekly body metrics, 15 days of check-ins, a week of food entries, saved meals, supplements and daily logs. It is generated relative to today using a deterministic `noise()` function, so it always looks current.

## Backend

- **Supabase Postgres** holds all account data. Thirteen tables, all with RLS enabled. See [DATABASE.md](DATABASE.md).
- **Supabase Auth**: email + password (`signInWithPassword`, `signUp`) and email magic link (`signInWithOtp`), PKCE flow, persisted and auto-refreshing session (`src/lib/supabase/client.ts`). Confirmation and magic links redirect to `<origin>/app`. A database trigger (`handle_new_user`) creates the `profiles` row.
- **Supabase Storage**: private bucket `progress-photos`, objects at `{uid}/{uuid}.{ext}`, read through 600-second signed URLs.
- **Row-level security is the authorization boundary.** Users talk to PostgREST directly from the browser with their own JWT; policies compare `(select auth.uid())` to `user_id`. There is no custom API layer for user data.
- **Next.js route handlers exist only for the AI coach** (`/api/coach`, `/api/coach/status`). They use the service-role client (`src/lib/supabase/admin.ts`, `import "server-only"`) to validate the caller's access token with Supabase Auth, read `profiles.ai_consent`, and read and write `ai_usage` and `ai_cache`, which users cannot write themselves.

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

- Session and set ids are client-generated UUIDs (`crypto.randomUUID()`), and `saveSession` / `saveSets` are upserts on `id`, so re-sending an entry can never create a duplicate (`src/lib/training/pending-queue.ts`, `use-workout-sync.ts`).
- The revision check means an edit made while an earlier save is in flight stays queued and is sent next.
- A set delete cancels a queued upsert of the same set and vice versa, so the latest intent wins. Sets whose parent session failed to save are held back.
- After a reload, `mergePending` overlays queued writes on the server copy so unsynced edits still show.
- Starting a workout (`src/lib/training/start.ts`) fetches up to 20 sessions of history per exercise (tolerating failures, e.g. offline), prefills sets using `suggestNext`, queues the new session and sets, and primes an in-memory cache so the logger opens without waiting for a round trip.

### Plan generation

`generatePlan(profile, now)` in `src/lib/domain/training/program.ts` is pure and deterministic:

1. **Split** by number of training days: 1 → Full Body; 2 → Full Body A/B; 3 → Full Body A/B/C; 4 → Upper/Lower; 5 → body-part focus rotation; 6+ → Push/Pull/Legs ×2 (a seventh selected day becomes active recovery).
2. **Resolve slots** to the first candidate exercise allowed by the user's equipment and flagged limitations, falling back through curated substitutes. When a limitation forced a swap, the exercise gets a note saying so.
3. **Prescribe** sets, rep range, target RIR and rest from role (main, compound, isolation, core, carry, conditioning), goal and experience.
4. **Fit the time budget.** Session time is estimated as an 8-minute warm-up plus, per set, 45 s of work and the prescribed rest. `fitDay` trims priority-3 slots first, then reduces accessory sets, then drops priority-2 slots, and so on, never below three exercises. When it has to remove an exercise, it removes the one whose muscles get the most work elsewhere in the week.
5. **Balance weekly volume.** Volume counts 1 set per primary muscle and 0.5 per secondary. `capVolume` reduces sets on muscles above min(22, experience maximum), and `topUpVolume` adds a set (up to 4) to an existing isolation or core exercise for major muscles below the experience minimum, but only when the session still fits its time budget and no muscle goes over the cap. Off days become active recovery (between two training days, or every off day except one with 4+ training days) or full rest.
6. **Rationale**: up to five plain-language sentences (split, volume range and session length, goal, effort and progression, and notes about swaps or gaps).

The plan is stored as JSON in `programs.plan`. `activate_program()` swaps the active plan in one transaction.

### Nutrition targets

`calculateTargets()` in `src/lib/domain/nutrition/targets.ts`: Mifflin–St Jeor BMR × activity factor (1.2 / 1.375 / 1.55 / 1.725) = TDEE; goal adjustment (fat loss −20 %, muscle gain +10 %, recomposition −5 %, performance 0 %), with any deficit floored at max(BMR, 1200 kcal). Protein is 2.0 g/kg (fat loss, recomposition) or 1.8 g/kg, fat is max(0.7 g/kg, 20 % of kcal), carbs take the remainder, fibre is 14 g/1000 kcal and water is 35 ml/kg. Per-kg values use a reference weight capped at BMI 30 (or 120 kg without a height). An incomplete profile returns generic defaults marked `method: "default"`. `applyOverrides()` layers user-set numbers on top and recomputes carbs and fibre when only calories change. The UI labels everything as an estimate.

### Readiness

`assessReadiness()` in `src/lib/domain/recovery/readiness.ts` weights the check-in (sleep hours 15, sleep quality 20, energy 25, soreness 20 inverted, stress 20 inverted) into a 0–100 score. If the three previous check-ins average below 50 it subtracts 5. Levels: ≥ 70 train, 45–69 reduce, < 45 recover. A pain flag always returns "recover" with the score capped at 44 and advice not to train through pain. It returns up to three reasons.

### Coach request

```mermaid
sequenceDiagram
  participant UI as Coach view (browser)
  participant R as POST /api/coach
  participant SA as Supabase (service role)
  participant LLM as AI provider
  UI->>UI: demo mode or consent off → answer with rules, no request
  UI->>UI: build summary (summarizeContext, ≤ 6000 chars)
  UI->>R: Bearer token + question + last ≤ 3 AI exchanges + summary
  R->>SA: auth.getUser(token)
  alt no or invalid token
    R-->>UI: 401
  end
  R->>R: Zod-validate body (else 400)
  R->>SA: profiles.ai_consent for that user id
  alt consent false
    R-->>UI: 403 fallback no_consent
  end
  R->>R: emergency phrase screen → fixed safety reply, no model call
  R->>R: provider or ledger not configured → 503 fallback
  R->>R: in-memory burst limit (5 per 60 s per instance) → 429
  R->>SA: ai_cache lookup (user id is part of the key)
  alt cache hit
    R->>SA: record usage (cached, $0)
    R-->>UI: 200 origin cache
  end
  R->>SA: count today's and this month's requests, sum month's spend
  R->>R: refuse if a cap is hit or spend + worst-case estimate > budget → 429
  R->>LLM: system prompt + history + summary-wrapped question (20 s timeout)
  alt provider error
    R-->>UI: 502 fallback provider_error
  end
  R->>SA: insert ai_usage (tokens, estimated cost), upsert ai_cache (24 h)
  R-->>UI: 200 origin ai + usage (requestsToday, dailyLimit, warn)
  Note over UI: any fallback → rule-based answer plus a one-line reason
```

If the ledger cannot be read or written before the provider call, the handler returns 503 and makes no provider call (fail closed). All request logic lives in `src/lib/ai/handler.ts` with injected dependencies; the route files only translate between `Request`/`Response` and the handler.

## AI provider abstraction and cost control

- `AiProvider` (`src/lib/ai/providers.ts`) has one method, `complete({ system, messages, maxTokens })`, returning text plus input and output token counts. There are two implementations using plain `fetch`: Anthropic Messages (`/v1/messages`) and OpenAI-compatible chat completions (`/chat/completions`). Upstream errors become an `AiProviderError` with a fixed code (auth, rate_limited, overloaded, server, bad_request, timeout, network, refused, bad_response); upstream bodies are never surfaced or logged.
- `createProviderFromEnv` returns `null` (AI off) for a missing or unknown provider, an empty key, no model, or an `AI_BASE_URL` that is not `https` (plain `http` is allowed only for localhost).
- **Cost controls** (`src/lib/ai/budget.ts`, `config.ts`):
  - per-user daily and monthly request caps (UTC periods), counted from `ai_usage` rows where `cached = false`;
  - a global monthly spend cap, summed from `ai_usage.est_cost_usd`;
  - a **pre-flight worst-case estimate**: prompt characters ÷ 3 as input tokens (deliberately pessimistic) plus the full 2048-token output allowance, priced at the configured rate; the call is refused if it could push spend past the budget;
  - prices are never below `KNOWN_MODEL_PRICES` for listed models;
  - a warning flag once spend reaches `AI_WARN_AT_FRACTION` of the budget;
  - a 24-hour response cache keyed by `sha256(user id, model, normalized question, sha256(summary), sha256(history))`; cache hits are free and don't count against caps;
  - bounded inputs: question ≤ 1000 chars, ≤ 6 history messages of ≤ 2000 chars, summary ≤ 6000 chars, request body ≤ 32 KiB;
  - Anthropic requests ask for low effort on models that support the `effort` setting, to keep reasoning tokens down;
  - a rule-based coach (`src/lib/coach/fallback.ts`) answers whenever AI is unavailable, so the feature never depends on spending money.

## Important trade-offs

| Decision | Why | Cost |
| --- | --- | --- |
| Client-side data layer (`DataStore` in the browser) instead of server components fetching data | The same UI runs against `localStorage` in demo mode and Supabase for accounts, so the demo needs zero infrastructure; RLS lets the browser query the database safely; the build stays fully static | No server-rendered personal data; first paint shows skeletons; every page needs loading and error states |
| The browser builds the coach's context summary | It already holds the user's data (read under RLS), and the server needs no extra queries | The server cannot trust the summary, so it never uses it for identity, authorization, limits or billing: the user id comes from the verified token, consent is read from the database, caps from the service-role ledger. Editing it only changes the answer the user gets about themselves, within the same size and cost limits. The system prompt marks it as data, not instructions |
| Curated in-repo exercise library (78 exercises) instead of the wger API or dataset | wger's code is AGPL-licensed and its exercise data carries per-entry Creative Commons licences; writing original entries avoids attribution and share-alike obligations and a runtime dependency, and lets every entry carry the fields the generator needs (`avoidWith`, ordered `substitutes`, `loadIncrementKg`) | Smaller library; no images or videos |
| Self-hosted Inter via `next/font/local` | Builds work offline and in CI without fetching Google Fonts | One font file in the repo |
| Best-effort in-memory burst limiter | Cheap protection against rapid-fire requests with no extra infrastructure | On serverless, each instance has its own memory, so it is not a global limit. The durable caps are in the ledger |
| Non-atomic global budget check | Avoids a stored procedure or locking for a low-traffic app | Concurrent requests can each pass the check before either is recorded. The burst limit and the worst-case pre-flight estimate keep the overshoot small |
| Plans stored as a JSON document | The plan is generated and read as a whole and versioned (`version: 1`) | Plan contents can't be queried relationally |
| Client-generated UUIDs + upserts everywhere | Idempotent retries for the offline queue; identical behaviour in both adapters | Ids must be generated with `crypto.randomUUID()` on every insert |

## Testing strategy

- **Unit (Vitest):** pure domain modules, both storage adapters (Supabase against a fake client), the pending queue, the coach handler with injected dependencies, providers with mocked `fetch`.
- **Database (Vitest + pg):** the real migrations on PostgreSQL 16 with a minimal Supabase stub; requests are simulated by setting the JWT claims and `set local role authenticated` inside a transaction. See [DATABASE.md](DATABASE.md#how-the-rls-tests-work).
- **End-to-end (Playwright):** demo-mode journeys on desktop Chromium and a Pixel 7 profile, run in CI against a production build.

## Deployment architecture

Planned (not yet deployed): the Next.js app on Vercel (static assets on its CDN; the two coach route handlers as Node.js functions) and one Supabase project for Postgres, Auth and Storage. Environment variables are set in Vercel; `NEXT_PUBLIC_*` values are inlined at build time. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Module map (`src/`)

| Path | Contents |
| --- | --- |
| `app/` | Routes: `/` landing, `/privacy`, `/login`, `/demo`, `/app/*` (dashboard, training, training/workout, training/history, training/library, progress, nutrition, recovery, supplements, coach, onboarding, settings), `api/coach` and `api/coach/status`, `manifest.ts`, the font |
| `components/app/` | App shell, sidebar, mobile nav, demo banner, skeletons |
| `components/{dashboard,training,progress,nutrition,recovery,supplements,coach,onboarding,settings}/` | Feature views |
| `components/charts/`, `components/ui/` | Recharts wrappers and small UI primitives |
| `components/marketing/` | Landing header and footer, auth form, demo launcher |
| `lib/types.ts` | Shared domain types (metric units) |
| `lib/data/` | `DataStore` interface, `LocalDataStore`, `SupabaseDataStore`, row mappers, provider, demo flag and seed |
| `lib/domain/training/` | Exercise library, substitutions, plan generator, volume, progression, schedule helpers |
| `lib/domain/nutrition/` | Targets, overrides, macro sums, meal ideas and suggester |
| `lib/domain/recovery/` | Readiness, mobility routines |
| `lib/domain/supplements/` | Supplement information |
| `lib/domain/coach/` | Context loading and rule-based insights and weekly summary |
| `lib/domain/units.ts` | Metric/imperial conversion and formatting |
| `lib/ai/` | Server-side coach: config, providers, budget and ledger, cache keys, burst limiter, safety screen, request handler, production wiring |
| `lib/coach/` | Browser-side coach: summary builder, rule-based answers, API client, conversation storage (`sessionStorage`) |
| `lib/training/` | Workout start, logger helpers, pending-writes queue and sync hook, rest timer |
| `lib/nutrition-ui/`, `lib/profile/` | View helpers, profile schema, onboarding draft storage |
| `lib/supabase/` | Browser client (anon key) and server-only admin client (service role) |
