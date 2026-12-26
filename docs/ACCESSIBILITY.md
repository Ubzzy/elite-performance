# Accessibility

Target: WCAG 2.2 level AA. This document has three parts: what is checked automatically, an **expert review** of the code and interaction design against WCAG 2.2 AA, and the known gaps. Status as of 2026-12-26 (commit `b4b4b55`).

> **What this is and isn't.** The expert review below is the author's own review of the source code and behaviour, done without assistive-technology users. **No testing with disabled users or with screen readers on real devices has been done.** Automated checks catch only part of WCAG. Treat this as a starting point, not a conformance claim.

## Automated checks

`tests/e2e/a11y.spec.ts` runs axe-core (`@axe-core/playwright`) with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` on the landing page and, in demo mode with synthetic data, on nine app screens: `/app`, `/app/training`, `/app/training/muscles`, `/app/training/library`, `/app/nutrition`, `/app/recovery`, `/app/progress`, `/app/coach` and `/app/settings`. A page fails if axe reports any violation. It runs in the `e2e` job of `.github/workflows/ci.yml` on desktop Chromium (1440 × 900). It does not run on the mobile profile, and it checks each page in its initial state only (no dialogs open, default tabs).

### Latest CI results (read from GitHub Actions on 2026-12-26)

| Commit                       | Run         | axe result                                 |
| ---------------------------- | ----------- | ------------------------------------------ |
| `418c752` (axe checks added) | 51918343125 | 10 of 10 pages failed                      |
| `db56640` (fixes)            | 51919474164 | 9 of 10 pages pass; `/app/nutrition` fails |
| `50b8f8a` (nutrition fixes)  | 51922084430 | 10 of 10 pages pass                        |

Violations reported on `418c752` (unchanged on `bba8639`, which only renamed a migration):

- `label-content-name-mismatch` (serious) on every app page: the logo link's `aria-label` ("ELITE PERFORMANCE dashboard") didn't contain its visible text.
- `color-contrast` (serious): `subtle` text (then `#757d89`) on `surface-2` panels.
- `aria-valid-attr-value` (critical) on one page: the food search box's `aria-controls` pointed at a results list that wasn't rendered.
- `aria-hidden-focus` (serious) on one page: a focusable Recharts surface (the readiness trend chart) inside an `aria-hidden` container.

`db56640` fixed these: logo links now take their name from their visible text, `subtle` was raised to `#8b93a0` (now ≥ 5.09:1 on every surface, see below), the readiness chart's Recharts accessibility layer is turned off and its surface is not focusable, and the food search sets `aria-controls` only when the results list exists.

**Failing on `db56640`, fixed in `50b8f8a`:** `label-content-name-mismatch` (serious) on 4 saved-meal quick-add buttons on `/app/nutrition` (`src/components/nutrition/nutrition-view.tsx`). The visible text was "{meal} {kcal} kcal · {protein} g protein" but the `aria-label` was "Add {meal} to {slot}, {kcal} kcal, {protein} grams protein", so speech-input users saying the visible words might not match. The `aria-label` was removed: the accessible name is now the visible text followed by visually hidden text ", add to {slot}".

The `db56640` run also failed the mobile navigation test (`tests/e2e/mobile.spec.ts`), which is relevant to pointer access on phones: on the Pixel 7 profile, after navigating to Nutrition, Playwright could not click the bottom tab bar's **Progress** link because a `<ul class="flex flex-col gap-3">` inside the main content "intercepted pointer events". It had failed on every CI run since `f45a2aa`. Cause: single-column grids used an implicit track whose minimum width is `auto`, so wide content (the saved-meal row, macro bars) widened the page past the viewport and over the tab bar. `50b8f8a` gives single-column grids across the app a shrinkable track (`grid-cols-1`, i.e. `minmax(0, 1fr)`) and adds `min-w-0` to `<main>`, so that content scrolls inside its card. The test passed in CI on `50b8f8a` and `d173144`, and Nutrition no longer overflows horizontally at narrow widths.

