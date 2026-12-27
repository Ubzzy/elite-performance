# Design system

This documents the design system as implemented in `src/app/globals.css`, `src/components/ui/**`, `src/components/charts/**` and the muscle map. It describes what the code does on 2026-12-27; where something is a known gap it says so. Accessibility findings are in [ACCESSIBILITY.md](ACCESSIBILITY.md).

The app has two themes of one brand, **Ember**: dark (warm coal) and light (paper and ink). It follows the device's setting; Settings → Appearance offers System, Light and Dark, kept on the device only (`localStorage` key `ep-theme`, applied to `<html data-theme>` by a small script in `<head>` before first paint, so there is no flash of the other theme).

## Brand

- **Name:** ELITE PERFORMANCE. Wordmark: "ELITE" in the condensed display face, extra bold, with "PERFORMANCE" spaced out underneath at small size. In tight spaces "ELITE" alone, with "Performance" kept for screen readers.
- **Mark:** a split "E" whose middle bar points forward (`MARK_PATH` in `src/components/app/logo.tsx`), on a 32-unit grid so it stays crisp at 16 px. One shape, one colour: ember on coal or paper, or coal on ember. App icon: the mark on a graphite tile (`src/app/icon.svg`). Share image: `src/app/opengraph-image.tsx`. Don't outline, rotate, recolour per section or add effects. A quick search found no well-known fitness mark it could be confused with; it has not been legally cleared.
- **Colour:** ember is the one signature colour, used for the main action on a screen, the current item, progress and the logo. Labels and navigation stay neutral. Glacier (dark) and cobalt (light) are the second data colour.
- **Type:** Archivo (condensed, variable, SIL OFL 1.1) for headings and numbers; Inter for text. Uppercase only for page titles, the dashboard hero and the exercise name in a workout.
- **Imagery:** pictures only where they carry information: the body diagram, the exercise figures and real product screens. No stock photography (people ignore filler photos; see UX_RESEARCH.md), no food photos (they misstate portions), nothing behind numbers or text, and nothing in the set-logging area.
- **Voice:** plain, direct and encouraging. Say what to do next and why in one sentence; label estimates as estimates; no hype, streak pressure or medical claims.
- Brand board: [brand/board.html](brand/board.html).

## Colour tokens

Tokens are CSS custom properties on `:root` (dark) and `[data-theme="light"]` / `prefers-color-scheme: light` (light), exposed to Tailwind through `@theme inline` (for example `--surface-2` → `bg-surface-2`). Screens are designed once against the tokens.

| Token | Dark | Light | Role |
| --- | --- | --- | --- |
| `--background` | `#0c0b0a` coal | `#f5f3ee` paper | Page |
| `--surface` | `#161412` | `#ffffff` | Cards |
| `--surface-2` | `#1f1c19` | `#efece6` | Hero card, tiles inside cards, active workout card |
| `--surface-3` | `#2a2622` | `#e5e1d9` | Controls on `surface-2`, figure fill, tracks |
| `--border` / `--border-strong` | `#2e2a25` / `#423c35` | `#dcd7ce` / `#c2bcb1` | Hairlines, figure outlines |
| `--field-border` | `#776e62` | `#857e72` | Text-field outline (3:1 or more on its surface) |
| `--foreground` | `#f2ede4` bone | `#16140f` ink | Text |
| `--muted` / `--subtle` | `#b3aa9c` / `#9a9184` | `#4f4a43` / `#5f594f` | Secondary text / metadata |
| `--accent` | `#ff6b2c` ember | `#ff6b2c` ember | Fills: main button, current item, progress, logo |
| `--accent-ink` | `#ff6b2c` | `#b93d0a` | Orange text (deeper on paper for contrast) |
| `--accent-foreground` | `#1a0800` | `#1a0800` | Text on ember |
| `--secondary` | `#7cc4e8` glacier | `#2a52be` cobalt | Second data series, recovery |
| `--success` / `--warning` / `--danger` | `#4cc38a` / `#f2b441` / `#ff5d6c` | `#1a7a4c` / `#8a5a00` / `#c22f3d` | States |

