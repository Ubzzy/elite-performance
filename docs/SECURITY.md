# Security and privacy

This document describes what ELITE PERFORMANCE stores, where it goes, and how it is protected, based on the code in this repository on 2026-12-26. The app is deployed on Vercel and connected to a hosted Supabase project, with demo mode still available; no AI provider is connected, so the AI sections describe implemented code that is not live. Account features are live but haven't been checked from the browser yet. See [DEPLOYMENT.md](DEPLOYMENT.md) and [STATUS.md](STATUS.md).

## Data inventory

### Accounts (Supabase)

| Data                                                                                                                                                                                                                       | Where                                                            | Who can read it                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Email, password hash, sessions                                                                                                                                                                                             | Supabase Auth (`auth.users`)                                     | The user (their own session); Supabase as the processor; the service role                      |
| Profile: display name, optional age, sex, height, weight, body fat, goal, experience, schedule, equipment, movements to avoid (+ free-text notes), diet preferences, allergies, typical sleep, units, settings, AI consent | `public.profiles`                                                | The owner (RLS); the service role                                                              |
| Training plans (generated or edited, pause state), workout sessions (incl. free-text session notes and per-exercise notes), sets                                                                                           | `programs`, `workout_sessions`, `workout_sets`                   | The owner; the service role                                                                    |
| Body weight and circumferences, body-fat estimate                                                                                                                                                                          | `body_metrics`                                                   | The owner; the service role                                                                    |
| Progress photos (images) and their metadata (date, pose, note)                                                                                                                                                             | Storage bucket `progress-photos` (private) and `progress_photos` | The owner (storage and table policies; images through 10-minute signed URLs); the service role |
| Food entries (names, macros, provenance, dataset reference and portion), saved meals                                                                                                                                       | `food_entries`, `saved_meals`                                    | The owner; the service role                                                                    |
| Supplements, water and supplements taken per day                                                                                                                                                                           | `user_supplements`, `daily_logs`                                 | The owner; the service role                                                                    |
| Recovery check-ins (sleep, energy, soreness, stress, pain flag, note)                                                                                                                                                      | `recovery_checkins`                                              | The owner; the service role                                                                    |
| AI usage ledger (provider, model, token counts, estimated cost, cached flag)                                                                                                                                               | `ai_usage`                                                       | The owner can read own rows; only the service role writes                                      |
| Cached AI replies                                                                                                                                                                                                          | `ai_cache`                                                       | Service role only                                                                              |

The "service role" means server code holding the Supabase secret key (`SUPABASE_SECRET_KEY`, or the legacy `SUPABASE_SERVICE_ROLE_KEY`). In this codebase it is used only by the coach route handlers, to verify tokens, read `profiles.ai_consent` and read and write `ai_usage` and `ai_cache`.

### In the browser

| Key                                            | Storage                                                          | Contents                                                                          | Cleared by                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `ep-demo-v1`                                   | `localStorage`                                                   | The whole demo dataset (synthetic, plus anything the visitor enters in demo mode) | "Reset demo" / delete in demo mode, clearing site data     |
| `ep-mode`                                      | `localStorage`                                                   | The demo flag                                                                     | Leaving demo mode, signing in                              |
| `ep-pending-sets`                              | `localStorage`                                                   | Workout sessions and sets not yet confirmed saved, tagged with the user id        | Removed entry by entry once saved, and cleared on sign-out |
| supabase-js session                            | `localStorage` (supabase-js default with `persistSession: true`) | Access and refresh tokens                                                         | Sign out, account deletion                                 |
| `ep-onboarding:*`                              | `sessionStorage`                                                 | Unfinished onboarding draft                                                       | Closing the tab, finishing onboarding                      |
| `ep-coach-conversation:v1:<user id or "demo">` | `sessionStorage`                                                 | Coach chat messages                                                               | Closing the tab                                            |

Demo mode never sends data to a server: `LocalDataStore` has no network code, and the coach in demo mode answers with rules only and makes no API request.

## External services and what each receives