## Expert review (WCAG 2.2 AA)

Each item cites the code it is based on. "Met" means the reviewer found no problem in the code; it is not a test result.

### Keyboard and focus (2.1.1, 2.1.2, 2.4.3, 2.4.7, 2.4.11)

- **Skip link:** the first focusable element is "Skip to content" (`src/app/layout.tsx`), targeting `<main id="main-content" tabIndex={-1}>`.
- **Visible focus:** a global `:focus-visible` rule draws a 2 px lime outline with a 2 px offset (15.82:1 against the background); mouse focus shows none. Buttons, links, tabs, switches and steppers repeat it in their own classes. Muscle shapes get a `ring`-coloured 2 px stroke on focus. Sticky headers could still partly cover a focused element near the top of a scrolled page (2.4.11); this was not checked in a browser.
- **Focus order:** DOM order. The dashboard grid never uses `grid-flow-dense`, so visual order equals reading and focus order even after the user reorders modules (`src/components/dashboard/layout.ts`).
- **Composite widgets** use one tab stop and arrow keys: `Tabs` (tablist), `Segmented` (radiogroup), and the muscle map (arrow keys, Home/End, Enter/Space to select, Escape to clear; the tab stop follows the selection).
- **Dialogs** use the native `<dialog>` with `showModal()`: the background is inert, focus moves to the first field or control, Escape closes, and focus returns to the trigger (`src/components/ui/dialog.tsx`). No keyboard trap was found.
- **Reordering without drag:** the plan editor and the dashboard customize dialog use "Move up/down" buttons with names such as "Move Bench press up", move focus sensibly after a move or removal, and announce the change in a polite live region (`plan-editor.tsx`, `customize-dialog.tsx`). This also covers 2.5.7 Dragging Movements.

### Screen-reader semantics (1.1.1, 1.3.1, 4.1.2, 4.1.3)

- **Landmarks and headings:** each app screen renders an `h1` (usually through `PageHeader`); navigation regions are labelled ("Main" for both the sidebar and the mobile tab bar, only one of which is displayed at a time; "Training sections").
- **Muscle map:** a labelled `role="group"` with a screen-reader hint explaining the keys. Each muscle (both sides together) is a `role="button"` with `aria-pressed` and a name that includes its level, for example "Quads, productive"; a muscle drawn in both views has one control, with the second drawing hidden from assistive technology. Selecting a muscle updates a polite status ("Showing details for Quads"), and the side panel gives the numbers as text. When the map is not interactive (dashboard card, exercise diagram), it is a single `role="img"` with a label, and the exercise dialog lists the primary and secondary muscles beside it.
- **Charts:** `ChartFrame` renders `role="img"` with a label that says what is plotted and over what range. Volume per muscle, strength best sets, records, body-measurement changes and workout history also have data tables with screen-reader captions. The overview and nutrition trend charts have only the label, so their values are not available to screen-reader users (gap).
- **Calendar heatmap:** a labelled list; each day has screen-reader text.
- **Status messages:** toasts are a polite live region; the rest timer is `role="timer"` with a separate polite announcement rather than a per-second readout; loading regions are `aria-busy` with screen-reader text; progress bars and rings are `role="progressbar"` with `aria-valuetext`.
- **Steppers** expose `role="spinbutton"` with min, max, current value and a text value including the unit; their − and + buttons are named ("Decrease weight by 2.5").
- **Icons** are `aria-hidden`; icon-only controls have names.

### Forms and errors (1.3.5, 3.3.1, 3.3.2, 3.3.3, 3.3.7)

- Fields have visible labels. Errors set `aria-invalid="true"`, appear as text linked with `aria-describedby`, and use `role="alert"` (`FieldError`, auth form, quick add, onboarding, history edit, plan editor).
- Onboarding validates per step, sends the user to the first step with an error and focuses the first invalid field or alert (`onboarding-flow.tsx`). Each new step moves focus to its heading.
- The onboarding draft survives a refresh (`sessionStorage`), and the recovery check-in prefills typical sleep and neutral ratings, so users don't re-enter information (3.3.7 Redundant Entry).
- Authentication: email and password or an emailed magic link; no cognitive test (3.3.8). Password fields are standard inputs, so password managers and paste work.
- Destructive actions on whole records ask for confirmation (discard a workout, delete all data; deleting an account requires typing a confirmation word). Adding or deleting a food entry happens at once and offers Undo in a toast.

