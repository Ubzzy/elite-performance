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

**Where it lives (since the weekly review):**

- **Weekly review** (`/app/review`, `components/review/review-view.tsx`): reached from the dashboard's "This week" card (1 tap), the sidebar, the Progress header and the Coach weekly card. It opens on last week early in a new week (Monday to Wednesday, when last week has workouts) and on this week otherwise, with a two-way switch.
- **Dashboard → This week**: a Monday-to-Sunday strip, sessions against the plan and working sets against the same days last week (`dashboard/week-card.tsx`).
- **Coach → Weekly summary** stays a rolling "last 7 days" summary and is labelled that way; **Progress** keeps the long-range charts; **Training → Muscles** keeps the map.

**Friction found (before):** the week's story was split across four screens with overlapping numbers, with no flow that ended in a decision, and "this week" meant the last 7 days on the dashboard but Monday to today on the muscle map. A half-finished week was compared with a whole one, and "under-trained" listed muscles whose planned day hadn't come yet.

**Changed:** one week definition (`lib/domain/coach/week.ts`: Monday to Sunday, compared with the same days of the week before); one screen that ends in suggestions with their reasons; plan changes only from a finished week, applied after approval in a dialog that lists each change, and undoable; a partial week compares each muscle group with what was planned by today. "Last 7 days" is now the label wherever a rolling window is meant (nutrition trend, coach summary, dashboard muscle map). The record count was too loose to mean anything (21 "new PRs" in one demo week); notable records now need a 2.5% estimated 1RM gain on a lift with history (7 in the same week).

**Remaining issues:** suggestions come from fixed rules and only add sets; they don't move days, swap exercises or plan a lighter week. Undo is kept on the device that applied the change. Consistency is measured against the current plan, because earlier plans aren't stored per week.

## Cross-cutting observations

- **Strengths:** consistent page structure (header, primary action, cards); skeletons shaped like the page; empty states that say what to do next; estimates labelled as estimates; destructive actions confirmed; large touch targets (44 px default, 56 px "touch" buttons in the logger).
- **Dashboard density:** the phone dashboard was about 3,100 CSS px tall (3.4 screens on a Pixel 7) with all six default modules at full size. It is now about 1,800 px: readiness and nutrition sit side by side in compact form, the week is one compact card, the today card shows a one-line exercise preview, records only appear when there is one, and Customize moved below the content. A dashboard nobody customised (no saved order, and a hidden set that some version used as its default) follows the current default; saved layouts are kept.
- **Onboarding:** each optional field says what its answer is used for, for example that body fat isn't used in calculations yet, the free-text limitation note isn't read by the plan generator, and allergies filter meal ideas but not food search (`abd1021`).
- **Navigation:** the phone's five tabs are Dashboard, Training, Nutrition, Progress and Recovery (since 2026-12-27, when Recovery, a daily check-in, replaced Coach). The coach is a labelled link in the top bar beside Settings; Supplements and the weekly review are reached from in-page links and the desktop sidebar.
- **Not done:** usability testing, first-run testing with someone new to the app, and testing on real phones in a gym.

## UX audit and fixes, 2026-12-27

A second, prioritised audit re-checked the open items above against the code and phone screenshots (Pixel 7, demo mode), from five viewpoints: first-time gym-goer, fast lifter, between sets, small phone, and someone who wants progress in plain words. It is an expert review by the developer; no usability testing has been done. Design guidance and sources are in [UX_RESEARCH.md](UX_RESEARCH.md).

**Fixed:**

- Recovery is in the phone tab bar in place of Coach; Coach moved to a labelled link beside Settings.
- Weight entry: hold − / + to repeat (about 4 steps a second, then 7 after the first 10), the number is selected when the field is tapped, and an empty weight starts at the bar (20 kg / 45 lb) or four steps in. 60 kg from empty went from 25 taps to 17, or one hold.
- The next set repeats the reps just done as well as the load (untouched sets only).
- Rest timer: a "Rest over · Next: …" bar stays up for up to two minutes, and the screen is kept awake while resting where the browser supports it. Toasts move above the rest bar while it shows.
- Undo toasts stay at least 10 s and pause on hover, focus or touch; Undo and close are 44 px.
- The recovery check-in starts with no rating chosen and needs all four before Save, so untouched ratings are never saved as answers.
- Text-field outlines meet 3:1; RIR buttons are 44 px; labels are at least 12 px.
- Tab rows fade at the edge while more tabs are off-screen; the exercise library opens with the muscle list closed on phones; the dashboard's Log link opens nutrition at Log food; the plan page's duplicate History button is gone.
- The plan page said the next workout was "today" on a rest day while the dashboard said "tomorrow".

**Still open:**

- Swap is disabled once a set of that exercise is logged.
- Starting a workout and logging food wait on the network when signal is weak.
- The workout card stacks several notes before its first set; layout at 360 px wide is not verified.
- A saved meal needs its meal slot chosen first.
- No table alternative for the overview and nutrition charts.