Depth comes from tone, not outlines or shadows: each surface step is a little lighter (dark) or darker (light). Only dialogs and toasts keep a shadow.

### Measured contrast

Computed on 2026-12-27 with the WCAG 2.x relative-luminance formula (a Python script, not a browser tool). AA needs 4.5:1 for text and 3:1 for large text and UI boundaries.

| Pair | Dark (on background … surface-3) | Light (on background … surface-3) |
| --- | --- | --- |
| foreground | 16.9 … 12.9 | 16.6 … 14.0 |
| muted | 8.6 … 6.5 | 7.0 … 5.9 (as `#4f4a43`: higher) |
| subtle | 6.3 … 4.8 | 5.2 … 4.4 on surface-3; metadata on surface-3 is avoided |
| accent-ink | 6.9 … 5.3 | 5.1 … 4.3 on surface-3 (large text only there) |
| text on ember (`#1a0800`) | 6.9 | 6.9 |
| field-border | 3.5 … 2.7 on surface-3 | 3.4 … 2.9 on surface-3 |

Known gaps: ember as a progress fill on paper is about 2.6:1 against the page; the number beside every bar carries the value. Fields are never placed on `surface-3`.

## Typography

- **Display:** Archivo variable (weights 100–900, widths 62–125 %, Latin subset, 93 KB woff2) from `src/app/fonts/ArchivoVariable-latin.woff2`, used through the `font-display` utility at 75 % width. Headings, big numbers, stepper values, set rows and the session timer.
- **Text:** Inter variable (Latin subset) for body and controls. Monospace uses the system stack.
- **Numbers:** `tabular` (`font-variant-numeric: tabular-nums`) for figures that change in place.

| Use | Classes |
| --- | --- |
| Landing hero | `font-display` 3 → 4.5 → 5.25 rem, extra bold, uppercase |
| Page title (`PageHeader`) | `font-display` 2.25 → 3 rem, bold, uppercase |
| Dashboard hero title, exercise name in a workout | `font-display` about 2.1–2.75 rem, bold, uppercase |
| Card title | `font-display text-lg`, sentence case |
| Section labels on dashboard cards | `text-xs` semibold uppercase, spaced, muted |
| Body and controls | `text-sm`; descriptions `text-muted` |
| Badges | `text-xs` semibold, sentence case |

## Spacing and layout