### Colour and contrast (1.4.1, 1.4.3, 1.4.11)

Measured with the WCAG formula on 2026-12-26 (details in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#measured-contrast)):

- Text tokens on all four surfaces: `foreground` 14.42–18.33, `muted` 6.58–8.36, `subtle` 5.09–6.47, `danger` 5.68–7.22, other accents ≥ 8.92. All meet 4.5:1.
- Button text: primary 15.38, danger 7.15. Badge text on its tint: 5.86–11.41.
- Focus outline: ≥ 13.77 on every surface.
- **Non-text contrast gaps:** text-field fill and outline are 1.08:1 and 1.31:1 against cards; muscle-map adjacent levels differ by 1.58–2.08:1. Colour is not the only cue on the map (text legend, level in each muscle's name, numbers in the panel), but the field boundaries are a 1.4.11 gap.
- Status is never colour-only: readiness shows a word (Train / Reduce / Recover) and reasons; food entries show a text badge (Verified · database / Verified · label / User-entered / Estimate).

### Motion (2.3.3, 2.2.2)

The global reduced-motion rule shortens all CSS animations and transitions to 0.01 ms and disables smooth scrolling; scripted scrolls check the preference; Recharts animation is off under reduced motion by default. The only looping animations are loading indicators (skeleton shimmer and spinners), which stop under reduced motion. No auto-playing media.

### Touch targets (2.5.8)

Most controls are at least 44 × 44 px: `md` buttons, inputs, icon buttons, stepper buttons (44 or 56 px), tabs, mobile tab-bar links (`min-h-11`), the dialog close button. Smaller targets: `sm` buttons and `sm` segmented options (36 px high), the toast dismiss button (36 px), chip links on the muscle-map card (28 px high), and the switch (28 × 48 px). All of these are at least 24 px, the AA minimum. **Muscle shapes** on the map are irregular and some (forearms, side delts, adductors) are small on a phone; their rendered size was not measured. Every muscle is reachable by keyboard, and the text panel offers larger buttons for the most-trained and under-trained muscles, but not for all 20.

### Text resize, reflow and orientation (1.4.4, 1.4.10, 1.3.4)

- The viewport does not disable zoom (no `maximum-scale` or `user-scalable`). Type uses `rem`, and `text-size-adjust` is 100 %.
- Layouts are single-column below 640 px, using a shrinkable grid track so wide content can't widen the page, and the mobile test checks for no horizontal overflow on the dashboard; wide data tables scroll inside their own container.
- Chart text is a fixed 12 px inside SVG and some compact labels are 10–11 px; they scale with browser zoom but not with a larger default font size.
- 200 % zoom and 320 px reflow were **not** checked in a browser for this review.

### Other

- `lang="en"` on `<html>`; page titles follow "{Page} · ELITE PERFORMANCE".
- Time limits: none, except that toasts disappear after 4 s (6 s for errors). The Undo action on food adds and deletes is only available for those 4 s; the entry can still be re-added or deleted by hand afterwards, but a user who needs more time can't reach Undo (possible 2.2.1 concern).

## Known gaps

1. Text-field boundaries are below 3:1 (1.4.11).
2. Overview and nutrition trend charts have no table or text list of their values.
3. Small muscle shapes may be hard to tap on phones; target sizes not measured.
4. Undo for food entries is only available while its 4-second toast is visible.
5. Axe runs only on initial page states on desktop; dialogs, the workout logger, onboarding, the plan editor and the mobile layout are not scanned.
6. No manual screen-reader pass (VoiceOver, TalkBack, NVDA), no 200 % zoom test, and no testing with disabled users.
