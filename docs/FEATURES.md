# Features and known limitations

Status as of 2026-12-27. The live site runs `ca4049f`; the exercise measures (`9a3ae07`) and the work on branch `finish-left` described here are waiting to go live. "Demo" means demo mode (data in the browser); "Account" means a Supabase account. The live deployment is connected to a hosted Supabase project, and demo mode still works without an account. Sign-up, workout logging, progress photos, data export and account deletion were checked on the live site with real accounts. Deleting an account that still has photos hasn't been checked. AI answers are off. Details: [STATUS.md](STATUS.md).

## Completed features

### Getting started

- Landing page, privacy page, terms, sign-in and password-reset pages.
- Demo mode at `/demo`: a fictional "Demo Athlete" with six weeks of generated workouts (two missed sessions, bench press deliberately stalled), weekly body metrics, 15 days of recovery check-ins, a week of food entries and water logs, saved meals and supplements. A banner labels demo mode; Settings can reset it.
- Accounts: email + password sign-up and sign-in, password reset by email (needs a custom email sender), email magic link. Sign-up is for people 18 and older, and the app asks for agreement before it stores health details. A profile row is created automatically on sign-up.
- Onboarding in five steps: goal (fat loss, muscle gain, recomposition, strength, performance, general fitness), experience, optional display name, training days, session length, equipment, movements to avoid (with optional notes), up to four priority muscles, optional body stats, activity level, sleep, diet preferences, allergies, units, nutrition on/off. Each optional field says what its answer is used for (for example, body fat isn't used in calculations yet, the free-text limitation note isn't read by the plan generator, and allergies filter meal ideas but not food search); the profile form says the same. The draft is kept in `sessionStorage`. Finishing generates and activates a plan.

### Training

