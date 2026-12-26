# ELITE PERFORMANCE: case study

## 1. Project summary

ELITE PERFORMANCE is a web app for people who train on their own and want one place for their plan, workout log, nutrition and recovery. It generates a weekly training plan from a profile, logs workouts with progression suggestions, estimates nutrition targets, scores daily readiness, and offers a coach that works without AI and can optionally use one. It is a solo portfolio project built with Next.js 16, TypeScript and Supabase. It is not deployed yet and has no users; a demo mode with synthetic data runs entirely in the browser.

## 2. Problem

Self-coached lifters typically split their training across a program from somewhere, a notes app or spreadsheet for logging, a calorie tracker, and nothing for recovery. Because the data is scattered, no tool can connect "this lift has stalled" with "sleep has been short and protein is low". Generic programs also ignore the equipment people have, how many days and minutes they can train, and movements they want to avoid.

## 3. Solution

- One data model (`src/lib/types.ts`) for profile, plan, sessions and sets, body metrics, food, supplements and recovery.
- A deterministic plan generator that respects equipment, limitations, schedule and session length, and explains its choices.
- A fast logger that prefills from history and suggests the next load or rep target using double progression.
- Nutrition targets and readiness scores computed with documented formulas and always labelled as estimates.
- A coach whose default answers are rules over the user's own data, so it costs nothing and can be tested; an AI model can be added behind consent, caps and a cache.
- Privacy built in: database row-level security, export and account deletion.

## 4. Key features (implemented)

- Onboarding and plan generation (1–7 training days, 78-exercise library written for the project, substitutions, time budget, weekly volume balancing, rationale).
- Workout logger with rest timer, swaps, warm-up sets, progression suggestions and offline-safe autosave.
- Progress analytics: strength (e1RM and PRs), weekly volume per muscle, body measurements, nutrition; progress photos for accounts.
- Nutrition targets with overrides, quick add, saved meals, water, diet- and allergen-filtered meal ideas.
- Recovery check-in → readiness estimate with reasons; mobility routines.
- Supplement tracking with information cards and in-app reminders.
- Customizable dashboard.
- Coach: rule-based insights, weekly summary and Q&A; optional AI answers (Anthropic or OpenAI-compatible).
- Demo mode with six weeks of generated history; email/password and magic-link accounts; JSON export; account deletion.

Not implemented: service worker / offline page loads, notifications, food database, wearables. See [FEATURES.md](FEATURES.md).

## 5. Architecture

```mermaid
flowchart LR
  UI["Client components (/app)"] --> DS["DataStore interface"]
  DS --> L["LocalDataStore<br/>(demo, localStorage)"]
  DS --> S["SupabaseDataStore<br/>(user's JWT)"]
  S --> PG[("Supabase Postgres<br/>RLS on every table")]
  S --> ST["Supabase Storage<br/>(private bucket)"]
  UI --> D["Pure domain rules<br/>src/lib/domain"]
  UI -->|"Bearer token + summary"| API["Next.js route handler<br/>/api/coach"]
  API -->|"service role:<br/>token check, consent,<br/>ledger, cache"| PG
  API -->|"consent + within caps"| LLM["AI provider"]
```

The pages are prerendered as a static shell; data loads in the browser through the `DataStore` interface. With an account, the browser queries Supabase directly with the user's token, and PostgreSQL row-level security is the authorization boundary. The only server code is the AI coach's route handlers. Business rules are pure TypeScript functions with unit tests. Details: [ARCHITECTURE.md](ARCHITECTURE.md).

## 6. Engineering challenges

**Offline-safe workout autosave.** A gym is a bad place for network connections, and losing a logged set is the worst failure for this kind of app. Every edit is written to a `localStorage` queue before it is sent (`src/lib/training/pending-queue.ts`). Entries are keyed by record and carry a revision number; a successful flush removes an entry only if its revision hasn't changed in the meantime, so an edit made during an in-flight save isn't lost. Session and set ids are client-generated UUIDs and every write is an upsert, so retries can't create duplicates. Sessions flush before their sets, sets whose session failed are held back, and a delete cancels a queued upsert of the same set. Failed writes retry on the `online` event, every 15 seconds and when the page is hidden, and `mergePending` overlays unsynced edits after a reload. The queue is a pure module with injected storage, which made the edge cases unit-testable.

