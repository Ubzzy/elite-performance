# UX review

> **Expert review, not user testing.** This is the author's walkthrough of the code and the demo-mode interface, written on 2026-12-26 against commit `db56640`; later fixes are noted where they change a finding. **No usability testing with users has taken place**, and no analytics exist. Tap counts are derived from the code paths named below and the Playwright journeys in `tests/e2e/`, not from observed sessions.

Conventions: "tap" means one click or tap. Counts start with the app open on the dashboard (`/app`), which is where `/demo` and sign-in land. Mobile means below 768 px (bottom tab bar: Dashboard, Training, Nutrition, Progress, Coach; Recovery, Supplements and Settings are not in the tab bar).

## Journey 1: log a set during a workout

**Goal:** record a working set in the gym with as little attention as possible, and never lose it.

**Steps (today is a planned training day):**

| #   | Action                                                                                                                                       | Where                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1   | Tap **Start workout** on the Today's training card                                                                                           | `src/components/dashboard/today-workout-card.tsx` |
| —   | The logger opens with every set prefilled from the progression suggestion (weight, reps) based on up to 20 earlier sessions of each exercise | `src/lib/training/start.ts`                       |
| 2   | Tap **Complete set 1 of N**                                                                                                                  | `src/components/training/set-row.tsx`             |
| —   | The set is queued locally and saved; the rest timer starts with the planned rest                                                             | `pending-queue.ts`, `use-rest-timer.ts`           |

**Taps:** 2 when the suggestion matches what was lifted. Each weight or rep change adds one tap per stepper step (the exercise's load increment, in the user's units), or one tap on "Use last time's …" to copy the previous performance. If an unfinished session exists, a resume prompt adds one tap. On a non-training day: Training tab → **Start this workout** on a plan day → complete set = 3 taps.

**Friction found:**

- Steppers move in fixed increments, so a large change (for example a new exercise) takes several taps; typing in the field is the faster path but needs the keyboard.
- The resume prompt appears whenever an earlier session wasn't finished, which is correct but is an extra decision mid-gym.
- On phones the logger, sticky progress bar, rest timer and tab bar share the screen; the logger scrolls the current set into the gap between them (`workout-logger.tsx`), which depends on fixed pixel offsets (190 px).

**Changed during development (from the commit history):** prefilled sets and progression suggestions; an offline-safe save queue so a dropped connection can't lose a set ([ADR 0007](decisions/0007-offline-safe-autosave.md)); a sticky progress bar, current-set focus and live personal-best feedback (`f45a2aa`); editing past workouts, including sets, notes, start time and duration (`6848670`), so a mistake no longer has to be fixed mid-session; a pause and resume control on the rest timer, each exercise's best from earlier sessions, and RIR prefilled at the plan's target so a set done as planned needs no RIR change (`d173144`).

**Remaining issues:** no "repeat last set" shortcut beyond the previous-performance button; offset-based scrolling is untested on small or very tall phones. (The mobile navigation e2e test that failed at `db56640` was fixed in `50b8f8a`.)

## Journey 2: log a meal from a saved meal

**Goal:** add something eaten often in one tap, to the right meal.

**Steps:**

| #   | Action                                                                             | Where                                         |
| --- | ---------------------------------------------------------------------------------- | --------------------------------------------- |
| 1   | Tap **Nutrition** (tab bar or sidebar), or **Log** on the dashboard nutrition card | `nav-config.ts`, `nutrition-card.tsx`         |
| —   | The meal slot is preselected by time of day                                        | `defaultSlotForTime`, `nutrition-view.tsx:83` |
| 2   | Tap the saved meal's chip (name, kcal and protein shown)                           | `nutrition-view.tsx:530`                      |
| —   | The entry is added with a **User-entered** badge and a toast with **Undo**         | `entryFromSavedMeal`, toast                   |

**Taps:** 2. Choosing a different meal slot first adds one tap.

**Friction found:**

- The slot must be chosen before tapping the chip; a meal logged late lands in the time-of-day slot unless the user notices.
- On phones the chips scroll horizontally, so only the first few saved meals are visible without swiping.
- Undo is only available for the 4 seconds the toast is visible.
- Food search covers 252 generic foods from the Canadian Nutrient File 2026 (built in `d59d10d`); some popular items, such as Greek yogurt, aren't in it under a plain name and need Quick add or From a label ([data/FOODS.md](data/FOODS.md)).

**Changed during development:** saved meals moved to one-tap chips on the main nutrition screen; Undo on add and delete; provenance badges so database, label, estimate and user values are distinguishable (`6848670`), now worded "Verified · database", "Verified · label", "User-entered" and "Estimate" (`abd1021`); the chips' accessible names now start with their visible text, which fixed axe's `label-content-name-mismatch` failure, and the chip row scrolls inside its card instead of widening the page on phones (`50b8f8a`).

