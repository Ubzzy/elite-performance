# UX research notes

A short design-research note behind the app's interface decisions. Everything here is a
summary in our own words of published guidance. It is not a user study.

## 1. Purpose and method

- **Purpose:** collect the established guidance that should shape a mobile-first web app
  that people use on a phone, mid-workout, in a gym. Then turn it into checks the build
  can be held to.
- **What was read (2026-12-27):** Apple Human Interface Guidelines (accessibility, buttons,
  typography, feedback, motion, layout), Nielsen Norman Group articles (heuristics,
  usability basics, recognition vs recall, cognitive load in forms, progressive disclosure,
  visual design principles, bottom sheets), Google's Material / Android accessibility and
  window-size-class documentation, W3C WCAG 2.2 and "What's new in WCAG 2.2", the W3C WAI
  complex-images tutorial, and public web pages or store listings for Strong, Hevy, Fitbod
  and Apple Fitness.
- **How:** each page was opened with an automated fetch tool and read as text. Some answers
  came from the tool's cached copy of the page from earlier in December 2026. Section 6
  lists each source and whether it opened.
- **Limits:**
  - No user testing, interviews or analytics. These principles are starting points, not
    findings about our users. NN/g's Usability 101 suggests small rounds of qualitative
    testing (about 5 users) to find the main problems. That is still to do.
  - The material.io (Material Design 3) site needs JavaScript and did not render for the
    fetch tool. Material figures below come from Google's Android Developers and Android
    Accessibility Help pages, which apply the same guidance.
  - The commercial apps were **not used**. Section 4 is based only on their marketing pages,
    help pages and store listings.

## 2. Principles distilled

### 2.1 Hierarchy and clarity
- **Source:** Apple HIG Layout (order content by importance, top and leading side first;
  group related items; use alignment and indentation). NN/g "5 Principles of Visual
  Design" (hierarchy comes from size, colour intensity, spacing and placement; if people
  can't tell where to look first, there is no hierarchy). NN/g heuristic 8, aesthetic and
  minimalist design.
- **For ELITE PERFORMANCE:** every screen has one obvious primary element. On the
  workout screen that is the current set. Secondary data is smaller and lower on the screen.
  Apple's Buttons page also says to keep prominent buttons to one or two per view.

### 2.2 Recognition over recall
- **Source:** NN/g heuristic 6 and "Memory Recognition and Recall" (picking from what is
  shown is easier than remembering it; show recent items, history and suggestions).
- **For ELITE PERFORMANCE:** never make the user remember last session's numbers. Show the
  previous weight × reps next to each set, offer recent exercises first in search, and
  label icons with text.

### 2.3 Cognitive load and progressive disclosure
- **Source:** NN/g "Progressive Disclosure" (show the few things most people need and move
  advanced options to a secondary layer; more than two levels tends to lose people).
  NN/g "4 Principles to Reduce Cognitive Load in Forms" (structure, transparency,
  clarity, support). Apple HIG Layout (progressive disclosure keeps layouts clean).
- **For ELITE PERFORMANCE:** logging a set needs only weight, reps and "done". RPE, set
  type, notes and tempo sit behind one clearly labelled "More" control, never deeper than
  one level. Onboarding says up front how many steps it has.

### 2.4 Consistency and standards
- **Source:** NN/g heuristic 4 (be consistent inside the product and follow platform
  conventions). Apple HIG Accessibility (prefer familiar system gestures and behaviours).
- **For ELITE PERFORMANCE:** use one button style per role (primary, secondary,
  destructive), one unit format everywhere, and the same position for "Finish" and "Back"
  on every flow. Use standard web controls (native inputs, links that behave like links).