- **Spacing** uses Tailwind's 0.25 rem scale. The most used gaps are `gap-2` (0.5 rem), `gap-3` (0.75 rem), `gap-1.5` and `gap-4`. Cards use `p-5` (1.25 rem), with `CardHeader` `p-5 pb-3` and `CardContent` `p-5 pt-0`.
- **Page frame:** `main` is `max-w-6xl` (72 rem), padded `px-4` → `sm:px-6` → `lg:px-8`, `pt-6` → `lg:pt-10`. On phones the bottom padding clears the fixed tab bar plus the safe-area inset.
- **Shell:** a fixed sidebar (`--sidebar-width: 15.5rem`) from `md` up; below `md`, a sticky top bar (wordmark, a labelled Coach link and Settings) and a fixed bottom tab bar (`--tabbar-height: 4.25rem`, five items: Dashboard, Training, Nutrition, Progress, Recovery). `--safe-top` and `--safe-bottom` read `env(safe-area-inset-*)`, with `viewportFit: cover`.
- **Dashboard grid** (`src/components/dashboard/layout.ts`): 2 columns on phones (only readiness and nutrition share a row; every other module is full width), 2 columns at `md`, 12 columns at `lg`. Each module has a preferred span (for example Today's training 8 of 12, readiness, nutrition and this week 4 each). Rows are packed in the user's saved order, and spare columns in a row are shared among its modules, so there are no holes and visual order always equals DOM order. Dashboard cards use container queries (`@container` with `@3xs`, `@md`, `@sm`, `@lg`, `@xl`, which are 16, 28, 24, 32 and 36 rem in Tailwind 4). Below `@3xs` a card shows its compact form: readiness as the score and its label, nutrition as two bars, and the header link as an icon with an accessible name.

## Breakpoints

Tailwind 4 defaults, no custom breakpoints: `sm` 40 rem (640 px), `md` 48 rem (768 px), `lg` 64 rem (1024 px), `xl` 80 rem (1280 px), `2xl` 96 rem (1536 px). `md` is the switch between the mobile shell (top bar + tab bar) and the desktop shell (sidebar). Usage counts in `src`: `sm:` 230, `lg:` 97, `md:` 31, `xl:` 8, `2xl:` 1.

## Radii, borders and elevation

- Radius tokens (tighter than before, for a more precise feel): `--radius-xs` 0.25 rem, `sm` 0.375, `md` 0.5, `lg` 0.625, `xl` 0.75, `2xl` 1 rem. Buttons `rounded-lg`, cards `rounded-xl`, badges `rounded-sm`.
- Cards have no outline and no shadow; surfaces step in tone. Outlines remain on text fields (for 3:1 boundaries) and dashed empty states.
- Elevation: only `shadow-pop` on dialogs and toasts.
- Dialog backdrop: coal at 60 % with a 4 px blur.

## Iconography

`lucide-react` icons throughout, sized by context (`size-4` in small buttons, `size-5` in standard and icon buttons, `size-[1.35rem]` in the tab bar). Decorative icons carry `aria-hidden="true"`; icon-only buttons and links have an `aria-label` (for example "Settings", "Close dialog", "Dismiss notification", "Move Bench press up").

## Motion

- Principles: short, functional motion; nothing loops except loading indicators; no animation library ([ADR 0011](decisions/0011-css-only-motion.md)).
- Tokens (`globals.css`): `animate-fade-in` 240 ms (page content, dialog backdrop), `animate-rise` 320 ms (toasts, some panels), `animate-pop` 200 ms (dialogs), all `cubic-bezier(0.2, 0.8, 0.2, 1)`; `animate-shimmer` 1.6 s linear loop for skeletons. Interactive transitions are 150–200 ms on colour, border, opacity and a 1 px press (`active:translate-y-px`).
- **Reduced motion:** a global `@media (prefers-reduced-motion: reduce)` rule sets animation and transition durations to 0.01 ms, runs animations once and disables smooth scrolling. Components add `motion-reduce:transition-none` or `motion-safe:` variants, and the workout logger and muscle map check the media query before scripted scrolling. Recharts charts use its default `isAnimationActive: "auto"`, which turns animation off under reduced motion; several charts disable animation outright.

## Components (`src/components/ui`)

All interactive primitives share the same focus treatment: a 2 px `ring` outline with a 2 px offset on `:focus-visible` (global rule plus per-component classes), and none on mouse focus.

| Component | Variants and sizes | States |
| --- | --- | --- |
| `Button` (`buttonVariants`) | `primary`, `secondary`, `ghost`, `outline`, `danger`; sizes `sm` (36 px), `md` (44 px, default), `lg` (48 px), `touch` (56 px, for the gym), `icon` (44 px), `icon-sm` (36 px); `block` | Hover colour change; active 1 px press; disabled 50 % opacity and no pointer events; `loading` shows a spinner, disables the button and sets `aria-busy` |
| `Badge` | `neutral`, `accent`, `secondary`, `success`, `warning`, `danger`, `outline` | Static |
| `Card` (+ `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`) | — | Static |
| `Dialog` | sizes `sm`, `md`, `lg`; optional footer; `dismissible` | Native `<dialog>` with `showModal()` (top layer, inert background, focus contained); focuses the first field or control on open; Escape and backdrop click close; focus returns to the trigger |
| `Input`, `Textarea`, `Select` | Input and Select 44 px high; 16 px text on phones (avoids iOS zoom on focus), 14 px from `sm` | Hover border; focus: accent border plus a soft accent ring; `aria-invalid="true"` turns the border red; disabled 50 % opacity. `FieldError` renders `role="alert"` text to link with `aria-describedby`; `FieldHint` for help text |
| `Label` | — | — |
| `Stepper` | `md` (44 px buttons) and `lg` (56 px) | Text input with `role="spinbutton"`, `aria-valuemin/max/now/text`; − and + buttons labelled "Decrease/Increase {label} by {step}", disabled at the limits |
| `Segmented` | `sm` (36 px), `md` (44 px), `lg` (48 px) | `role="radiogroup"` of `role="radio"` buttons with arrow-key movement; disabled options skipped |
| `Switch` | 28 × 48 px | `role="switch"`, `aria-checked`; disabled 50 % |
| `Tabs` (+ list, trigger, content) | 44 px triggers | `tablist` / `tab` / `tabpanel` with `aria-selected`, `aria-controls` and arrow-key movement |
| `Progress`, `RingProgress` | `Progress` sizes `sm`, `md`, `lg` | `role="progressbar"` with `aria-valuetext` |
| `Stat` | optional trend arrow | — |
| `Skeleton` | — | Decorative (`aria-hidden`); used inside `aria-busy` regions with screen-reader text |
| `EmptyState` | `compact` | Icon, title, description and an optional action |
| `Toast` (`useToast`) | `success`, `error`, `info`, `warning`; optional action (for example Undo) | Polite live region; 4 s by default, 6 s for errors; dismiss button |

Feature components follow the same pattern: page-level loading uses skeletons shaped like the page, errors use an `ErrorBlock` with a Retry button (`src/components/training/page-state.tsx`), and empty data uses `EmptyState` with a next step.

## Data visualisation

Charts are Recharts 3 wrapped in `src/components/charts` and `src/components/progress/charts.tsx`; the macro donut, ring progress, calendar heatmap and muscle map are custom SVG or HTML.

- **Colour:** series colours are for marks only, never text. `accent` is the main series, `secondary` the second; `border-strong` is used for neutral comparison marks such as "plan" bars beside actuals. Grid lines use `border`. Macro donut: protein `secondary`, carbs `accent`, fat `warning` (`macro-donut.tsx`).
- **Reference lines:** targets and limits are dashed lines in the `muted` colour, never a series colour. Previous-period overlays are lighter dashed series with a legend.
- **Text:** axis ticks in `subtle` at 12 px, compact numbers (12,500 → 12.5K), short dates ("Dec 16") formatted without locale or time-zone surprises, tabular figures.
- **Sizing:** `ChartFrame` gives each chart a fixed height and renders a same-height skeleton until the client has hydrated, so layouts don't jump.
- **Text alternatives:** `ChartFrame` renders `role="img"` with an `aria-label` that says what the chart shows (for example "Daily protein against a 150 g target over 14 logged days"). Key analytics also have an adjacent data table with a screen-reader caption (volume per muscle, strength best sets, records, body measurement changes, history sets). The overview and nutrition trend charts have labels but no table.
- **Calendar heatmap:** four steps (`surface-3`, `accent` at 30 %, 60 %, 100 %); each day has a title and screen-reader text.

## Muscle-map colour scale

`src/components/muscle-map/muscle-map.tsx`, with levels from `activityLevel` in `src/lib/domain/training/muscle-activity.ts` (weekly weighted sets compared with the experience-based typical range):

| Level | Label | Fill | Contrast vs `surface` | vs level 0 |
| --- | --- | --- | --- | --- |
| 0 | Not trained | `surface-3` | 1.20 | — |
| 1 | Light (below half the typical minimum) | `color-mix(in oklab, accent 28 %, surface-3)` ≈ `#48583a` | 2.46 | 2.05 |
| 2 | Moderate (below the minimum) | accent 44 % ≈ `#637840` | 3.87 | 3.23 |
| 3 | Productive (within the range) | accent 72 % ≈ `#94b544` | 8.03 | 6.70 |
| 4 | High (above the typical maximum) | `accent` | 14.93 | 12.45 |

Hex values were computed by converting to OKLab and mixing as the CSS does; a browser may round slightly differently. Each level also gets a matching stroke, and the selected muscle gets a `foreground` outline with a thicker stroke. In the exercise diagram, primary muscles use `accent` and secondary muscles accent 40 % (≈ `#5c703f`; 4.32:1 against primary).

Adjacent levels differ by only 1.58–2.08:1, so the colour steps are not the only cue: a text legend sits under the figure, every muscle button's accessible name includes its level ("Quads, productive"), and the side panel gives the numbers. Untrained muscles are separated from the silhouette by their `border-strong` outline, not by fill.
