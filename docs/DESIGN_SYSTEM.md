# Design system

This documents the design system as implemented in `src/app/globals.css`, `src/components/ui/**`, `src/components/charts/**` and the muscle map. It describes what the code does on 2026-12-26; where something is a known gap it says so. Accessibility findings are in [ACCESSIBILITY.md](ACCESSIBILITY.md).

The app has one theme: dark (`color-scheme: dark`, `<html class="dark">`, `themeColor #07080a`). There is no light theme.

## Colour tokens

Tokens are CSS custom properties on `:root` and are exposed to Tailwind through `@theme inline` (for example `--surface-2` → `bg-surface-2`).

| Token | Value | Role |
| --- | --- | --- |
| `--background` | `#07080a` | Page background |
| `--surface` | `#0f1114` | Cards, dialogs, sidebar, tab bar |
| `--surface-2` | `#171a1f` | Raised areas inside cards, secondary buttons, inputs' hover, toasts |
| `--surface-3` | `#1f232a` | Hover on `surface-2`, untrained muscles, chart and ring tracks, skeleton highlight |
| `--border` | `#262a31` | Default border and chart grid |
| `--border-strong` | `#363b44` | Emphasised borders, outline buttons, "plan" comparison marks |
| `--foreground` | `#f3f5f7` | Primary text |
| `--muted` | `#a1a8b3` | Secondary text (descriptions, labels), chart reference lines |
| `--subtle` | `#8b93a0` | Tertiary metadata, chart axis ticks, legends |
| `--accent` | `#c8f53b` (lime) | Primary actions, progress, active navigation, focus ring, muscle-map scale |
| `--accent-hover` | `#d6ff5c` | Primary button hover |
| `--accent-foreground` | `#0b0e03` | Text on `accent` |
| `--accent-soft` | lime at 12 % alpha | Tinted backgrounds (active nav, accent badges) |
| `--secondary` | `#4fd8ff` (cyan) | Second data series, protein, recovery data |
| `--secondary-foreground` | `#021218` | Text on `secondary` |
| `--secondary-soft` | cyan at 12 % | Tinted backgrounds |
| `--success` / `--success-soft` | `#3ddc97` / 12 % | Positive states |
| `--warning` / `--warning-soft` | `#ffc53d` / 12 % | Attention states; fat in the macro donut |
| `--danger` / `--danger-soft` | `#ff6b6b` / 12 % | Errors, destructive actions |
| `--danger-foreground` | `#1a0303` | Text on `danger` |
| `--ring` | `#c8f53b` | Focus outline |

### Measured contrast

Ratios computed on 2026-12-26 with the WCAG 2.x relative-luminance formula (a small Node script, not a browser tool). Alpha tokens were composited over the base colour first. WCAG AA needs 4.5:1 for normal text, 3:1 for large text and for UI component boundaries.

Text tokens on each surface:

| Text \ background | `background` | `surface` | `surface-2` | `surface-3` |
| --- | --- | --- | --- | --- |
| `foreground` | 18.33 | 17.30 | 15.96 | 14.42 |
| `muted` | 8.36 | 7.89 | 7.28 | 6.58 |
| `subtle` | 6.47 | 6.10 | 5.63 | 5.09 |
| `accent` | 15.82 | 14.93 | 13.77 | 12.45 |
| `secondary` | 12.02 | 11.34 | 10.46 | 9.46 |
| `success` | 11.34 | 10.70 | 9.87 | 8.92 |
| `warning` | 12.69 | 11.98 | 11.05 | 9.99 |
| `danger` | 7.22 | 6.81 | 6.29 | 5.68 |

Other pairs:

| Pair | Ratio |
| --- | --- |
| `accent-foreground` on `accent` (primary button) | 15.38 |
| `accent-foreground` on `accent-hover` | 16.99 |
| `secondary-foreground` on `secondary` | 11.43 |
| `danger-foreground` on `danger` (danger button) | 7.15 |
| Status text on its own `-soft` tint over `surface` (badges): accent / secondary / success / warning / danger | 11.41 / 9.02 / 8.64 / 9.43 / 5.86 |
| `subtle` on `surface-2` at 50 % and 60 % over `surface` (inset panels) | 5.86 / 5.84 |
| `ring` (focus outline) on `background` / `surface` / `surface-2` | 15.82 / 14.93 / 13.77 |
| `border` on `background` / `surface` / `surface-2` | 1.39 / 1.31 / 1.21 |
| `border-strong` on `background` / `surface` / `surface-2` | 1.78 / 1.68 / 1.55 |

Every text token meets AA (4.5:1) on every surface. The lowest pairs are `subtle` (5.09–6.47:1) and `danger` on `surface-3` (5.68:1). `subtle` was raised from `#757d89` to `#8b93a0` in the latest commit after axe reported `color-contrast` failures on `surface-2` panels.

