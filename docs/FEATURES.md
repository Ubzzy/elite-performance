# Features and known limitations

Status as of 2026-12-26 (commit `b4b4b55`). "Demo" means demo mode (data in the browser); "Account" means a Supabase account. The live deployment runs in demo mode only: accounts are implemented but not connected to a Supabase project yet ([STATUS.md](STATUS.md)).

## Completed features

### Getting started

- Landing page, privacy page, sign-in page.
- Demo mode at `/demo`: a fictional "Demo Athlete" with six weeks of generated workouts (two missed sessions, bench press deliberately stalled), weekly body metrics, 15 days of recovery check-ins, a week of food entries and water logs, saved meals and supplements. A banner labels demo mode; Settings can reset it.
- Accounts: email + password sign-up and sign-in, email magic link. A profile row is created automatically on sign-up.
- Onboarding in five steps: goal (fat loss, muscle gain, recomposition, strength, performance, general fitness), experience, optional display name, training days, session length, equipment, movements to avoid (with optional notes), up to four priority muscles, optional body stats, activity level, sleep, diet preferences, allergies, units, nutrition on/off. The draft is kept in `sessionStorage`. Finishing generates and activates a plan.

### Training

- Plan generator: Full Body (1–3 days), Upper/Lower (4), body-part focus rotation (5), Push/Pull/Legs ×2 (6; a 7th day becomes active recovery). Equipment and limitation filtering with substitutes and a note when a swap was forced. Goal- and experience-based sets, reps, RIR and rest. Sessions trimmed to the chosen length. Weekly sets per muscle capped and topped up; priority muscles get up to 2 extra weekly sets within the caps; a conditioning finisher for general fitness. Warm-up guidance, active-recovery days with mobility and optional zone 2 cardio, plain-language rationale.
- Plan view with weekly volume coverage per muscle; regenerate or restart the plan; pause and resume the program (logging still works while paused).
- **Plan editor** (`/app/training/edit`): reorder exercises with Move up/down, swap, add (searchable picker with suggestions) and remove (with undo), edit sets, rep range, RIR and rest with validation, move a day to another weekday, live estimated duration and weekly volume coverage, warnings for sessions more than 10 minutes over the chosen length, muscles above 22 weekly sets and empty training days, unsaved-changes guard. Saving marks the program as customized.
- **Exercise library:** 78 exercises written for this project, each with cues, 1–3 common mistakes, difficulty, primary and secondary muscles, equipment, substitutes and limitations; search, filters, an "in your plan" section and deep links (`?exercise=`). The detail view shows a body diagram of the muscles worked, the technique guide and the user's history. No photos or videos.
- **Muscle map** (`/app/training/muscles` and a dashboard module): original front/back SVG figure, 20 muscle groups, weighted working sets (primary 1, secondary 0.5) from completed sets for this week, the last 7 or 30 days; five levels against the experience-based typical range; detail panel with sets, sessions, last trained, contributing exercises, recent history and exercises to add; under-trained suggestions. Keyboard and screen-reader operable.
- **Workout logger:** sets prefilled from history and the progression suggestion, with RIR starting at the plan's target (cardio and timed work have no RIR); an added set copies the last set's load, reps and RIR; weight, reps and RIR controls; "use last time's" shortcut; warm-up toggle; rest timer with ±15 s, pause and resume; "Your best:" on each exercise from earlier sessions (heaviest load, estimated 1RM, or reps for unloaded work; "no record yet" otherwise); exercise swap; per-exercise notes (with last session's note shown); sticky progress bar; live personal-best feedback; finish summary with per-muscle sets. Discarding asks for confirmation.
- Autosave with a local queue, idempotent upserts and automatic retries; unsynced edits survive a reload.
- **Workout history** with set tables; **edit a past workout**: sets (add, remove, change), notes, per-exercise notes, start time and duration, with validation.
- Progression: double progression with RIR, plateau detection, personal records (Epley e1RM, heaviest weight, most reps for bodyweight work), deload heuristics.

### Progress

- Tabs: overview (volume per week with previous-period overlay, sessions per week against plan, training calendar; sessions per week and "planned, not logged" days count from the first session or program start, whichever is earlier), body, strength, records (timeline and all-time bests), volume (sets per muscle vs plan and typical range), nutrition, photos.
- Body measurements: weight, waist, hips, chest, shoulders, arm, forearm, thigh, calf, body-fat estimate; one entry per day.
- Progress photos (Account only): JPEG/PNG/WebP up to 5 MB, private bucket, 10-minute signed URLs, delete.

### Nutrition

- Calorie, protein, carb, fat, fibre and water targets (Mifflin–St Jeor based, labelled as estimates) with user overrides; goal-specific adjustments and protein per kg.
- Food log by meal: Quick add (marked Estimate), From a label (marked Label), one-tap saved-meal chips, meal ideas (38, filtered by diet and allergens); Undo after adding or deleting; provenance badge on every entry (Database / Label / Estimate / User).
- Food database search with portion picker and calculated macros, backed by a Canadian Nutrient File build script. **The bundled dataset is empty**, so search shows an empty state until the dataset is built ([data/FOODS.md](data/FOODS.md)).
- Water tracking, weekly calorie and protein trends, macro breakdown, pre/post-workout guidance.
- Nutrition tracking can be turned off.

### Recovery and supplements

- Check-in (sleep hours and quality, energy, soreness, stress, pain flag, note) → readiness score and level with reasons and advice; history and trend chart.
- Mobility routines for 6 areas (shoulders, thoracic spine, hips, ankles, hamstrings, hip flexors).
- Supplements: protein, creatine, electrolytes, caffeine, vitamins/minerals and other, with dose; information cards that cite the research registry and show an evidence grade for each supplement (vitamins use the vitamin D grade; "Other" is not graded); optional dashboard reminder until ticked off for the day.

### Dashboard and coach

- Dashboard modules: today's workout, readiness, weekly summary (with deltas against the previous 7 days), muscle map, nutrition, hydration and supplements, strength, trend, insight. Modules can be hidden and reordered; the layout packs a 12-column grid without gaps.
- Rule-based coach: insights, weekly summary and answers from the user's data, with citations from the research registry and a safety screen for emergency phrases.
- AI coach (Account only, when configured on the server and consent is on): Anthropic or OpenAI-compatible; caps, cache, usage display, evidence retrieval (each note carries its evidence grade, and the model is told to match its confidence to it) and citation validation; fallback to rules with a reason. Conversation kept in `sessionStorage` for the tab.
- Research registry: 28 hand-checked sources across 16 topics, published as [RESEARCH_SOURCES.md](RESEARCH_SOURCES.md). 14 topics have a graded claim with a grade (strong, moderate, limited, conflicting or insufficient), the population studied, agreement between sources and limitations; the other two (supplement regulation and exercise-library licensing) are rules or licences and are not graded. The grading is the project's own judgement, not a formally validated system.

### Settings and privacy

- Edit profile (optionally regenerating the plan), units (metric/imperial display), nutrition toggle, AI consent, dashboard modules.
- Export all data as JSON.
- Delete all data: Account deletes photos, then the account (cascading to every table) and signs out; Demo clears the browser's demo data.

### Engineering

- RLS on every table; storage policies; server-only secrets; baseline security headers.
- 797 unit tests, 141 database tests plus a migration rollback round trip, a Playwright suite with axe checks in CI (all passing; see [STATUS.md](STATUS.md)).
- A rollback script for every migration (`supabase/rollbacks/`).
- Web app manifest.

## Known limitations

- **Deployment:** demo mode only; Supabase and AI are not connected, and the migrations have not been applied to a hosted project.
- **Food database:** dataset empty; generic foods only once built; no barcode scanning or micronutrients.
- **Offline:** no service worker. Pages need a connection to load; only workout logging is queued and retried. Other saves (food, check-ins, measurements, plan edits, history edits) go straight to the DataStore and show an error if they fail.
- **Demo mode:** no progress photos; the coach uses rules only; data lives in one browser and is lost if site data is cleared.
- **AI coach:** needs server-side configuration; budget checks are estimates and not atomic across concurrent requests; the burst limiter is per server instance; expired cache entries aren't purged; citations are limited to the registry's topics.
- **No notifications** (push or email); supplement reminders are dashboard-only.
- **No integrations** with wearables or other fitness apps; no import.
- **Exercise library** has no photos or videos (by design) and has not been reviewed by a certified coach.
- **Mobile navigation:** Recovery and Supplements are not in the bottom tab bar.
- **Accessibility:** axe passes on all 10 checked pages; other gaps are listed in [ACCESSIBILITY.md](ACCESSIBILITY.md#known-gaps).
- **Export** excludes AI usage records, cached AI replies and photo files (metadata only).
- **Estimates:** calorie targets, readiness, e1RM, plateau detection and muscle-volume ranges are heuristics and not medical advice.
- **Install:** web app manifest only; no offline install experience.