**Proving row-level security without Supabase.** RLS is the whole authorization model, so it had to be tested against real PostgreSQL, but the tests also had to run in CI with no Supabase account. `tests/db/supabase-stub.sql` recreates just enough of Supabase (roles, `auth.users`, `auth.uid()` reading the same request settings PostgREST sets, the storage tables and `storage.foldername()`, Supabase-style default grants) for the real migrations to run unchanged on vanilla PostgreSQL 16. Each test sets the JWT claims and `set local role authenticated` inside a transaction, the same way PostgREST does, and rolls back. 130 tests cover isolation on every table, `anon` lockout, constraints, cascades, the AI tables, storage policies and account deletion. The stub's limits are documented rather than hidden ([DATABASE.md](DATABASE.md#how-the-rls-tests-work)).

**AI cost caps that fail closed.** The coach could otherwise run up a bill. Per-user daily and monthly caps and a global monthly budget are computed from a usage ledger that users can read but not write. Before each call, the handler estimates the worst case (a pessimistic 3 characters per token for the prompt plus the full output allowance) and refuses if that could cross the budget. Prices are never lower than the list price for known models. If the ledger can't be read or written, there is no provider call. Replies are cached for 24 hours under a key that includes the user id and hashes of the summary and history, so a cached answer can't be served to another user or describe stale data. Every refusal falls back to the rule-based coach. The handler takes all dependencies as parameters, so each status path is unit-tested without the network.

**Building on Next.js 16 with Cache Components.** With `cacheComponents` enabled, pages are prerendered as a static shell and anything that reads request-time data must sit inside a `Suspense` boundary; route handlers can't use the `runtime` or `dynamic` segment exports. The app shell (which uses `usePathname`) and the pages that read search params are wrapped in Suspense with skeleton fallbacks, and the coach routes rely on the default Node.js runtime (needed for `node:crypto` and the service-role client). The production build lists 19 static routes and only the 2 coach routes as dynamic.

**Deterministic plan generation under a time budget.** The generator maps a split onto the user's weekdays, resolves each template slot to an exercise they can do, and prescribes sets, reps, RIR and rest. It then has to make sessions fit the stated minutes without wrecking weekly balance: when it removes an exercise, it removes the one whose muscles get the most work elsewhere in the week. A second pass caps weekly sets per muscle, and a third adds sets to under-trained muscles only if the session still fits. The function is pure and deterministic, so tests can sweep combinations of day counts, equipment and limitations.

**A demo with zero infrastructure.** Reviewers shouldn't need an account or a backend. Because the UI only talks to the `DataStore` interface, a second adapter backed by `localStorage` gives the whole app (except photos and AI) a working demo. The local adapter mirrors database behaviour (upserts, one active program, cascading deletes, sets requiring a session) so the UI behaves the same in both modes. The demo seed uses the real plan generator and follows double progression over six weeks, with one lift deliberately stalled so plateau detection has something to report.

## 7. Technical decisions

- **Client-side data layer + RLS** instead of server components fetching data: one UI for demo and accounts, a fully static build, and authorization enforced in the database. Trade-off: skeleton loading states on every page and no server-rendered personal data.
- **Untrusted client-built coach summary:** the browser already has the data, so it builds the summary; the server never uses it for identity, consent, limits or billing.
- **Original exercise library** instead of the wger API or dataset: wger's code is AGPL-licensed and its exercise data carries per-entry Creative Commons licences, so writing original entries avoids attribution and share-alike obligations and a runtime dependency, and lets each entry carry generator-specific fields (`avoidWith`, ordered `substitutes`, `loadIncrementKg`).
- **Provider abstraction over `fetch`:** two small adapters (Anthropic, OpenAI-compatible) with fixed error codes; no SDK.
- **Self-hosted Inter** through `next/font/local` so builds never depend on Google Fonts.
- **Known compromises:** in-memory burst limiter per server instance; non-atomic budget check; plans stored as JSON documents.