Borders are decorative separators and are well below 3:1. Text fields are `surface-2` with a `border` outline; neither the fill (1.08:1 against `surface`) nor the outline (1.31:1) reaches the 3:1 non-text contrast guideline at rest, although every field has a visible label and the focus state is strong. See [ACCESSIBILITY.md](ACCESSIBILITY.md#known-gaps).

## Typography

- **Font:** Inter variable (Latin subset, weights 100–900), self-hosted from `src/app/fonts/InterVariable-latin.woff2` (48,368 bytes) with `next/font/local` and `display: swap`. Fallback: the system UI stack. Font features `cv11` and `ss01` are on for the whole body. Monospace uses the system stack.
- **Numbers:** a `tabular` utility (`font-variant-numeric: tabular-nums`) is used for weights, reps, macros and other figures that change in place.
- **Scale in use** (Tailwind defaults; counts of class uses in `src` on 2026-12-26):

| Use | Classes |
| --- | --- |
| Landing hero | `text-4xl` → `sm:text-5xl` → `lg:text-6xl`, `font-extrabold`, `tracking-tight` |
| Page title (`PageHeader`, `h1`) | `text-2xl sm:text-3xl font-bold tracking-tight text-balance` |
| Eyebrow above titles | `text-xs font-semibold uppercase tracking-wider text-accent` |
| Card title (`CardTitle`, `h3`) | `text-base font-semibold tracking-tight` |
| Body and controls | `text-sm` (269 uses); descriptions in `text-muted` |
| Metadata, badges, axis labels | `text-xs` (215 uses) |
| Compact labels | `text-[11px]` / `text-[10px]` / `text-[0.7rem]` in 17 places (set-row labels, chart and muscle-map legends, mobile tab labels, macro donut, muscle detail, calendar heatmap, logo) |

The 10–11 px labels are below the 12 px used elsewhere for metadata; they are short labels next to larger values, but they are the first candidates to enlarge.

## Spacing and layout

- **Spacing** uses Tailwind's 0.25 rem scale. The most used gaps are `gap-2` (0.5 rem), `gap-3` (0.75 rem), `gap-1.5` and `gap-4`. Cards use `p-5` (1.25 rem), with `CardHeader` `p-5 pb-3` and `CardContent` `p-5 pt-0`.
- **Page frame:** `main` is `max-w-6xl` (72 rem), padded `px-4` → `sm:px-6` → `lg:px-8`, `pt-6` → `lg:pt-10`. On phones the bottom padding clears the fixed tab bar plus the safe-area inset.
- **Shell:** a fixed sidebar (`--sidebar-width: 15.5rem`) from `md` up; below `md`, a sticky top bar (wordmark, a labelled Coach link and Settings) and a fixed bottom tab bar (`--tabbar-height: 4.25rem`, five items: Dashboard, Training, Nutrition, Progress, Recovery). `--safe-top` and `--safe-bottom` read `env(safe-area-inset-*)`, with `viewportFit: cover`.
- **Dashboard grid** (`src/components/dashboard/layout.ts`): 2 columns on phones (only readiness and nutrition share a row; every other module is full width), 2 columns at `md`, 12 columns at `lg`. Each module has a preferred span (for example Today's training 8 of 12, readiness, nutrition and this week 4 each). Rows are packed in the user's saved order, and spare columns in a row are shared among its modules, so there are no holes and visual order always equals DOM order. Dashboard cards use container queries (`@container` with `@3xs`, `@md`, `@sm`, `@lg`, `@xl`, which are 16, 28, 24, 32 and 36 rem in Tailwind 4). Below `@3xs` a card shows its compact form: readiness as the score and its label, nutrition as two bars, and the header link as an icon with an accessible name.

## Breakpoints

Tailwind 4 defaults, no custom breakpoints: `sm` 40 rem (640 px), `md` 48 rem (768 px), `lg` 64 rem (1024 px), `xl` 80 rem (1280 px), `2xl` 96 rem (1536 px). `md` is the switch between the mobile shell (top bar + tab bar) and the desktop shell (sidebar). Usage counts in `src`: `sm:` 230, `lg:` 97, `md:` 31, `xl:` 8, `2xl:` 1.

## Radii, borders and elevation

- Radius tokens: `--radius-xs` 0.375 rem, `sm` 0.5 rem, `md` 0.75 rem, `lg` 1 rem, `xl` 1.25 rem, `2xl` 1.75 rem. In practice: buttons and inputs `rounded-lg`, cards `rounded-xl`, dialogs `rounded-2xl`, badges, chips and pills `rounded-full`.
- Borders are 1 px, `border` by default (set globally on every element), `border-strong` for emphasis.
- Elevation: `shadow-card` (a 3 % white inset highlight plus a soft dark drop) on cards; `shadow-pop` (a large dark drop plus a 4 % white ring) on dialogs and toasts. The primary button adds a 1 px lime glow.
- Dialog backdrop: `rgb(3 4 5 / 0.72)` with a 4 px blur.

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