- Plan generator: Full Body (1–3 days), Upper/Lower (4), body-part focus rotation (5), Push/Pull/Legs ×2 (6; a 7th day becomes active recovery). Equipment and limitation filtering with substitutes and a note when a swap was forced. Goal- and experience-based sets, reps, RIR and rest. Sessions trimmed to the chosen length. Weekly sets per muscle capped; weekly sets for eight major groups (chest, back, side delts, biceps, triceps, quads, hamstrings, glutes) balanced into the range for the user's level where the weekly time allows and kept under each group's maximum, with the rationale naming any group left short; priority muscles get up to 2 extra weekly sets within the caps; a conditioning finisher for general fitness. Warm-up guidance, active-recovery days with mobility and optional zone 2 cardio, plain-language rationale.
- Every exercise that needs equipment has a substitute that works without at least one item of its equipment (tested); for example the doorframe row substitutes for the pull-up and lat pulldown.
- Plan view with weekly volume coverage per muscle; regenerate or restart the plan; pause and resume the program (logging still works while paused).
- **Plan editor** (`/app/training/edit`): reorder exercises with Move up/down, swap, add (searchable picker with suggestions) and remove (with undo), edit sets, rep range, RIR and rest with validation, move a day to another weekday, live estimated duration and weekly volume coverage, warnings for sessions more than 10 minutes over the chosen length, muscles above 22 weekly sets and empty training days, unsaved-changes guard. A **Session length** control (45/60/75/90 min) shows a per-day preview and a "Fit sessions to N min" button with Undo; it re-fits the current plan, keeping swaps, moved days and custom sets, instead of regenerating, and does not change the profile's session length (a note says so). Saving marks the program as customized.
- **Exercise library:** 78 exercises written for this project, each with cues, 1–3 common mistakes, difficulty, primary and secondary muscles, equipment, substitutes and limitations; search, filters, an "in your plan" section listed first, an "In your plan" badge, and deep links (`?exercise=`). The detail view shows a body diagram of the muscles worked, the technique guide and the user's history. No photos or videos.
- **Muscle map** (`/app/training/muscles` and a dashboard module): original front/back SVG figure, 20 muscle groups, weighted working sets (primary 1, secondary 0.5) from completed sets for this week, the last 7 or 30 days; five levels against the experience-based typical range; detail panel with sets, sessions, last trained, contributing exercises, recent history and exercises to add; under-trained suggestions. Keyboard and screen-reader operable.
- **Workout logger:** sets prefilled from history and the progression suggestion, with RIR starting at the plan's target (cardio and timed work have no RIR); an added set copies the last set's load, reps and RIR; weight, reps and RIR controls; "use last time's" shortcut; warm-up toggle; rest timer with ±15 s, pause and resume; "Your best:" on each exercise from earlier sessions (heaviest load, estimated 1RM, or reps for unloaded work; "no record yet" otherwise); exercise swap; per-exercise notes (with last session's note shown); sticky progress bar; live personal-best feedback; finish summary with per-muscle sets. Discarding asks for confirmation.
- **Exercise measures:** every exercise counts its sets in one measure, used everywhere: reps, seconds (planks, hangs, stretches, shown per side where it applies), minutes (zone 2 bike, brisk walk) or metres (carries). Stretches default to 2 × 30 s per side. Older plans that gave a stretch 6–10 reps show the hold without rewriting stored data, and sets logged as reps before the change still read as reps. Limits per set: 100 reps, 900 seconds, 600 minutes, 1,000 metres.
- **Add an exercise mid-workout:** a button after the last exercise opens the exercise picker (exercises already in the workout left out); the new one goes to the end of this workout only, with sets prefilled from last time, and can be removed until a set is logged.
- **Swap after the first set:** the remaining sets of an exercise can be swapped once a set is logged; the logged sets stay with the original exercise.
- **Lifting weights in lb or kg:** pounds by default on every device, for the logger, the bar and plates, records, progress, review and coach text; kg can be chosen on the device. Body weight, food and water keep the general units. Weights are stored in kg, and a weight left as shown is saved exactly as it was. In lb, suggested and prefilled weights land on loadable steps, and weights really lifted (multiples of 2.5 lb) stay as lifted.
- **Dumbbells:** a lift with a dumbbell in each hand is logged per dumbbell, and the logger, last-time text and suggestions say so ("per dumbbell", "each"). Total weight counts both dumbbells; records, estimated 1RM and progression stay per dumbbell. Each dumbbell and kettlebell lift in the library says whether it uses one or two.
- **Plate calculator** for barbell sets: plates per side, nearest loads when the exact weight isn't possible, bar and plates remembered on the device.
- Autosave with a local queue, idempotent upserts and automatic retries; unsynced edits survive a reload. If the database refuses one set's value, the other sets still save; the refused set stays on the device marked **Not saved**, isn't retried until it's changed, and a **Fix** banner lets the person correct it.
- **Workout history** with set tables; **edit a past workout**: sets (add, remove, change), notes, per-exercise notes, start time and duration, with validation.
- Progression: double progression with RIR, plateau detection, personal records (Epley e1RM, heaviest weight, most reps for bodyweight work), deload heuristics.

### Progress

- Every chart can switch to a table of the same numbers.
- Tabs: overview (volume per week with previous-period overlay, sessions per week against plan, training calendar; sessions per week and "planned, not logged" days count from the first session or program start, whichever is earlier), body, strength, records (timeline and all-time bests), volume (sets per muscle vs plan and typical range), nutrition, photos.
- Body measurements: weight, waist, hips, chest, shoulders, arm, forearm, thigh, calf, body-fat estimate; one entry per day.
- Progress photos (Account only): JPEG/PNG/WebP up to 5 MB, private bucket, 10-minute signed URLs, delete.

### Nutrition

- Calorie, protein, carb, fat, fibre and water targets (Mifflin–St Jeor based, labelled "Calculated estimate · not medical advice") with user overrides; goal-specific adjustments and protein per kg.
- Food log by meal (a food can be moved to another meal from the toast shown after adding it): Quick add (marked Estimate), From a label (marked Verified · label), one-tap saved-meal chips, meal ideas (38, filtered by diet and allergens); Undo after adding or deleting; provenance badge on every entry (Verified · database / Verified · label / User-entered / Estimate).
- Food database search with portion picker and calculated macros over 252 common foods from Health Canada's Canadian Nutrient File 2026 (Open Government Licence – Canada), with calories, protein, carbs, fat and fibre per 100 g and the source's household measures. About 91 KB, loaded only when food search opens ([data/FOODS.md](data/FOODS.md)).
- Water tracking, weekly calorie and protein trends, macro breakdown, pre/post-workout guidance.
- Nutrition tracking can be turned off.

### Recovery and supplements

- Check-in (sleep hours and quality, energy, soreness, stress, pain flag, note) → readiness score and level with reasons and advice; history and a trend chart that can switch to a table.
- Mobility routines for 6 areas (shoulders, thoracic spine, hips, ankles, hamstrings, hip flexors).
- Supplements: protein, creatine, electrolytes, caffeine, vitamins/minerals and other, with dose; information cards that cite the research registry and show an evidence grade for each supplement (vitamins use the vitamin D grade; "Other" is not graded); optional dashboard reminder until ticked off for the day.
- **Vitamin and mineral cards:** vitamin D, B12, iron, magnesium, zinc, calcium, iodine and a multivitamin, each with what it does, an evidence grade for one stated claim, the realistic benefit, daily need and upper limit, who should be careful (medicine interactions, pregnancy, conditions) and a note for Canada. Every figure comes from Health Canada and NIH Office of Dietary Supplements pages in the research registry, and the iron card says not to take iron without a blood test.

### Dashboard and coach

- The dashboard and training plan open on a photo for the kind of day (push, pull, legs, rest), ember-graded, credited in [CREDITS.md](CREDITS.md) and stored for offline use, with glass panels over it in both themes.
- Dashboard modules: today's workout, readiness, nutrition, this week (Monday-to-Sunday strip, sessions against the plan, working sets against the same days last week), notable records, insight, muscle map (this week, Monday to today, like the week card), weight trend, hydration and supplements. A dashboard nobody has customised follows the current default: today's workout, readiness, nutrition, this week, notable records (hidden when there are none) and one insight; earlier stock layouts move to it, and any layout saved in Customize is kept. On phones, readiness and nutrition sit side by side and the today card shows a one-line exercise preview instead of the full list.
- Weekly review (`/app/review`): this week or last week, Monday to Sunday. A rule-based summary (labelled as not AI), a day strip, sessions, working sets and volume against the same days last week, what went well and what needs a look (each tagged logged, calculated or estimate), muscle coverage for eight muscle groups (against the typical weekly range for a finished week, against what was planned by today for a week in progress), notable records and main-lift trends against the previous four weeks, nutrition and recovery averages only when enough days were logged, and up to three suggestions for next week with their reasons. Plan changes (adding a set to a planned exercise) are only suggested from a finished week, shown in a dialog with one checkbox per change, saved only on Apply and undoable from the review.
- Notable records: an estimated 1RM at least 2.5% above the earlier best, on a lift logged in at least three earlier sessions (or two more reps for unloaded exercises).
- Rule-based coach: insights, weekly summary and answers from the user's data, with citations from the research registry and a safety screen for emergency phrases.
- AI coach (Account only, when configured on the server and consent is on): Anthropic or OpenAI-compatible; caps, cache, usage display, evidence retrieval (each note carries its evidence grade, and the model is told to match its confidence to it) and citation validation; fallback to rules with a reason. Conversation kept in `sessionStorage` for the tab.
- Research registry: 28 hand-checked sources across 16 topics, published as [RESEARCH_SOURCES.md](RESEARCH_SOURCES.md). 14 topics have a graded claim with a grade (strong, moderate, limited, conflicting or insufficient), the population studied, agreement between sources and limitations; the other two (supplement regulation and exercise-library licensing) are rules or licences and are not graded. The grading is the project's own judgement, not a formally validated system.

### Settings and privacy

- Edit profile (optionally regenerating the plan), units (metric/imperial display), nutrition toggle, AI consent, dashboard modules.
- **Visitor counter:** Vercel Web Analytics on the live site only, without cookies; every app page counts as `/app` and no query is sent except a `?from=` link name ([SECURITY.md](SECURITY.md#external-services-and-what-each-receives)). A `?from=` name is also saved with a new account, to count sign-ups per link.
- Export all data as JSON.
- Delete all data: Account deletes photos, then the account (cascading to every table) and signs out; Demo clears the browser's demo data.

### Engineering

- RLS on every table; storage policies; server-only secrets; baseline security headers and a Report-Only Content-Security-Policy ([SECURITY.md](SECURITY.md#content-security-policy)).
- **Installable and offline:** manifest and icons, a hand-written service worker with an update notice, a per-account read cache, and version-checked replays of offline workout changes ([OFFLINE.md](OFFLINE.md)).
- CI: production dependency check, secret scan of every commit (gitleaks), lint, typecheck, unit tests, build, database RLS tests with a migration rollback round trip, and a Playwright suite with axe checks, a key journey and a CSP check (results in [STATUS.md](STATUS.md)).
- Six migrations, each with a rollback script (`supabase/rollbacks/`).

## Known limitations

- **Deployment:** connected to a hosted Supabase project with migrations 1–6 applied and RLS checked there with SQL; sign-up, logging, two-account isolation, photo upload, viewing and delete, export and account deletion were then checked with real accounts on 2026-12-26 and 2026-12-27 (deleting an account that still has photos is not tested there). AI is not connected.
- **Food database:** 252 generic foods only; some popular items (for example Greek yogurt) aren't in CNF 2026 under a plain name and need Quick add or From a label; no barcode scanning or micronutrients.
- **Plan editor session length:** the plan doesn't store its own session length, so after saving, the editor's over-time warnings use the profile's session length.
- **Plan generator volume:** with too little weekly time (for example intermediate or advanced on 2 days) or with only dumbbells and a bench at home (up to 2.5 sets short), some groups stay below the minimum; the rationale says which. Maximums always hold.
- **Offline:** the main screens open and any planned workout can be logged without a signal; workout changes are queued and sent later. Other saves (food, check-ins, measurements, plan edits, history edits) need a connection and show an error if they fail. Offline use on a real phone with a real account hasn't been checked.
- **Demo mode:** no progress photos; the coach uses rules only; data lives in one browser and is lost if site data is cleared.
- **AI coach:** needs server-side configuration and has not been tested with a real provider key; budget checks are estimates and not atomic across concurrent requests; the burst limiter is per server instance; a user's expired cache entries are deleted only when they get a new answer; citations are limited to the registry's topics.
- **No notifications** (push or email); supplement reminders are dashboard-only.
- **No integrations** with wearables or other fitness apps; no import.
- **Exercise library** has no photos or videos (by design) and has not been reviewed by a certified coach.
- **Mobile navigation:** Supplements and the weekly review are not in the bottom tab bar (Recovery is); phones reach them from links on the dashboard, Recovery and Nutrition pages.
- **Accessibility:** axe passes on all 10 checked pages; other gaps are listed in [ACCESSIBILITY.md](ACCESSIBILITY.md#known-gaps).
- **Export** excludes AI usage records, cached AI replies and photo files (metadata only).
- **Estimates:** calorie targets, readiness, e1RM, plateau detection and muscle-volume ranges are heuristics and not medical advice.
- **Security:** the Content-Security-Policy reports but doesn't block yet, and allows inline scripts; [SECURITY.md](SECURITY.md#content-security-policy) says what enforcing it takes.