| Service                                                                                                    | Receives                                                                                                                                                                                                                                                                                                                                                                      | When                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Supabase** (Auth, PostgREST, Storage)                                                                    | Everything in the account inventory above: sign-in credentials, all user data, photos, AI usage rows and cached replies                                                                                                                                                                                                                                                       | Whenever a signed-in user uses the app                                                                                                                                                                          |
| **Vercel** (hosting; live)                                                                                 | All HTTP requests to the app. In demo mode that is page and asset requests only, because demo data never leaves the browser. For the coach route, that includes the request body (question, recent coach exchanges, summary) and the access token. The handler logs only event names and coarse codes (`console.warn("[coach] …")`), never keys, tokens, questions or replies | Every page load and coach request                                                                                                                                                                               |
| **AI provider** (Anthropic, or the configured OpenAI-compatible endpoint; not configured on the live demo) | The system prompt; up to 3 earlier question/AI-answer pairs from the current tab's chat (each ≤ 2000 chars); the question (≤ 1000 chars); the summary, wrapped in `<app_data>` tags; and an evidence block of up to 5 notes from the research registry (≤ 4500 chars, built on the server, no user data). The API key is sent as a header                                     | Only if the server has a provider configured, **and** the user is signed in, **and** `profiles.ai_consent` is true (checked on the server), **and** no cap or safety screen stopped the request first           |
| **Vercel Web Analytics**                                                                                   | One count per page view on the live host: the page path (every `/app` page sent as `/app`), a `?from=` link name if there is one (no other query, no hash), the referring site, device type, browser and approximate location, reported as totals. No cookies; nothing about accounts, workouts, food or health.                                                              | Only on `elite-performance-ashy.vercel.app` from a production build, and only once Web Analytics is enabled in Vercel; never in development, CI, tests, previews or automated browsers (`src/lib/analytics.ts`) |
| **Resend** (or another SMTP sender)                                                                        | The person's email address and the account email (password reset)                                                                                                                                                                                                                                                                                                             | When someone asks for a reset link, once a custom sender is set up in Supabase Auth                                                                                                                             |

**What the summary contains** (`src/lib/coach/summarize.ts`, capped at 6000 characters): age, sex (if specified), height, profile weight, self-reported body fat, experience, goal, training days and session length, activity level, equipment, flagged movement limitations (as tags), diet preferences and allergies, typical sleep, nutrition on/off and units; the active plan's days and exercises; plateau and progress flags; personal bests from the last 4 weeks; planned vs. done weekly volume per muscle; readiness scores and 7-day averages of sleep, soreness, stress and energy; dates on which pain was flagged (last 5); nutrition targets and 14-day averages of calories and protein; bodyweight and waist trend; up to 10 recent sessions with session title and best set per exercise.

**What it leaves out:** display name, email, user id, photos, free-text notes (session notes, per-exercise notes, check-in notes, limitation notes) and food names. The question the user types is sent as written, so anything they type in it goes to the provider.

The system prompt tells the model to treat the summary as data, not instructions, not to diagnose or prescribe, never to encourage training through pain, and to avoid extreme dieting and unsafe supplement claims.

## Authentication and authorization

- **Authentication:** Supabase Auth with email + password (minimum 8 characters on sign-up, validated with Zod) or email magic link, PKCE flow (`src/lib/supabase/client.ts`). Sessions persist and refresh automatically in supabase-js.
- **Authorization is in the database.** RLS on every table limits each user to rows where `user_id = auth.uid()`; `anon` has no table privileges; composite foreign keys stop references to other users' sessions, programs or saved meals; storage policies limit each user to their own folder. Details: [DATABASE.md](DATABASE.md#row-level-security-model). The redirect in `AppShell` for signed-out visitors is navigation only, not a security control.
- **Server routes** (`/api/coach`, `/api/coach/status`) require `Authorization: Bearer <access token>`. The token is validated with `admin.auth.getUser(token)`, and the user id used for consent, caps, cache and the ledger comes only from that validation, never from the request body.
- **Tested:** `tests/db/rls.test.ts` (141 tests, passing on 2026-12-26) checks cross-user isolation on every table, `anon` lockout, the AI-table rules, storage policies and account deletion against the real migrations. The e2e suite checks that `/api/coach` returns 401 without a token.