### 2.5 Visibility of system status and feedback
- **Source:** NN/g heuristic 1. Apple HIG Feedback (match the kind of feedback to how much
  it matters; put status near the thing it describes; confirm only significant actions;
  explain why something couldn't be done; don't rely on one channel such as colour or
  sound alone). Apple HIG Buttons (custom buttons need a press state; show progress inside
  the button when an action isn't instant).
- **For ELITE PERFORMANCE:** a completed set changes state visibly, not by colour alone
  (add a tick). Saving shows "Saving…" then "Saved" or a clear offline state. Errors say
  what happened and what to do next.

### 2.6 Error prevention, undo and user control
- **Source:** NN/g heuristics 3, 5 and 9 (easy exits and undo; prevent slips; plain-language
  error recovery). Apple HIG Feedback (warn only before unexpected, irreversible loss).
  Apple HIG Buttons (never give a destructive action the primary style). Apple HIG
  Accessibility (avoid controls that auto-dismiss on a timer; offer a button alternative
  to any gesture).
- **For ELITE PERFORMANCE:** deleting a set or exercise offers Undo instead of a
  confirmation dialog. Discarding a whole workout or deleting the account asks first and
  uses destructive styling. Swipe-to-delete always has a visible button too. Inputs reject
  impossible values (negative reps, a 5,000 kg squat) with a clear message.

### 2.7 Touch targets (concrete numbers)
| Source | Guidance |
|---|---|
| Apple HIG Buttons / Accessibility | hit region of at least **44×44 pt** on iOS (28×28 pt is the stated minimum control size); about 12 pt padding around bezelled controls, about 24 pt around borderless ones |
| Material (via Android Accessibility Help and Compose docs) | at least **48×48 dp**, with **8 dp** or more between targets |
| WCAG 2.2 SC 2.5.8 Target Size (Minimum), AA | at least **24×24 CSS px**, unless spaced so a 24 px circle centred on each target doesn't overlap another target or circle (other exceptions: inline text links, an equivalent larger control on the page, browser-controlled, essential) |
| WCAG 2.2 SC 2.5.5 Target Size (Enhanced), AAA | at least **44×44 CSS px**, with similar exceptions |

- **For ELITE PERFORMANCE:** WCAG's 24 px is the legal floor, not the goal. Our target is
  44 CSS px minimum on phones, and 48 px for the controls used mid-set (complete set,
  weight and rep steppers, start/skip rest).

### 2.8 Contrast
- **Source:** WCAG 2.2 SC 1.4.3 (AA): text at least **4.5:1**. Large text (18 pt, or 14 pt
  bold) at least **3:1**. SC 1.4.11 (AA): UI component boundaries, states and meaningful
  parts of graphics at least **3:1** against adjacent colours. SC 1.4.1 (A): colour must
  not be the only way information is shown. Apple HIG Accessibility gives the same AA
  values and says to check both light and dark appearances.
- **For ELITE PERFORMANCE:** check every text/background token pair in both themes. Input
  borders, chart lines and the focus ring meet 3:1. PRs, warnings and completed states
  carry an icon or word as well as colour.

### 2.9 Focus appearance
- **Source:** WCAG 2.2 SC 2.4.7 Focus Visible (AA). SC 2.4.11 Focus Not Obscured
  (Minimum) (AA, new in 2.2): a focused control must not be fully hidden by author
  content such as sticky bars. SC 2.4.13 Focus Appearance (AAA, new): an indicator at
  least as large as a 2 px outline around the control, with 3:1 change between focused
  and unfocused states.
- **For ELITE PERFORMANCE:** use a visible `:focus-visible` ring (2 px or more, 3:1 or
  more), never `outline: none` without a replacement. Sticky headers and the bottom nav
  must not cover the focused field. Use `scroll-padding` for that.

### 2.10 Motion and reduced motion
- **Source:** Apple HIG Motion (add motion only with purpose; keep feedback animations
  brief and precise; avoid animating frequent interactions; let people cancel or skip
  motion; never make motion the only carrier of information). Apple HIG Accessibility
  (with Reduce Motion on, cut automatic and repeating animation such as zoom, scale and
  peripheral motion; prefer fades). WCAG 2.2 SC 2.3.3 Animation from Interactions (AAA):
  motion triggered by interaction can be turned off unless essential.
- **For ELITE PERFORMANCE:** honour `prefers-reduced-motion`. Under it, transitions become
  fades or instant changes, and PR celebrations become a static badge. Nothing blocks input
  while an animation plays.

### 2.11 Responsive layout
- **Source:** Android Developers "Use window size classes" (Material's breakpoints): width
  **compact < 600 dp**, **medium 600–839 dp**, **expanded ≥ 840 dp** (larger classes above
  1200 dp). Apple HIG Layout (decide layout from available space, not device type; keep
  functionality the same across sizes and change only how much is visible; respect safe
  areas; survive larger text). WCAG 2.2 SC 1.4.10 Reflow (AA): usable at 320 CSS px wide
  without two-way scrolling. SC 1.4.4 (AA): text resizable to 200%.
- **For ELITE PERFORMANCE:** design compact first (one column, bottom navigation). At
  medium, use two columns where useful. At expanded, use a side navigation and
  dashboard grid. Test at 320 px and at 200% text. Use `env(safe-area-inset-*)` for
  notches and home indicators.

### 2.12 Typography
- **Source:** Apple HIG Typography and Accessibility: iOS default text size **17 pt**,
  minimum **11 pt**. Thin weights need larger sizes. Support enlarging text, ideally to 200%.
  WCAG 2.2 SC 1.4.8 Visual Presentation (AAA) caps blocks of text at **80 characters**
  per line.
- **For ELITE PERFORMANCE:** body text 16–17 CSS px (rem-based so browser zoom and text
  settings work). Nothing below about 12 px except non-essential captions. Long text
  (exercise instructions, notes) is capped near 70–80 characters. Use tabular numerals for
  weights, reps and times so columns don't jitter.

### 2.13 Data visualization
- **Source:** W3C WAI Images tutorial, "Complex images": a chart needs a short text
  alternative plus a long description that gives the values, scales and trends, ideally
  with a data table near the chart. WCAG 1.4.1 and 1.4.11 apply to chart lines and
  markers.
- **For ELITE PERFORMANCE:** every chart has a title with units (kg or lb, reps, kcal), a
  one-sentence text summary of the trend ("Bench e1RM up 5 kg over 6 weeks"), and a
  "Show as table" option. Lines differ by marker or dash as well as colour. **Estimates are
  labelled as estimates:** estimated 1RM, calorie targets and anything model-derived are
  marked "est." and styled differently from logged measurements. (That last rule is our
  own decision, not a quote from a source. See the Fitbod note in section 4.)

## 3. Gym-context implications

These are our own inferences from the principles above applied to a gym floor. They have
not been tested with users.

- **One-handed use:** the phone is often held in one hand, sometimes with a bar or
  dumbbell nearby. Mid-workout actions go in the lower-middle of the screen. NN/g's bottom
  sheet article warns that the middle of the screen, not the very bottom, is usually the
  easiest to reach. Corners are for rare actions.
- **Glanceability between sets:** someone checking the screen for a second or two needs the
  current exercise, set number, target and rest time remaining, in large type, with nothing
  else competing.
- **Sweaty or chalky hands, gloves:** use larger targets than the minimums (48 px for set
  controls), generous spacing, steppers instead of tiny text fields, and no precision
  gestures (long-press, small drag handles) as the only way to do something.
- **Poor signal (basements, steel buildings):** logging must work offline. Queue writes
  locally, show a clear "Saved on this phone, will sync" state, and never lose a set
  because a request failed.
- **Interruption and resume:** calls, chats with a spotter and screen locks are normal.
  The in-progress workout survives reloads and app switches. Reopening goes straight back
  to the current set, and the rest timer is computed from timestamps so it stays correct
  after the phone sleeps.

## 4. Patterns seen on public pages of commercial fitness apps

**Only public marketing pages, help pages and store listings were seen. None of these
apps was installed or used**, so nothing here describes how the features actually behave.

| App (page read) | Patterns described |
|---|---|
| Hevy (hevyapp.com "track workouts" page) | previous values shown in a "Previous" column during a workout (last time overall, or last time in this routine); per-exercise rest timer that starts when a set is marked complete; set types (warm-up, drop set, failure) set by tapping the set number; plate calculator; warm-up set calculator; live PR alerts; optional RPE per set |
| Strong (Google Play listing; UK App Store listing) | review of previous performance; built-in rest countdown timer; plate calculator; warm-up calculator; charts of volume and 1RM progression; Apple Watch logging; Play listing says core tracking is meant to work offline |
| Fitbod (fitbod.me; "Muscle Recovery" blog post) | recommended weights, reps and sets that update from logged data; a recovery "heat map" with a 0–100% fatigue figure per muscle group, which the user can override. The page tells readers not to fixate on exact percentages but does not explicitly label them as estimates |
| Apple Fitness (US App Store listing; Apple Support page, which gave little detail) | customisable Summary of activity, trends, awards; ring goals with progress; per-workout data |

- **Repeat-last-set and weight/rep steppers** were not described on any page we read.
  If we build them, it is our own choice, not a pattern copied from these products.

## 5. Decisions this informs, and where the app stands (2026-12-27)

"Met" means checked in code or by an automated test. "Seen" means inspected in a screenshot only. Nothing here has been checked with users.

| Check | Status |
|---|---|
| Tappable controls at least 44×44 CSS px on phones; set-logging controls 48 px or more | **Partly.** Steppers 44 px, complete-set button 56–64 px, RIR buttons raised to 44 px, toast Undo and close raised to 44 px, switches 44 px through an invisible hit area. Some secondary links and chips are 36 px (above WCAG's 24 px). |
| Text contrast 4.5:1, UI boundaries and focus 3:1 | **Met for text and focus** (measured in docs/DESIGN_SYSTEM.md). **Text-field outlines fixed:** they were 1.31:1 and now use a 3.5:1 token. The app has one (dark) theme. |
| Colour never the only signal | **Met** on the changed screens: the week strip uses shapes and icons per state, coverage rows say "Below range" in words, records and warnings have icons. |
| Visible focus, not hidden by sticky bars | **Met** for the focus ring (2 px lime). Focus under the rest bar and tab bar is handled by scroll offsets but not tested at 360 × 640. |
| `prefers-reduced-motion` respected | **Met** (animations are `motion-safe` only). |
| Works at 320 px and at 200% text | **Not verified.** Phone screenshots are at 412 px. A 360 px browser pass is still to do. |
| Body text 16 px, rem-based; 12 px minimum for labels; tabular numbers | **Met** after raising the last 10–11 px labels (tab bar, RIR, "Now", "New best") to 12 px. |
| Logging a set: previous performance inline, one tap to complete, rest timer starts by itself, extras one level down | **Met.** Since this pass the next set also repeats the reps just done, and an empty weight starts at the bar. |
| Destructive actions: Undo for small ones, confirmation for large ones | **Met.** Undo toasts now last at least 10 s and pause on hover, focus or touch. |
| Offline-safe logging with visible sync state; resume where you left off | **Met for sets** (local queue with per-set status). **Not met for starting a workout or logging food** with no signal (audit W5, N4). |
| Dashboard answers: what today, how am I progressing, anything to watch | **Met** by the redesigned dashboard and the weekly review. |
| Charts: units, a text summary, a table view, estimates marked | **Partly.** Units and text summaries exist, and estimates are labelled. There is no table view for the overview and nutrition charts. |
| Small usability test (about 5 people, in a gym) | **Not done.** |

## 5a. Redesign research, 2026-12-27

The first pass fixed layout and behaviour but kept the look, and the change wasn't noticeable. For the redesign I opened the sources again and looked at the rendered screens afresh ([UX_AUDIT.md](UX_AUDIT.md)). Findings first, then what I did with them; "(my call)" marks a design decision rather than a research finding.

| Source (opened) | Finding | How it applies here |
| --- | --- | --- |
| Apple HIG, Design principles | Simplicity is "include just what's necessary", not minimalism; establish hierarchy; keep controls in consistent, predictable places; don't mistake delight for decoration; a fitness app might energise. | The workout screen shows only the current exercise and set; extra information sits behind one line. Ember and the condensed face give energy without decoration (my call). |
| Apple HIG, Typography | Use few typefaces; avoid light weights; adjust weight and size to show hierarchy; keep hierarchy when text grows. | Two faces only: a condensed display face for headings and numbers, Inter for text. No light weights. |
| NN/g, 10 usability heuristics | Aesthetic and minimalist design: remove what isn't needed so the essentials stand out; recognition over recall; user control and undo. | Last time's numbers beside the current set; logged sets fold but stay one tap away; discard moved out of the thumb zone. |
| NN/g, Photos as web content | People study photos that carry information and ignore generic stock and filler images. | Pictures only where they inform: the body diagram, exercise figures and real product screens. No stock photography on the landing page, no food photos. |
| WCAG 2.2 (W3C TR) | 4.5:1 text, 3:1 large text and UI boundaries (1.4.3, 1.4.11); targets at least 24 × 24 px (2.5.8); auto-starting motion over 5 s needs pause (2.2.2). | Both themes measured (DESIGN_SYSTEM.md); orange text on paper uses a deeper shade; controls are 44 px or more; exercise figures play only on tap and have stills for reduced motion. |
| Linear, "How we redesigned the Linear UI" | Cut colourful chrome for a calmer, neutral base; generate themes from a few inputs; tighten alignment and reduce visual noise in headers and panels. | One accent instead of accent-everywhere; neutral labels and navigation; themes built from one token set with two values each. |
| Hevy (product page) | Previous weights and reps beside every set; quick marking of warm-up and failure sets. | Confirms showing last time beside the current set as the core of fast logging. |
| Strong (product page) | Positions logging as "simpler than a notebook"; charts, 1RM and a muscle heat map behind it. | Logging first; analysis one level down. |
| Exercise demonstrations | See [EXERCISE_DEMOS.md](EXERCISE_DEMOS.md). | Original figures drawn in code, tap to play. |

Not opened: Material Design 3 pages (m3.material.io needs JavaScript and returned no content), Apple Fitness, Fitbod, MyFitnessPal, Stripe and Notion product pages (not tried, to keep usage low). Their influence here comes only from general knowledge and is not cited.

No real user testing took place. Everything above is checked by automated tests, axe scans in both themes and my own look at rendered screenshots.

## 6. Sources

Redesign sources (2026-12-27): <https://developer.apple.com/design/human-interface-guidelines/design-principles>, <https://developer.apple.com/design/human-interface-guidelines/typography>, <https://www.nngroup.com/articles/ten-usability-heuristics/>, <https://www.nngroup.com/articles/photos-as-web-content/>, <https://www.w3.org/TR/WCAG22/>, <https://linear.app/now/how-we-redesigned-the-linear-ui>, <https://www.hevyapp.com/>, <https://www.strong.app/>.


All read on 2026-12-27 via an automated fetch tool. "Opened" means readable text came back.
Some responses were the tool's cached copy from earlier in December 2026.

| Source | URL | Opened? |
|---|---|---|
| Apple HIG (index) | https://developer.apple.com/design/human-interface-guidelines/ | HTML needs JavaScript; no content. Used the Markdown versions below |
| Apple HIG Accessibility | https://developer.apple.com/design/human-interface-guidelines/accessibility.md | Yes |
| Apple HIG Buttons | https://developer.apple.com/design/human-interface-guidelines/buttons.md | Yes |
| Apple HIG Typography | https://developer.apple.com/design/human-interface-guidelines/typography.md | Yes (first part read) |
| Apple HIG Feedback | https://developer.apple.com/design/human-interface-guidelines/feedback.md | Yes |
| Apple HIG Motion | https://developer.apple.com/design/human-interface-guidelines/motion.md | Yes |
| Apple HIG Layout | https://developer.apple.com/design/human-interface-guidelines/layout.md | Yes |
| NN/g 10 Usability Heuristics | https://www.nngroup.com/articles/ten-usability-heuristics/ | Yes |
| NN/g Usability 101 | https://www.nngroup.com/articles/usability-101-introduction-to-usability/ | Yes |
| NN/g Recognition and Recall | https://www.nngroup.com/articles/recognition-and-recall/ | Yes |
| NN/g 4 Principles to Reduce Cognitive Load in Forms | https://www.nngroup.com/articles/4-principles-reduce-cognitive-load/ | Yes (a dedicated "minimize cognitive load" article was not located; this one was used instead) |
| NN/g Progressive Disclosure | https://www.nngroup.com/articles/progressive-disclosure/ | Yes |
| NN/g 5 Principles of Visual Design | https://www.nngroup.com/articles/principles-visual-design/ | Yes |
| NN/g Bottom Sheets | https://www.nngroup.com/articles/bottom-sheet/ | Yes (stands in for a general mobile-UX article, which was not read) |
| Material Design 3: home, layout, accessibility structure | https://m3.material.io/ , https://m3.material.io/foundations/layout/applying-layout , https://m3.material.io/foundations/designing/structure | **No:** all need JavaScript, no content. M3 typography and motion pages were not located or read |
| Android Developers: window size classes | https://developer.android.com/develop/ui/views/layout/use-window-size-classes | Yes |
| Android Developers: Compose accessibility API defaults (48 dp) | https://developer.android.com/develop/ui/compose/accessibility/api-defaults | Yes |
| Android Accessibility Help: touch target size | https://support.google.com/accessibility/android/answer/7101858?hl=en | Yes |
| W3C WCAG 2.2 (Recommendation, 12 Dec 2024) | https://www.w3.org/TR/WCAG22/ | Yes (read in two parts) |
| W3C What's new in WCAG 2.2 | https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/ | Yes |
| W3C WAI Images tutorial | https://www.w3.org/WAI/tutorials/images/ | Yes |
| W3C WAI Complex images | https://www.w3.org/WAI/tutorials/images/complex/ | Yes |
| Hevy: track workouts | https://www.hevyapp.com/features/track-workouts/ | Yes |
| Strong: Google Play listing | https://play.google.com/store/apps/details?id=com.strongapp | Yes |
| Strong: App Store (UK) listing | https://apps.apple.com/gb/app/id464254577 | Yes |
| Fitbod: home page | https://fitbod.me/ | Yes |
| Fitbod: Muscle Recovery post | https://fitbod.me/blog/muscle-recovery/ | Yes |
| Apple Fitness: App Store (US) listing | https://apps.apple.com/us/app/apple-fitness/id1208224953 | Yes |
| Apple Support: Fitness activity summary | https://support.apple.com/guide/iphone/see-your-activity-summary-iph4c34a8a95/ios | Partly: only the page summary was usable |
