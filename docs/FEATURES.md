# Features and known limitations

Status as of 2026-12-26. "Demo" means demo mode (data in the browser); "Account" means a Supabase account.

## Completed features

### Getting started
- Landing page, privacy page, sign-in page.
- Demo mode at `/demo`: fictional "Demo Athlete" with six weeks of generated workouts, weekly body metrics, 15 days of recovery check-ins, a week of food entries and water logs, saved meals and supplements. A banner labels demo mode; Settings can reset it.
- Accounts: email + password sign-up and sign-in, email magic link. A profile row is created automatically on sign-up.
- Onboarding: goal, experience, optional display name, training days, session length, equipment, movements to avoid (with optional notes), body stats (optional), activity level, sleep, diet preferences, allergies, units, nutrition on/off. Draft kept in `sessionStorage`. Generates and activates a plan on finish.

### Training
- Plan generator: Full Body (1–3 days), Upper/Lower (4), body-part focus rotation (5), Push/Pull/Legs ×2 (6; a 7th day becomes active recovery). Equipment and limitation filtering with substitutes and a note when a swap was forced. Goal- and experience-based sets, reps, RIR and rest. Sessions trimmed to the chosen length. Weekly sets per muscle capped and topped up. Warm-up guidance. Active-recovery days with mobility drills and optional zone 2 cardio. Plain-language rationale.
- Plan view with weekly volume coverage per muscle; preview and activate a regenerated plan.
- Exercise library: 78 exercises with cues, muscles, equipment and substitutes; search, filters and detail view.
- Workout logger: sets prefilled from history and the progression suggestion; weight, reps and RIR steppers; warm-up toggle; rest timer; exercise swap; finish summary.
- Autosave with a local queue, idempotent upserts and automatic retries; unsynced edits survive a reload.
- Workout history.
- Progression: double progression with RIR, plateau detection, personal records (Epley e1RM, heaviest weight, most reps for bodyweight work), deload heuristics.

### Progress
- Overview, strength, volume, body and nutrition tabs with charts.
- Body measurements: weight, waist, chest, shoulders, arm, forearm, thigh, calf, body-fat estimate; one entry per day.
- Progress photos (Account only): JPEG/PNG/WebP up to 5 MB, private bucket, 10-minute signed URLs, delete.

### Nutrition
- Calorie, protein, carb, fat, fibre and water targets (Mifflin–St Jeor based, labelled as estimates), with user overrides.
- Food log by meal with quick add (marked as estimates) and saved meals; water tracking.
- Meal ideas (38 written for the project) filtered by diet preferences and allergens; pre/post-workout guidance.
- Nutrition tracking can be turned off.

### Recovery and supplements
- Daily check-in (sleep hours and quality, energy, soreness, stress, pain flag, note) → readiness score and level with reasons and advice; history and trend chart.
- Mobility routines for 6 areas.
- Supplements: track protein, creatine, electrolytes and others with dose; information cards; optional dashboard reminder until ticked off for the day.

### Dashboard and coach
- Dashboard modules: today's workout, readiness, nutrition, hydration and supplements, strength, trend, insight; modules can be hidden from the dashboard's customize dialog or Settings.
- Rule-based coach: insights, weekly summary and question answering from the user's data, with a safety screen for emergency phrases.
- AI coach (Account only, when configured on the server and consent is on): Anthropic or OpenAI-compatible; caps, cache, usage display and fallback to rules with a reason. Conversation kept in `sessionStorage` for the tab.

### Settings and privacy
- Edit profile (optionally regenerating the plan), units (metric/imperial display), nutrition toggle, AI consent, dashboard modules.
- Export all data as JSON.
- Delete all data: Account deletes photos, then the account (cascading to every table) and signs out; Demo clears the browser's demo data.

### Engineering
- RLS on every table; storage policies; server-only secrets.
- 496 unit tests, 130 database tests, Playwright e2e suite in CI.
- Web app manifest.

## Known limitations

- **Not deployed.** No live URL; migrations not yet applied to a hosted Supabase project.
- **Offline:** no service worker. Pages need a connection to load; only workout set logging is queued and retried. Other saves (food, check-ins, measurements) go straight to the DataStore and are not queued.
- **Demo mode:** no progress photos; the coach uses rules only (no AI); data lives in one browser and is lost if site data is cleared.
- **AI coach:** needs server-side provider configuration and an API key; budget checks are estimates and not atomic across concurrent requests; the burst limiter is per server instance; expired cache entries aren't purged.
- **Nutrition:** no food database, barcode scanning or micronutrients; entries are typed in or come from saved meals and meal ideas.
- **No notifications** (push or email); supplement reminders are dashboard-only.
- **No integrations** with wearables or other fitness apps; no import.
- **Exercise library** has no images or videos.
- **Export** excludes AI usage records, cached AI replies and photo files (metadata only).
- **Shared devices:** unsynced workout writes stay in `localStorage` after sign-out.
- **Estimates:** calorie targets, readiness, e1RM and plateau detection are heuristics and not medical advice.
- **Install:** web app manifest only; no service worker or offline install experience.