## Input validation

- **Database:** check constraints on every user-entered column (ranges, enums, array membership, text lengths), `jsonb_typeof` checks (plus a 16 KiB size cap on `exercise_notes`), foreign keys and unique keys. 29 rejection cases, plus the columns added in migrations 3 and 4, are covered by the DB tests.
- **Client:** Zod schemas for the auth form and the profile (`src/lib/profile/schema.ts`); photo type (JPEG, PNG, WebP) and size (≤ 5 MB) checked before upload.
- **Coach API:** body ≤ 32 KiB (checked against `Content-Length` and the body text), then Zod: question 1–1000 chars, ≤ 6 history messages of ≤ 2000 chars with role `user` or `assistant`, summary ≤ 6000 chars. Invalid bodies get `400 invalid_request` after authentication.
- **Errors:** database errors are mapped to short user-facing messages (`friendlyError` in `supabase-store.ts`); AI provider errors become a fixed set of codes, and upstream response bodies are never read into anything returned or logged.

## Secrets handling

- `.env.example` contains placeholders only; `.env*` is gitignored except `.env.example`.
- The Supabase secret key and `AI_API_KEY` are read only in `src/lib/supabase/admin.ts`, `src/lib/ai/providers.ts` and `src/lib/ai/deps.ts`, all of which `import "server-only"`, so the Next.js build fails if a client component imports them.
- Only `NEXT_PUBLIC_SUPABASE_URL` and the publishable (or legacy anon) key reach the browser. That key is designed to be public; RLS is what protects data. `src/lib/supabase/keys.ts` refuses a secret or service-role key placed in the public variable, and refuses a publishable or anon key where the server needs elevated access.
- **Bundle check (2026-12-26):** after `npx next build`, `grep` over `.next/static` found no occurrence of `SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY`, `service_role`, `x-api-key` or `api.anthropic.com`. This is a manual check, not an automated CI step.
- `AI_BASE_URL` must be `https` (plain `http` only for localhost) and may not contain credentials, so a typo can't send the key in clear text.
- **Secret scanning:** CI's `secrets` job runs gitleaks 8.21.2 (a pinned release, checked against its published SHA-256) over every commit in the history and fails the run on anything that looks like a key or token. The first full scan (2026-12-27, 120 commits) found none.

## Content-Security-Policy

Production builds send a `Content-Security-Policy-Report-Only` header (built in `next.config.ts`). In Report-Only mode the browser logs what it would block in the console and blocks nothing, so sign-in, progress photos, offline use and the theme script can't break while the policy is checked. `tests/e2e/csp.spec.ts` walks the main pages in demo mode, including a light-theme load, and fails if the browser reports any violation.

The policy: `default-src 'self'`; scripts and styles from the site itself plus inline; images from the site, `data:`, `blob:` and the Supabase project; network requests to the site and the Supabase project (HTTPS and its realtime WebSocket); the service worker and manifest from the site; no frames, plugins or embedding in other sites (`frame-ancestors 'none'`); `base-uri` and form posts limited to the site. The Supabase origin is read from `NEXT_PUBLIC_SUPABASE_URL` at build time, so the project's address is never written in the repo.

What enforcing it takes:

1. **The policy as it stands:** rename the header to `Content-Security-Policy` once a real account has been checked on the live site with the Report-Only header in place (sign-in, a synced workout, a progress photo upload and view, offline reload) and the browser console shows no reports. This blocks scripts, frames and connections to any other site.
2. **A strict policy without `'unsafe-inline'` for scripts:** Next.js streams page data in inline scripts, so each response needs a fresh nonce from a proxy (`src/proxy.ts`), passed to Next.js and added to the theme script. A nonce makes every page render on request, which gives up the static and partially prerendered pages the app uses now and adds a function call per page view on Vercel. The theme script could instead be allowed by its SHA-256 hash, but the streamed page data still needs the nonce.

