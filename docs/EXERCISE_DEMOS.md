# Exercise demonstrations

How the exercise figures were chosen, how they are checked, and which exercises have one.

## What the research says

- **Motion helps when it carries the content.** Across meta-analyses, animations that show the change beat still pictures by a small to medium amount (Höffler & Leutner 2007, d = 0.37; a later update by Berney & Bétrancourt, g ≈ 0.23). Decorative motion helps about zero. The effect looks larger for procedural-motor skills, but that rests on few studies, so I treat it as promising, not settled.
- **Running animations cost working memory.** Learners have to hold earlier frames while new ones arrive (de Koning & Tabbers 2011). Splitting the movement into phases (Rey et al. 2019) and highlighting what to watch (signalling meta-analyses) both help.
- **Viewpoint, speed and looping** have weak evidence. A side view is used because sagittal-plane lifts are judged from the side in movement assessment, not because of a learning study.
- **Accessibility:** under WCAG 2.2.2, motion that starts by itself and runs longer than five seconds needs a pause control; motion started by a tap does not start by itself. Nothing may flash more than three times a second (2.3.1). Non-text content needs a text alternative (1.1.1). People who set "reduce motion" on their device get still images.
- **Performance:** an animated GIF is several times larger than the same clip as MP4 or WebM (web.dev's example: 3.7 MB vs 551 KB vs 341 KB). Inline SVG needs no download at all.

## Route chosen: original figures drawn in code

| Route | Correctness | Licence risk | Size | Effort |
|---|---|---|---|---|
| Drawn in code from joint angles (chosen) | Checked by tests against form rules | None, all original | A few KB, works offline | Medium |
| Openly licensed image sets | Varies; mixed styles | Licences are per image and some sets warn the images may not be what they say | Large | Low |
| Recorded video | Best realism | Needs filming; no stock footage may be copied | Hundreds of KB each | High |

Why: the figures are original, so the public repo carries no licence risk; one set of pose data gives the motion, the key stills, the phase labels, the reduced-motion version and the text alternative; and they share the body diagram's drawing style.

## How it works

- `src/lib/training/demos.ts` holds movement patterns. Each pattern has a start pose, an end pose, the phase names, the segments drawn in the accent colour (where the work is), and a plain description of both poses.
- Poses are segment angles plus a target for the hands; the arms reach the target with two-joint inverse kinematics, so the bar path is set directly. Curls pivot at the elbow instead.
- Several exercises share one pattern (for example both curls and the hammer curl).
- `src/components/exercise-demo/` draws the figure. The player never starts by itself: Play and Pause, Start and End stills, a phase label, and a numbered text description underneath. With reduced motion it shows the two key positions side by side.
- Where it shows: the exercise detail ("How it moves"), the workout's notes line (loaded only when opened, so the logger stays light), and as still thumbnails in the library and the swap list. Nothing animates in the set-logging area.

## Form checks (`demos.test.ts`)

- Every demo maps to a real exercise, the hands stay within reach, feet stay on the floor.
- Squat, goblet squat and Romanian deadlift: the bar stays over the middle of the foot in every frame.
- Squat reaches about parallel with the knees travelling forward over the foot.
- Romanian deadlift bends mostly at the hips with a small knee bend.
- Bench press: arms straight over the shoulders at the top, forearm near vertical at the bottom.
- Overhead press: the bar clears the face and locks out over the mid-foot.
- Curls keep the elbows at the sides; rows finish with the elbows behind the torso.

The figures were also looked at frame by frame at phone size. They are simplified stick-and-limb drawings: they show positions and the bar path, not grip width, foot width or breathing, and nobody outside this project has reviewed them.

## Coverage

With a demonstration (13): barbell back squat, goblet squat, Romanian deadlift, dumbbell Romanian deadlift, barbell bench press, dumbbell bench press, seated cable row, lat pulldown, barbell overhead press, barbell curl, dumbbell curl, hammer curl, barbell row.

Everything else keeps the muscle diagram. Left out on purpose for now because a side view can't show them correctly or they need a new rig: lateral raises and flyes (movement across the body), incline presses (needs an inclined bench), split squats and lunges (two-leg stance), machine and leg-press movements, carries, core and mobility drills.

## Sources

- Höffler & Leutner (2007), instructional animation vs static pictures, meta-analysis.
- Berney & Bétrancourt (2016), updated meta-analysis.
- Ploetzner, Berney & Bétrancourt (2021), when animation helps.
- de Koning & Tabbers (2011), transience and human movement.
- Rey et al. (2019), segmenting meta-analysis.
- WCAG 2.2: <https://www.w3.org/TR/WCAG22/>; Understanding 2.2.2 and 2.3.3 (w3.org/WAI).
- MDN `prefers-reduced-motion`; web.dev "Replace animated GIFs with video" and "Animations guide".
- Licences checked on the projects' own pages: wger (per-entry Creative Commons, maintainer says images need checking), free-exercise-db (data public domain, README says not to assume the images are), Everkinetic (data repo CC BY-SA 4.0; illustration licence not confirmed). None were used.