**Remaining issues:** move the slot choice next to the confirmation (or let the toast change it).

## Journey 3: daily check-in

**Goal:** record sleep and how the body feels in under 30 seconds and get a readiness estimate.

**Steps:**

| #   | Action                                                                                                                 | Where                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1   | Tap **30-second check-in** on the readiness card                                                                       | `readiness-card.tsx:92`                         |
| —   | The form is prefilled: sleep hours from the profile's typical sleep, the four 1–5 ratings at a neutral 3, no pain flag | `draftFrom`, `src/lib/nutrition-ui/recovery.ts` |
| 2–5 | Set sleep quality, energy, soreness and stress (one tap each, only if not 3)                                           | `checkin-form.tsx`                              |
| 6   | Adjust sleep hours if different (stepper, 0.5 h steps)                                                                 |                                                 |
| 7   | Tap **Save check-in**                                                                                                  |                                                 |
| —   | Score (0–100), level (Train / Reduce / Recover) and up to three reasons are shown                                      | `assessReadiness`                               |

**Taps:** minimum 2 (open, save with defaults); typically 4–7. If today's check-in exists, the page shows the result with **Edit**.

**Friction found:**

- Neutral defaults make it possible to save without considering each rating; the result then reflects defaults, not the user.
- Recovery is not in the mobile tab bar. On phones it is reached from the dashboard readiness card, the Today's training card, insight cards or the Supplements and Nutrition pages; if the user hides the readiness module, the path is longer.
- The readiness card's copy says "Four quick sliders" (`readiness-card.tsx:90`), but the form uses 1–5 segmented buttons.

**Changed during development:** a single-screen form (one stepper, four segmented scales, one switch) with prefilled values; a pain flag always gives "Recover" and advice not to train through pain.

**Remaining issues:** reconsider neutral prefills (or mark untouched ratings); add Recovery to the mobile navigation or the top bar; fix the "sliders" wording.

## Journey 4: weekly review

**Goal:** see what was done this week, compared with last week and the plan, and what to change.

**Where it lives:**

- **Dashboard → Weekly summary** (full-width module): each day's sessions or missed planned days, total working sets and volume with deltas "vs previous 7 days" (`dashboard/weekly-summary-card.tsx`). 0 taps (scroll).
- **Coach → Weekly summary** card: a rule-based summary built from the same data (`coach/weekly-summary-card.tsx`). 1 tap.
- **Progress → Overview** with range control, volume per week with previous-period overlay, sessions per week against plan and a training calendar. 1 tap; other tabs (Volume, Strength, Body, Nutrition, Records) 1 more each.
- **Training → Muscles**: which muscles got how many weighted sets this week and which are under the typical range. 2 taps.

**Friction found:** the week's story is split across four screens with overlapping numbers; there is no single "review my week" flow that ends with a decision (for example, adjusting the plan). "This week" means two different things: the dashboard's weekly summary uses the last 7 days including today (`src/components/dashboard/weekly-stats.ts`), while the muscle map's "This week" runs Monday to today (`rangeFor` in `muscle-activity.ts`), so the two can show different numbers for the "same" week.

**Changed during development:** weekly summary module with week-over-week deltas, records timeline, previous-period overlays and sessions-per-week chart (`f45a2aa`); the muscle map with under-trained recommendations; the plan editor, so insights can be acted on (`6848670`).

**Remaining issues:** one review screen that links findings to actions; consistent week definitions across screens.

## Cross-cutting observations

- **Strengths:** consistent page structure (header, primary action, cards); skeletons shaped like the page; empty states that say what to do next; estimates labelled as estimates; destructive actions confirmed; large touch targets (44 px default, 56 px "touch" buttons in the logger).
- **Dashboard density:** since `abd1021`, new profiles and the demo show six modules by default (today's workout, readiness, weekly summary, nutrition, muscle map, insight) instead of all nine; strength, the 6-week trend and hydration/supplements are available in Customize, and "Reset to default" restores that set. Existing stored profiles keep their layout.
- **Onboarding:** each optional field says what its answer is used for, for example that body fat isn't used in calculations yet, the free-text limitation note isn't read by the plan generator, and allergies filter meal ideas but not food search (`abd1021`).
- **Navigation:** five tabs on mobile leave Recovery, Supplements and Settings to the top bar (Settings only) and in-page links.
- **Not done:** usability testing, first-run testing with someone new to the app, and testing on real phones in a gym.