## Rate limiting and AI caps

- Per-user caps: `AI_DAILY_REQUESTS_PER_USER` and `AI_MONTHLY_REQUESTS_PER_USER`, counted from the `ai_usage` ledger (UTC days and months; cached replies don't count).
- Global cap: `AI_MONTHLY_BUDGET_USD` of estimated spend. A request is refused if current spend plus a worst-case estimate for that request (pessimistic token count plus the full 2048-token output allowance) would exceed it.
- Burst limit: 5 coach requests per user per 60 seconds, in memory.
- Fail closed: if the ledger can't be read or written before the provider call, there is no provider call (503).
- Every refusal falls back to the rule-based coach with a one-line reason in the UI.
- Supabase's own Auth rate limits apply to sign-in and sign-up. The app adds no rate limiting to PostgREST or Storage requests, which are bounded by RLS and table constraints.

## Photo privacy

Private bucket; per-user folder enforced by storage policies and by the `progress_photos.storage_path` check constraint; type and size limits on the bucket; display only through 600-second signed URLs created by the owner; the client also refuses to sign or delete a path outside the user's folder. Photos are never sent to the AI provider and are not available in demo mode. The data export includes photo metadata but not storage paths or images.

## Export and deletion

- **Export** (Settings → Data): `exportAll()` downloads a JSON file with the profile, programs, sessions and sets, body metrics, food entries, saved meals, supplements, daily logs, check-ins and photo metadata. Supabase reads are paged in 1000-row pages. AI usage rows and cached replies are not included.
- **Delete** (Settings → Data, type a confirmation word for accounts): removes the user's photo objects through the Storage API, calls `delete_my_account()` (deletes the auth user; every table cascades, including `ai_usage` and `ai_cache`), then signs out locally. In demo mode it clears the demo document.

## AI output: citation and link stripping

The coach must not show references or links that weren't checked by hand ([ADR 0006](decisions/0006-verified-citation-registry.md)). `validateCitations` (`src/lib/ai/citations.ts`) runs on every reply, fresh or cached, on the server:

- Citation markers (`[src:<id>]`) are kept only if the id is in the registry (`src/lib/research/sources.ts`) **and** was supplied to the model for that question. Anything else is removed and the reply ends with "One citation was removed because it could not be verified." (or the plural).
- Markdown links keep their text and lose the URL; bare `http(s)://` and `www.` URLs and bare domains on common TLDs are removed, with a note that a web link was removed.
- The structured citation list (`id`, `title`, `url`) is built from the registry, never from model text. Conversations stored in `sessionStorage` are re-normalized against the registry when loaded (`normalizeCitations`), so a tampered stored message can't show an unverified link.
- Replies are rendered as text, not HTML; the codebase has no `dangerouslySetInnerHTML`.

## Food data

- The food dataset is a static JSON file in the repository (`src/lib/domain/nutrition/foods/foods.json`), loaded with a dynamic import only when food search opens. It holds 252 foods. No food database API is called at runtime, so searches don't leave the browser.
- It was built from Health Canada's Canadian Nutrient File 2026 (Open Government Licence – Canada), downloaded from open.canada.ca on 2026-12-26, by `scripts/build-food-db.mjs`, which records the SHA-256 of each input file and stops on unknown file layouts. Raw downloads are never committed ([data/FOODS.md](data/FOODS.md)).
- Each food entry records where its numbers came from (`source`, `food_ref`, `portion_grams`); the dataset reference is a public id, not personal data.

## Threat model notes

| Threat                                                                    | Mitigation                                                                                                                                                            |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A user reads or changes another user's data by calling PostgREST directly | RLS owner policies on every table; composite FKs; tested per table                                                                                                    |
| Anonymous access                                                          | `anon` has no table privileges; account functions not executable by `anon`                                                                                            |
| A user resets or inflates their own AI caps                               | `ai_usage` is read-only for `authenticated`; `ai_cache` inaccessible; caps computed server-side with the service role                                                 |
| A user spoofs another user's identity to the coach                        | User id comes only from token validation with Supabase Auth                                                                                                           |
| A user edits the coach summary to inject instructions                     | Summary is the user's own data, size-capped, wrapped and marked as data in the prompt; never used for identity, limits or billing                                     |
| Cost runaway from AI                                                      | Per-user and global caps, worst-case pre-flight estimate, burst limit, fail-closed ledger, provider-side spending limit recommended in [DEPLOYMENT.md](DEPLOYMENT.md) |
| Cached reply served to the wrong user                                     | User id is in the cache key and in the lookup filter                                                                                                                  |
| Service-role or AI key leaks to the browser                               | `server-only` imports; manual bundle check                                                                                                                            |
| Path traversal in photo storage                                           | `..` rejected in the table constraint and client; folder enforced by policy                                                                                           |
| Model invents a reference or writes a link                                | Citation markers checked against the registry and the ids supplied; links stripped; citation titles and URLs come from the registry                                   |
| Medical emergencies typed into the coach                                  | Phrase screen returns a fixed emergency or crisis-line reply without calling a model (same screen in the rule-based coach)                                            |

## Known gaps

- **Browser-level checks on hosted Supabase.** RLS was checked on the hosted project with SQL on 2026-12-26 (in rolled-back transactions: profile row on sign-up, a second user can't see the first user's food entries or programs, a forged `user_id` is blocked, `anon` is blocked, `delete_my_account` works). Supabase's security advisor flagged two intended items only: `ai_cache` has no policies (service role only) and `delete_my_account` can be called by signed-in users. Real accounts were checked on the live site on 2026-12-26 and 2026-12-27, in the hosted database and its logs: sign-up and onboarding; a logged workout saved; a second account sees none of the first account's data; a progress photo uploaded, viewed through a signed link and deleted (the bucket is private); an export where every table read returned 200 (the downloaded file itself wasn't inspected); and account deletion, which removed the account with its workouts, sets, plan and profile. That account had no photos, so deleting an account that still has photos hasn't been tested on the hosted project.
- **Concurrency:** the budget check and the usage insert are not atomic, so simultaneous requests can overshoot a cap slightly.
- **Burst limiter is per instance** and resets when a serverless instance is recycled.
- **Security headers:** `next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` and HSTS on every route. The Content-Security-Policy is Report-Only for now and allows inline scripts (see above).
- **Shared devices:** the `ep-pending-sets` queue is cleared on sign-out, so any edits not yet synced at that moment are discarded rather than left in a shared browser. Supabase session tokens are in `localStorage`, as is usual for supabase-js.
- **AI cache retention:** after each new coach answer, that user's expired `ai_cache` rows are deleted (`pruneCache` in `src/lib/ai/budget.ts`). Rows of people who stop using the coach stay until their account is deleted.
- **Export scope:** AI usage rows and cached AI replies are not part of the export.
- **Status endpoint** (`/api/coach/status`) is authenticated but not burst-limited.
- **Dependency checks:** production dependencies are checked for known high or critical vulnerabilities by `npm audit --omit=dev --audit-level=high` in CI's first job (0 found on `abd1021`); development dependencies are not checked.

## Accounts: consent, age and password reset

- **Consent before health details.** After sign-up, and once for older accounts, the app asks before it opens (`src/components/app/consent-screen.tsx`). The answer, its date and its wording version are kept in the account's auth metadata (`src/lib/consent.ts`), so they are deleted with the account. Raising a version asks everyone again. The user can edit their own metadata, so it is a record for the app, not an access control. Someone already set up who opens the app offline is asked at the next online start.
- **Adults only.** Sign-up needs a tick for 18 or older; the profile form refuses a lower age.
- **Password reset** (`/reset`). The email links to `/reset?token_hash=…&type=recovery`, which works in any browser. The token leaves the address bar at once, is used only when a new password is submitted (so a mail scanner can't use it up), and is never sent to the visitor counter or passed on as a referrer. After a reset, other devices are signed out. The request form gives the same answer whether or not the address has an account.