## 8. Testing and security

- **Observed on 2026-12-26:** 496 unit tests in 36 files passed (`npx vitest run`); 130 database tests passed (`npm run test:db`); `tsc --noEmit` and ESLint reported no problems; `npm run build` succeeded.
- **End-to-end:** 7 desktop journeys and 1 mobile navigation test (Playwright, demo mode) run in the CI `e2e` job; they were not run in the environment where this document was written.
- **CI:** three GitHub Actions jobs on every push to `main` and pull request (checks + build, database tests on `postgres:16`, Playwright).
- **Protections:** RLS on all 13 tables; `anon` with no table privileges; composite same-owner foreign keys; private photo bucket with per-user folder policies and signed URLs; server-only secrets enforced by `import "server-only"`; Zod validation and size limits on the coach API; consent checked on the server; per-user and global AI caps; an emergency-phrase screen that answers without a model; export and account deletion. Gaps are listed in [SECURITY.md](SECURITY.md#known-gaps).
- **Coverage percentage:** [not measured].

## 9. Performance and cost

Measured on 2026-12-26 from a local production build (`npm run build`):

| Measurement | Value |
| --- | --- |
| Routes | 21: 19 prerendered static, 2 dynamic (`/api/coach`, `/api/coach/status`) |
| Client JavaScript in `.next/static/chunks` (all routes combined, not per page) | 41 files, about 2,182 KiB uncompressed; about 640 KiB when all files are concatenated and gzipped |
| CSS | 1 file, 59,031 bytes uncompressed |
| Unit test run (`npx vitest run`) | 3.03 s for 496 tests (one machine, indicative only) |
| Database test run | 421 ms for 130 tests, excluding cluster setup (indicative only) |

Not measured: per-route first-load JavaScript, Lighthouse scores, Core Web Vitals, API latency, real-world AI cost: [not measured].

Cost:

- Demo mode: $0, no infrastructure.
- Planned hosting on Supabase Free and Vercel Hobby: $0 within their limits (estimate; plan terms checked on 2026-12-26 and subject to change).
- AI: optional and off by default. Spend is bounded by the app's estimated caps (default `AI_MONTHLY_BUDGET_USD=5`) and by a provider-side spending limit. Actual spend: [not measured].

## 10. What I learned

[Author: personalize this section]

- Treating the database as the authorization layer only works if it is tested like code; policies, grants and foreign keys can only be checked by running the real migrations against real PostgreSQL, which mocks can't do.
- Designing writes as idempotent upserts with client-generated ids makes offline retry logic much simpler than tracking what has already been sent.
- Cost controls for an LLM feature need a pessimistic estimate before the call and a fail-closed default when the accounting is unavailable.
- Keeping business rules pure and framework-free made the most important logic (plans, progression, nutrition, readiness) the easiest to test.
- A new framework version can change basic assumptions (here, Cache Components and Suspense requirements); reading the version's own documentation beat relying on older patterns.
- A storage interface with two adapters paid for itself: it gave the project a zero-cost demo and made UI behaviour consistent across modes.

## 11. Future work

1. Deploy to Supabase and Vercel and run the post-deploy checklist, including a two-account RLS check on the hosted project.
2. Make the AI budget check atomic (reserve spend in a SQL function) and add a scheduled cleanup of expired `ai_cache` rows.
3. Add a service worker so the app loads offline, not just set logging.
4. Add a nonce-based Content-Security-Policy on top of the baseline security headers.
5. Add a food database or barcode lookup.
6. Measure performance (Lighthouse, per-route bundle size) and add automated bundle and dependency checks to CI.
