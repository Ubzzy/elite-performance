# UX and UI audit, 2026-12-27

An audit of the rendered app (demo mode, phone, tablet and desktop screenshots from CI) taken before the redesign, from four points of view: product designer, UX researcher, fitness product specialist and an everyday gym-goer. Nobody outside this project took part and there was no user testing; findings are judgement against the sources in [UX_RESEARCH.md](UX_RESEARCH.md).

Priority: **P1** hurts use or first impressions on the main path, **P2** visible quality problem, **P3** polish. Status is after the redesign on branch `redesign`.

## Across the app

| # | Finding | View | P | Status |
|---|---|---|---|---|
| 1 | The look was the generic dark dashboard: near-black, lime accent, every module the same outlined rounded card with an icon chip. Nothing said "this app". | Designer | P1 | Fixed: Ember brand (warm coal, one ember accent), condensed display type, tonal surfaces with no outlines, new mark. |
| 2 | Accent used for everything (buttons, eyebrows, links, active tabs, charts), so nothing stood out. | Designer | P2 | Fixed: ember kept for the main action, the current item and progress; labels went neutral. |
| 3 | Two stacked bars on phones (logo bar plus a tall demo banner) took about 90 px before content. | Researcher | P2 | Fixed: demo notice is a slim 40 px strip; hidden during a workout. |
| 4 | Every heading the same weight; big numbers in the body face. Hierarchy came only from size. | Designer | P2 | Fixed: condensed display face for headings and numbers, uppercase only for page titles, the hero and the exercise name. |
| 5 | Only a dark theme. | Researcher | P2 | Fixed: light theme following the device, with System, Light and Dark in Settings. |
| 6 | No pictures that carry information; text cards on the landing page. | Researcher | P2 | Fixed in part: real product screens on the landing page. No stock photography (NN/g: people ignore filler photos). Exercise figures are being redrawn on a separate branch. |

## Dashboard

| # | Finding | View | P | Status |
|---|---|---|---|---|
| 7 | Read as greeting, card, two cards, card: no single idea at the top. | Designer | P1 | Fixed: today's session drawn on the body figure with time, exercises, sets and Start. |
| 8 | Rest day showed a big heading about nothing. | Fitness | P2 | Fixed: "Rest day" leads, then the next session and a mobility suggestion. |
| 9 | Readiness and food took two cards for three numbers on phones. | Researcher | P2 | Fixed: one slim row in the hero on phones. |
| 10 | "Here's what matters today" filler line. | Designer | P3 | Removed. |

## Active workout

| # | Finding | View | P | Status |
|---|---|---|---|---|
| 11 | First set started below the fold; navigation, tabs and banner around it. | Gym-goer | P1 | Fixed: focus mode with no tab bar, tabs or banner, and a back arrow. |
| 12 | Every set and every exercise fully expanded: long scrolling between sets. | Gym-goer | P1 | Fixed: only the current exercise and set are open; logged sets fold to slim rows; other exercises fold to one line. |
| 13 | Coaching tip, best, note and cues all visible at once. | Researcher | P2 | Fixed: behind one line named for what it holds. |
| 14 | Session title as large as the exercise name. | Designer | P2 | Fixed: one small line. |
| 15 | Discard icon where a thumb rests. | Gym-goer | P2 | Fixed: moved to the bottom as a text button. |
| 16 | No way to see how a movement is done mid-workout without leaving. | Fitness | P2 | Open: a first set of drawn figures fell short of the body diagram's quality and is being redrawn. |
| 17 | Swapping after the first set is still blocked. | Fitness | P2 | Open. |
| 18 | Starting a workout needs a connection. | Gym-goer | P2 | Open. |

## Landing and sign-in

| # | Finding | View | P | Status |
|---|---|---|---|---|
| 19 | All text before any product; long paragraph; Sign in twice. | Designer | P1 | Fixed: one-line intro, one main button, the workout screen in the first view. |
| 20 | Feature section was icon cards. | Designer | P2 | Fixed: real product screens. |
| 21 | Grid background and glow: decoration. | Designer | P3 | Removed. |

## Other screens

| # | Finding | View | P | Status |
|---|---|---|---|---|
| 22 | Training, progress, nutrition, recovery, coach, library, review, history and settings used the old outlined cards. | Designer | P2 | Fixed through shared tokens and components. |
| 23 | Library tiles were all body diagrams, hard to tell apart; filters filled the first phone screen. | Gym-goer | P2 | Filters fold behind one button, closed by default on every screen. Thumbnails wait for the redrawn figures. |
| 24 | Charts have no table view for screen readers. | Researcher | P2 | Open. |
| 25 | Logging food from a toast can't change the meal slot. | Gym-goer | P3 | Open. |
| 26 | No check at 320 to 360 px wide. | Researcher | P2 | Fixed at 360 px: the screenshot run now includes a 360 px phone, and the rest-day cards that ran off the edge were fixed. 320 px still unchecked. |

## Kept as they were

The plan logic, progression suggestions, autosave and offline queue, rule-based weekly review, provenance labels on food data, and every accessibility fix from the last pass worked well and were not changed.
