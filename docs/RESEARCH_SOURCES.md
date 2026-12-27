# Research sources

<!-- Generated from src/lib/research/sources.ts and src/lib/research/evidence.ts by scripts/build-research-doc.mjs. Do not edit by hand. -->

38 verified sources across 16 topics.

## How sources are used

The app shows five kinds of information. They are kept apart on purpose:

- **Verified external information.** Statements backed by a source in this registry. Each source was opened and checked by hand (title, authors or organisation, year, venue and the claim it supports) on the access date shown. The AI coach may cite only these sources, using the ids below.
- **Values calculated by the app.** Numbers the app computes with fixed, documented formulas, such as weekly sets per muscle, estimated one-rep max or the Mifflin–St Jeor resting energy estimate. The formula may come from a source here; the result is a calculation, not a research finding.
- **User-entered information.** Workouts, food, bodyweight, check-ins and settings that the user logs. The app treats these as the user's own data and never invents them.
- **Estimates.** Calorie and macro targets, readiness scores, rest times, volume ranges and deload triggers. These are starting points or rules of thumb informed by the sources, and are labelled as estimates in the app.
- **AI-generated suggestions.** Coach answers written by a language model from the user's data summary and the evidence notes below. They can be wrong. Citation markers in an AI answer are checked against this registry and against the notes supplied for that question; anything else is removed before the answer is shown, and raw web links written by the model are stripped.

This is a curated registry assembled by the author's review of the literature, not a formal systematic review. Sources were chosen to back the specific recommendations the app makes; they are not an exhaustive summary of each topic, and newer evidence may change the picture.

## Evidence grades

Evidence grades are this project's own judgement of the sources it cites. They are not a formally validated grading system. Each topic below states the graded claim, who the evidence comes from, whether the sources agree, and the main limitations.

- **Strong:** Several good-quality studies or reviews agree, in people similar to most users.
- **Moderate:** Reviews point the same way, but with gaps in who was studied, study length or exact amounts.
- **Limited:** Few or small studies, or mostly expert guidance, pointing one way.
- **Conflicting:** Studies disagree, so the effect is uncertain.
- **Insufficient:** Too little direct evidence to judge; any advice is a rule of thumb.

| Topic | Claim | Grade |
| --- | --- | --- |
| Weekly training volume | More weekly hard sets per muscle lead to more muscle growth, with diminishing returns. | Moderate |
| Training frequency | With weekly sets equal, splitting them over more sessions makes little difference to muscle growth. | Moderate |
| Proximity to failure (reps in reserve) | Sets need to be reasonably hard, but training to failure is not clearly better than stopping a few reps short. | Moderate |
| Rest between sets | Muscle growth happens across a wide range of rest periods, with a possible small benefit from resting more than 60 seconds. | Limited |
| Progressive overload and resistance-training guidelines | Gradually adding load or reps over time (progressive overload) supports continued gains in strength and muscle. | Moderate |
| Protein intake | With resistance training, extra protein stops adding measurable muscle gain at about 1.6 g per kg of body weight a day on average. | Strong |
| Calorie deficits and rate of weight loss | Slower weight loss, roughly 0.5–1% of body weight a week, helps lean, trained people keep more muscle. | Limited |
| Resting energy (BMR) estimate | The Mifflin–St Jeor equation is more likely than other common equations to estimate resting energy within 10%. | Moderate |
| Creatine | Creatine monohydrate modestly supports strength and high-intensity training and is safe in healthy people at studied doses. | Strong |
| Caffeine | Caffeine at about 3–6 mg per kg of body weight can modestly improve exercise performance, most consistently for endurance. | Moderate |
| Fluids and electrolytes | Drinks with electrolytes and carbohydrate can help more than water in long or hot sessions. | Limited |
| Vitamin D and vitamin/mineral supplements | Vitamin D supplements improve muscle strength. | Conflicting |
| Supplement regulation in Canada | Licensed natural health products in Canada carry an eight-digit NPN. | Not graded (not a research claim) |
| Sleep and recovery | Getting more sleep, or napping after a short night, improves athletic performance measures. | Limited |
| Deloads | Planned lighter weeks, about every 4–8 weeks, improve training results. | Insufficient |
| Exercise library licensing | The exercise library is original to this project and not copied from wger. | Not graded (not a research claim) |

## Topics

### Weekly training volume

**Evidence note** (`weekly_volume`): More weekly hard sets per muscle are associated with more muscle growth, with diminishing returns as volume rises (more so for strength). The app's weekly ranges (about 6–12 sets for beginners up to 12–20 for advanced lifters) are practical starting points informed by this research, not limits the studies established. Counting a secondary muscle's sets as half a set matches the best-supported counting method in a recent meta-regression.

- **Claim:** More weekly hard sets per muscle lead to more muscle growth, with diminishing returns.
- **Evidence grade:** Moderate
- **Population:** Healthy adults in resistance-training studies; the single trial cited was in 34 resistance-trained men.
- **Agreement between sources:** All three sources agree on the direction. None sets an upper limit.
- **Limitations:** The meta-regressions are exploratory and counting sets involves judgement. The app's weekly ranges are practical starting points, not study findings.

<a id="src-schoenfeld-2017-volume"></a>
#### Dose-response relationship between weekly resistance training volume and increases in muscle mass: A systematic review and meta-analysis

- **Id:** `schoenfeld-2017-volume`
- **Citation:** Schoenfeld BJ, Ogborn D, Krieger JW (2016). Dose-response relationship between weekly resistance training volume and increases in muscle mass: A systematic review and meta-analysis. *Journal of Sports Sciences (published online July 2016; print issue 2017)*.
- **Link:** <https://doi.org/10.1080/02640414.2016.1210197>
- **Evidence type:** Meta-analysis
- **Supports in the app:**
  - Higher weekly set volume is associated with greater muscle growth (graded dose-response; each extra weekly set was associated with about 0.37% more growth).
  - Weekly hard sets per muscle is a reasonable unit for tracking hypertrophy volume.
- **Limitations:** 15 studies; the three-category comparison (<5, 5–9, 10+ sets) only showed a trend (P = 0.074). Does not define an upper limit. Often cited as 2017 (print issue); the print volume and pages were not re-verified.
- **Accessed:** 2026-12-26

<a id="src-schoenfeld-2019-volume-rct"></a>
#### Resistance Training Volume Enhances Muscle Hypertrophy but Not Strength in Trained Men

- **Id:** `schoenfeld-2019-volume-rct`
- **Citation:** Schoenfeld BJ, Contreras B, Krieger J, Grgic J, Delcastillo K, Belliard R, Alto A (2019). Resistance Training Volume Enhances Muscle Hypertrophy but Not Strength in Trained Men. *Medicine & Science in Sports & Exercise 51(1):94–103*.
- **Link:** <https://doi.org/10.1249/MSS.0000000000001764>
- **Evidence type:** Randomised controlled trial
- **Supports in the app:**
  - In trained men, more weekly sets produced more muscle growth, while strength improved similarly across volumes.
- **Limitations:** A single 8-week study in 34 resistance-trained men. The high-volume condition (5 sets per exercise, three sessions a week) is well above the app's ranges, so it does not show that such volumes are needed or advisable.
- **Accessed:** 2026-12-26

<a id="src-pelland-2026-volume-frequency"></a>
#### The Resistance Training Dose-Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gain

- **Id:** `pelland-2026-volume-frequency`
- **Citation:** Pelland J, Remmert J, Robinson Z, Hinson S, Zourdos M (2026). The Resistance Training Dose-Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gain. *Sports Medicine 56(2):481–505 (open preprint on SportRxiv, linked)*.
- **Link:** <https://sportrxiv.org/index.php/server/preprint/view/460>
- **Evidence type:** Meta-analysis
- **Supports in the app:**
  - Muscle growth and strength both increase with weekly volume, with diminishing returns (more pronounced for strength).
  - Counting indirect (secondary-muscle) sets as half a set had the strongest support, which is how the app counts volume.
  - Training frequency had a weak, possibly negligible relationship with hypertrophy, and a positive but diminishing relationship with strength.
- **Limitations:** Exploratory meta-regressions across 67 studies; set classification involves judgement. Authors and findings were checked on the preprint page and the journal citation on the SPONET record; the journal DOI was not verified, so the open preprint is linked.
- **Accessed:** 2026-12-26

### Training frequency

**Evidence note** (`frequency`): When weekly sets are equal, how many sessions they are split into seems to matter little for muscle growth, although an earlier meta-analysis favoured training each muscle at least twice a week over once. Higher frequency was linked to better strength gains, with diminishing returns. Spreading a muscle's sets over two or more sessions is mainly a practical way to fit the volume in.

- **Claim:** With weekly sets equal, splitting them over more sessions makes little difference to muscle growth.
- **Evidence grade:** Moderate
- **Population:** Healthy adults in mostly short training studies.
- **Agreement between sources:** Partly. A 2016 meta-analysis favoured twice a week over once; later analyses (2019, 2026) found little difference once volume is equal. Higher frequency was linked to better strength gains.
- **Limitations:** Most studies are short, and the newest analysis is exploratory.

<a id="src-schoenfeld-2016-frequency"></a>
#### Effects of Resistance Training Frequency on Measures of Muscle Hypertrophy: A Systematic Review and Meta-Analysis

- **Id:** `schoenfeld-2016-frequency`
- **Citation:** Schoenfeld BJ, Ogborn D, Krieger JW (2016). Effects of Resistance Training Frequency on Measures of Muscle Hypertrophy: A Systematic Review and Meta-Analysis. *Sports Medicine 46:1689–1697*.
- **Link:** <https://doi.org/10.1007/s40279-016-0543-8>
- **Evidence type:** Meta-analysis
- **Supports in the app:**
  - On a volume-equated basis, training each muscle twice a week produced better hypertrophy than once a week.
- **Limitations:** Whether three sessions per muscle beat two was unresolved. Later analyses (Grgic 2019, Pelland 2026) suggest frequency matters little once weekly volume is equal.
- **Accessed:** 2026-12-26

<a id="src-grgic-2019-frequency"></a>
#### Resistance training frequency and skeletal muscle hypertrophy: A review of available evidence

- **Id:** `grgic-2019-frequency`
- **Citation:** Grgic J, Schoenfeld BJ, Latella C (2019). Resistance training frequency and skeletal muscle hypertrophy: A review of available evidence. *Journal of Science and Medicine in Sport 22(3):361–370*.
- **Link:** <https://doi.org/10.1016/j.jsams.2018.09.223>
- **Evidence type:** Systematic review
- **Supports in the app:**
  - When weekly volume is equal, training frequency does not seem to have a pronounced effect on muscle growth; frequency is mainly a way to distribute volume.
- **Limitations:** Narrative review of available studies, not a new meta-analysis; most studies are short.
- **Accessed:** 2026-12-26

Also relevant:

- [The Resistance Training Dose-Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gain](#src-pelland-2026-volume-frequency) (`pelland-2026-volume-frequency`)
- [American College of Sports Medicine position stand. Progression models in resistance training for healthy adults](#src-acsm-2009-progression) (`acsm-2009-progression`)

### Proximity to failure (reps in reserve)

**Evidence note** (`rir`): Sets need to be reasonably hard to drive muscle growth, and growth tended to increase as sets ended closer to failure, but training to complete failure has not been shown to be clearly better than stopping a little short. Strength gains looked similar across a wide range of reps in reserve. The app's targets of about 1–3 reps in reserve are a conservative middle ground; the best exact value is uncertain.

- **Claim:** Sets need to be reasonably hard, but training to failure is not clearly better than stopping a few reps short.
- **Evidence grade:** Moderate
- **Population:** Healthy adults in resistance-training studies.
- **Agreement between sources:** Both meta-analyses agree that failure is not clearly better. Neither pins down the best number of reps in reserve.
- **Limitations:** How close to failure sets ended was often estimated from study descriptions, so the app's 1–3 RIR targets are a middle ground, not a tested value.

<a id="src-refalo-2023-failure"></a>
#### Influence of Resistance Training Proximity-to-Failure on Skeletal Muscle Hypertrophy: A Systematic Review with Meta-analysis

- **Id:** `refalo-2023-failure`
- **Citation:** Refalo MC, Helms ER, Trexler ET, Hamilton DL, Fyfe JJ (2023). Influence of Resistance Training Proximity-to-Failure on Skeletal Muscle Hypertrophy: A Systematic Review with Meta-analysis. *Sports Medicine 53(3):649–665 (online 2022)*.
- **Link:** <https://doi.org/10.1007/s40279-022-01784-y>
- **Evidence type:** Meta-analysis
- **Supports in the app:**
  - Training to momentary failure has not been shown to be clearly superior to stopping short of failure for hypertrophy (trivial advantage, interpret with caution).
  - Sets should generally end reasonably close to failure; going all the way to failure can be used selectively.
- **Limitations:** Non-failure conditions rarely reported how close to failure sets actually were; the relationship may be non-linear and is uncertain.
- **Accessed:** 2026-12-26

<a id="src-robinson-2024-rir"></a>
#### Exploring the dose-response relationship between estimated resistance training proximity to failure, strength gain, and muscle hypertrophy: a series of meta-regressions

- **Id:** `robinson-2024-rir`
- **Citation:** Robinson ZP, Pelland JC, Remmert JF, Refalo MC, Jukic I, Steele J, Zourdos MC (2024). Exploring the dose-response relationship between estimated resistance training proximity to failure, strength gain, and muscle hypertrophy: a series of meta-regressions. *Sports Medicine 54(9):2209–2231*.
- **Link:** <https://doi.org/10.1007/s40279-024-02069-2>
- **Evidence type:** Meta-analysis
- **Supports in the app:**
  - Muscle growth tended to increase as sets ended closer to failure (fewer reps in reserve).
  - Strength gains were similar across a wide range of reps in reserve.
- **Limitations:** Reps in reserve were estimated from study descriptions; model fit was modest and the analysis exploratory, so exact RIR targets cannot be derived from it.
- **Accessed:** 2026-12-26

### Rest between sets

**Evidence note** (`rest`): Muscle growth happens across a wide range of rest periods; a Bayesian meta-analysis found a possible small benefit from resting more than 60 seconds and no clear differences beyond about 90 seconds. ACSM suggests at least 2–3 minutes between sets of heavy compound lifts and 1–2 minutes for assistance work. The evidence is limited, so the app's rest times (1–3.5 minutes) are guides, not rules.

- **Claim:** Muscle growth happens across a wide range of rest periods, with a possible small benefit from resting more than 60 seconds.
- **Evidence grade:** Limited
- **Population:** 9 short studies, mostly in untrained participants.
- **Agreement between sources:** The meta-analysis and ACSM's advice point the same way, but ACSM's longer rests for heavy lifts rest on lower evidence grades.
- **Limitations:** Wide uncertainty, and strength outcomes were not analysed.

<a id="src-singer-2024-rest"></a>
#### Give it a rest: a systematic review with Bayesian meta-analysis on the effect of inter-set rest interval duration on muscle hypertrophy

- **Id:** `singer-2024-rest`
- **Citation:** Singer A, Wolf M, Generoso L, Arias E, Delcastillo K, Echevarria E, Martinez A, Androulakis Korakakis P, Refalo MC, Swinton PA, Schoenfeld BJ, et al. (2024). Give it a rest: a systematic review with Bayesian meta-analysis on the effect of inter-set rest interval duration on muscle hypertrophy. *Frontiers in Sports and Active Living 6:1429789*.
- **Link:** <https://doi.org/10.3389/fspor.2024.1429789>
- **Evidence type:** Meta-analysis
- **Supports in the app:**
  - Muscle growth occurs across a wide range of rest intervals; resting more than 60 seconds may give a small benefit.
  - No appreciable hypertrophy differences were detected when resting more than about 90 seconds.
- **Limitations:** Only 9 studies, mostly short and in untrained participants, with wide uncertainty; does not address strength outcomes.
- **Accessed:** 2026-12-26

Also relevant:

- [American College of Sports Medicine position stand. Progression models in resistance training for healthy adults](#src-acsm-2009-progression) (`acsm-2009-progression`)

### Progressive overload and resistance-training guidelines

**Evidence note** (`progression`): Gradually adding load or reps as you get stronger (progressive overload) is a core principle of ACSM's resistance-training position stand, which suggests adding about 2–10% load once you can do one or two reps more than the target on two consecutive sessions. WHO recommends muscle-strengthening work for all major muscle groups on two or more days a week. The app's double-progression rules apply these principles; they are not a separately tested protocol.

- **Claim:** Gradually adding load or reps over time (progressive overload) supports continued gains in strength and muscle.
- **Evidence grade:** Moderate
- **Population:** ACSM summarises studies of healthy adults; WHO's guidance is for general health.
- **Agreement between sources:** Both endorse regular, progressive strength training.
- **Limitations:** ACSM's position stand is from 2009 and some of its advice rests on lower evidence grades. The app's double-progression rules apply the principle; they are not a separately tested protocol.

<a id="src-acsm-2009-progression"></a>
#### American College of Sports Medicine position stand. Progression models in resistance training for healthy adults

- **Id:** `acsm-2009-progression`
- **Citation:** American College of Sports Medicine (Ratamess NA, Alvar BA, Evetoch TK, Housh TJ, Kibler WB, Kraemer WJ, Triplett NT) (2009). American College of Sports Medicine position stand. Progression models in resistance training for healthy adults. *Medicine & Science in Sports & Exercise 41(3):687*.
- **Link:** <https://doi.org/10.1249/MSS.0b013e3181915670>
- **Evidence type:** Position stand
- **Supports in the app:**
  - Progressive overload: increase load by about 2–10% once one or two reps beyond the target can be done on two consecutive sessions.
  - Rest at least 2–3 minutes between sets of heavy core lifts; 1–2 minutes is suitable for assistance exercises and much hypertrophy work.
  - Novices train 2–3 days a week (full body) and intermediates 3–4 days a week.
- **Limitations:** Published in 2009; several recommendations rest on lower evidence grades (B/C), and newer meta-analyses refine volume, frequency and rest advice.
- **Accessed:** 2026-12-26

<a id="src-who-2020-physical-activity"></a>
#### WHO Guidelines on Physical Activity and Sedentary Behaviour

- **Id:** `who-2020-physical-activity`
- **Citation:** World Health Organization (2020). WHO Guidelines on Physical Activity and Sedentary Behaviour. *World Health Organization, Geneva (NCBI Bookshelf NBK566048)*.
- **Link:** <https://www.ncbi.nlm.nih.gov/books/NBK566048/>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adults should do muscle-strengthening activities at moderate or greater intensity, involving all major muscle groups, on 2 or more days a week.
  - Adults should also do 150–300 minutes of moderate (or 75–150 minutes of vigorous) aerobic activity a week.
- **Limitations:** Public-health guidance for general health, not a programme for maximising strength or muscle.
- **Accessed:** 2026-12-26

### Protein intake

**Evidence note** (`protein`): With resistance training, a meta-analysis found extra protein stopped adding measurable muscle gains at about 1.6 g per kg of body weight per day on average, with an upper confidence limit near 2.2 g/kg. The ISSN considers 1.4–2.0 g/kg a day sufficient for most exercising people, in meals of roughly 20–40 g, and notes higher intakes may help lean, trained people keep muscle during a calorie deficit. Individual needs vary, so targets are estimates.

- **Claim:** With resistance training, extra protein stops adding measurable muscle gain at about 1.6 g per kg of body weight a day on average.
- **Evidence grade:** Strong
- **Population:** Healthy adults doing resistance training.
- **Agreement between sources:** The meta-analysis and the ISSN position stands agree (ISSN: 1.4–2.0 g/kg a day for most exercising people).
- **Limitations:** The breakpoint has a wide confidence interval (upper limit near 2.2 g/kg), and needs may be higher in a calorie deficit.

<a id="src-morton-2018-protein"></a>
#### A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults

- **Id:** `morton-2018-protein`
- **Citation:** Morton RW, Murphy KT, McKellar SR, Schoenfeld BJ, Henselmans M, Helms E, Aragon AA, Devries MC, Banfield L, Krieger JW, Phillips SM (2018). A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults. *British Journal of Sports Medicine 52:376–384*.
- **Link:** <https://doi.org/10.1136/bjsports-2017-097608>
- **Evidence type:** Meta-analysis
- **Supports in the app:**
  - With resistance training, protein intakes above about 1.6 g/kg/day (breakpoint 1.62; 95% CI 1.03–2.20) gave no further gains in fat-free mass on average.
  - The app's 1.6–2.2 g/kg/day rule of thumb spans the breakpoint estimate and its upper confidence limit.
- **Limitations:** Average effects in healthy adults; the breakpoint has a wide confidence interval, and needs during an energy deficit may be higher.
- **Accessed:** 2026-12-26

<a id="src-jager-2017-issn-protein"></a>
#### International Society of Sports Nutrition Position Stand: protein and exercise

- **Id:** `jager-2017-issn-protein`
- **Citation:** Jäger R, Kerksick CM, Campbell BI, Cribb PJ, Wells SD, Skwiat TM, et al. (2017). International Society of Sports Nutrition Position Stand: protein and exercise. *Journal of the International Society of Sports Nutrition 14:20*.
- **Link:** <https://doi.org/10.1186/s12970-017-0177-8>
- **Evidence type:** Position stand
- **Supports in the app:**
  - About 1.4–2.0 g/kg/day of protein is sufficient for most exercising people.
  - Higher intakes (about 2.3–3.1 g/kg/day of fat-free mass) may help resistance-trained people keep lean mass in a calorie deficit.
  - Per-meal doses of about 0.25 g/kg or 20–40 g, spread every 3–4 hours.
- **Limitations:** Position stand from a sports-nutrition society with industry-adjacent authors; recommendations are expert syntheses.
- **Accessed:** 2026-12-26

Also relevant:

- [International society of sports nutrition position stand: diets and body composition](#src-aragon-2017-issn-diets) (`aragon-2017-issn-diets`)

### Calorie deficits and rate of weight loss

**Evidence note** (`energy_deficit`): Slower weight loss helps leaner, trained people keep more muscle; contest-preparation guidance suggests losing roughly 0.5–1% of body weight per week, and leaner people should use smaller deficits. The app's default 20% deficit with a calorie floor is a moderate starting point, and the bodyweight trend over a few weeks is the better guide for adjusting it. These sources are mostly about athletes, so they are a cautious guide for everyone else.

- **Claim:** Slower weight loss, roughly 0.5–1% of body weight a week, helps lean, trained people keep more muscle.
- **Evidence grade:** Limited
- **Population:** Mostly athletes, lean natural bodybuilders and people with obesity.
- **Agreement between sources:** Both sources point the same way. Neither tested the app's default 20% deficit.
- **Limitations:** Expert reviews of studies of varied quality; other people may lose weight faster or slower safely.

<a id="src-aragon-2017-issn-diets"></a>
#### International society of sports nutrition position stand: diets and body composition

- **Id:** `aragon-2017-issn-diets`
- **Citation:** Aragon AA, Schoenfeld BJ, Wildman R, Kleiner S, VanDusseldorp T, Taylor L, et al. (2017). International society of sports nutrition position stand: diets and body composition. *Journal of the International Society of Sports Nutrition 14:16*.
- **Link:** <https://doi.org/10.1186/s12970-017-0174-y>
- **Evidence type:** Position stand
- **Supports in the app:**
  - Slower rates of weight loss can better preserve lean mass in leaner people.
  - The leaner the person, the smaller the calorie deficit should be; higher body fat allows a more aggressive deficit.
- **Limitations:** Expert position stand drawing on studies of varied quality, many in athletes or people with obesity.
- **Accessed:** 2026-12-26

<a id="src-helms-2014-contest-prep"></a>
#### Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation

- **Id:** `helms-2014-contest-prep`
- **Citation:** Helms ER, Aragon AA, Fitschen PJ (2014). Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation. *Journal of the International Society of Sports Nutrition 11:20*.
- **Link:** <https://doi.org/10.1186/1550-2783-11-20>
- **Evidence type:** Systematic review
- **Supports in the app:**
  - Set calories so that bodyweight falls by roughly 0.5–1% per week during a fat-loss phase.
- **Limitations:** Written for lean natural bodybuilders preparing for competition; general users may lose weight faster or slower safely, and individual guidance from a professional is better.
- **Accessed:** 2026-12-26

### Resting energy (BMR) estimate

**Evidence note** (`bmr`): The app estimates resting energy with the Mifflin–St Jeor equation, developed in 498 healthy adults. A systematic review found it more likely than other common equations to land within 10% of measured resting metabolic rate, but individual errors can still be large. Calorie targets built on it, and the activity multipliers added on top, are estimates to adjust against real weight change.

- **Claim:** The Mifflin–St Jeor equation is more likely than other common equations to estimate resting energy within 10%.
- **Evidence grade:** Moderate
- **Population:** Developed in 498 healthy US adults aged 19–78.
- **Agreement between sources:** The systematic review supports it over the other equations it compared.
- **Limitations:** Individual errors can be large, and may be larger in some age and ethnic groups. The activity multipliers added on top are not validated by these sources.

<a id="src-mifflin-1990-ree"></a>
#### A new predictive equation for resting energy expenditure in healthy individuals

- **Id:** `mifflin-1990-ree`
- **Citation:** Mifflin MD, St Jeor ST, Hill LA, Scott BJ, Daugherty SA, Koh YO (1990). A new predictive equation for resting energy expenditure in healthy individuals. *American Journal of Clinical Nutrition 51(2):241–247*.
- **Link:** <https://doi.org/10.1093/ajcn/51.2.241>
- **Evidence type:** Other (primary study or consensus)
- **Supports in the app:**
  - The app's BMR formula: 10 × weight (kg) + 6.25 × height (cm) − 5 × age + 5 (men) or − 161 (women), derived from 498 healthy adults.
- **Limitations:** Developed in healthy US adults aged 19–78; the 'unspecified sex' constant (−78) is the app's own average of the two published constants, not part of the paper.
- **Accessed:** 2026-12-26

<a id="src-frankenfield-2005-rmr"></a>
#### Comparison of predictive equations for resting metabolic rate in healthy nonobese and obese adults: a systematic review

- **Id:** `frankenfield-2005-rmr`
- **Citation:** Frankenfield D, Roth-Yousey L, Compher C (2005). Comparison of predictive equations for resting metabolic rate in healthy nonobese and obese adults: a systematic review. *Journal of the American Dietetic Association 105(5):775–789*.
- **Link:** <https://doi.org/10.1016/j.jada.2005.02.005>
- **Evidence type:** Systematic review
- **Supports in the app:**
  - Mifflin–St Jeor was more likely than the other equations tested to estimate resting metabolic rate within 10% of measured values.
  - Individual errors can still be large, so calorie targets are labelled as estimates.
- **Limitations:** Compared four equations; errors may be larger in some age and ethnic groups. Activity multipliers used for TDEE are not validated by this review.
- **Accessed:** 2026-12-26

### Creatine

**Evidence note** (`creatine`): Creatine monohydrate is the most studied form and is considered safe and well tolerated in healthy people at studied doses. A common approach is 3–5 g a day, which saturates muscle in about 3–4 weeks; an optional loading phase (about 0.3 g/kg a day for 5–7 days) gets there faster. A small early weight gain, mostly water, is the most consistently reported side effect, and people with kidney disease are advised to check with a doctor first.

- **Claim:** Creatine monohydrate modestly supports strength and high-intensity training and is safe in healthy people at studied doses.
- **Evidence grade:** Strong
- **Population:** Healthy adults; safety evidence is strongest at studied doses.
- **Agreement between sources:** Graded from one position stand that summarises a large body of trials.
- **Limitations:** Some authors are industry consultants. People with kidney disease are advised to check with a doctor first.

<a id="src-kreider-2017-issn-creatine"></a>
#### International Society of Sports Nutrition position stand: safety and efficacy of creatine supplementation in exercise, sport, and medicine

- **Id:** `kreider-2017-issn-creatine`
- **Citation:** Kreider RB, Kalman DS, Antonio J, Ziegenfuss TN, Wildman R, Collins R, Candow DG, Kleiner SM, Almada AL, Lopez HL (2017). International Society of Sports Nutrition position stand: safety and efficacy of creatine supplementation in exercise, sport, and medicine. *Journal of the International Society of Sports Nutrition 14*.
- **Link:** <https://doi.org/10.1186/s12970-017-0173-z>
- **Evidence type:** Position stand
- **Supports in the app:**
  - Creatine monohydrate is the most extensively studied and clinically effective form; other forms have not been shown to work better.
  - Loading (about 0.3 g/kg/day for 5–7 days) is optional; 3–5 g/day raises muscle stores over about 3–4 weeks and maintains them.
  - Short- and long-term use is considered safe and well tolerated in healthy people; a small early weight gain (water) is the most consistent side effect.
  - No compelling evidence of harm to kidney function in healthy people; people with kidney disease are advised to consult a physician.
- **Limitations:** Position stand whose authors include industry consultants; safety evidence is strongest for healthy adults at studied doses.
- **Accessed:** 2026-12-26

### Caffeine

**Evidence note** (`caffeine`): Health Canada advises healthy adults to stay within 400 mg of caffeine a day (300 mg when pregnant, planning pregnancy or breastfeeding; 2.5 mg per kg for children and teens). The ISSN reports small-to-moderate performance benefits at about 3–6 mg/kg, most consistently for endurance, with wide individual differences and possible effects on sleep and anxiety. The app always defers to Health Canada's daily limit, even where research doses are higher.

- **Claim:** Caffeine at about 3–6 mg per kg of body weight can modestly improve exercise performance, most consistently for endurance.
- **Evidence grade:** Moderate
- **Population:** Adults in exercise studies; responses vary widely between people.
- **Agreement between sources:** The ISSN reports benefits. Health Canada's 400 mg daily limit is a safety limit, not performance advice, and the app always keeps to it.
- **Limitations:** Research doses can exceed Health Canada's limit for heavier people, and caffeine can affect sleep and anxiety.

<a id="src-guest-2021-issn-caffeine"></a>
#### International society of sports nutrition position stand: caffeine and exercise performance

- **Id:** `guest-2021-issn-caffeine`
- **Citation:** Guest NS, VanDusseldorp TA, Nelson MT, Grgic J, Schoenfeld BJ, Jenkins NDM, et al. (2021). International society of sports nutrition position stand: caffeine and exercise performance. *Journal of the International Society of Sports Nutrition 18*.
- **Link:** <https://doi.org/10.1186/s12970-020-00383-4>
- **Evidence type:** Position stand
- **Supports in the app:**
  - Caffeine gives small-to-moderate performance benefits, most consistently for aerobic endurance; strength effects are generally small.
  - Effective doses are about 3–6 mg/kg; very high doses add side effects without clear extra benefit.
  - Responses vary between people, and caffeine can disturb sleep or increase anxiety.
- **Limitations:** Research doses can exceed Health Canada's 400 mg daily limit for heavier people; the app always defers to the Health Canada limit.
- **Accessed:** 2026-12-26

<a id="src-health-canada-caffeine"></a>
#### Caffeine in Foods

- **Id:** `health-canada-caffeine`
- **Citation:** Health Canada (2025). Caffeine in Foods. *Government of Canada (canada.ca), page modified 2025-04-02*.
- **Link:** <https://www.canada.ca/en/health-canada/services/food-nutrition/food-safety/food-additives/caffeine-foods.html>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Healthy adults: up to 400 mg of caffeine a day.
  - People who are pregnant, planning pregnancy or breastfeeding: up to 300 mg a day.
  - Children and adolescents: up to 2.5 mg per kg of body weight a day.
- **Limitations:** Population safety limits, not performance advice; individual tolerance varies.
- **Accessed:** 2026-12-26

### Fluids and electrolytes

**Evidence note** (`electrolytes`): Sweat rates and sweat sodium vary widely, so ACSM recommends individual fluid plans that aim to avoid losing more than about 2% of body weight from water during exercise. Drinks with electrolytes and carbohydrate can help more than water in some conditions, such as long or hot sessions. The app's suggestion that most shorter gym sessions need only water and normal meals is general guidance rather than a finding of this source.

- **Claim:** Drinks with electrolytes and carbohydrate can help more than water in long or hot sessions.
- **Evidence grade:** Limited
- **Population:** Mainly endurance and hot-weather exercise.
- **Agreement between sources:** One position stand. The app's advice that shorter gym sessions usually need only water and meals is general guidance, not a finding of this source.
- **Limitations:** Sweat rates and sweat sodium vary widely, so plans need to be individual.

<a id="src-acsm-2007-fluid"></a>
#### American College of Sports Medicine position stand. Exercise and fluid replacement

- **Id:** `acsm-2007-fluid`
- **Citation:** American College of Sports Medicine (2007). American College of Sports Medicine position stand. Exercise and fluid replacement. *Medicine & Science in Sports & Exercise 39(2):377–390*.
- **Link:** <https://pubmed.ncbi.nlm.nih.gov/17277604/>
- **Evidence type:** Position stand
- **Supports in the app:**
  - Sweat rates and sweat electrolyte content vary widely, so fluid plans should be individualised (for example by weighing before and after exercise).
  - During exercise, aim to prevent dehydration of more than about 2% of body weight.
  - Drinks with electrolytes and carbohydrate can help more than water alone in some conditions.
- **Limitations:** Aimed mainly at endurance and hot-weather exercise; details were checked on an indexing record (SPONET/LIDA) because the journal and PubMed pages could not be opened. The app's statement that most short gym sessions need only water and meals is general guidance, not a finding of this source.
- **Accessed:** 2026-12-26

### Vitamin D and vitamin/mineral supplements

**Evidence note** (`vitamin_d`): Because season, sunscreen, age and skin pigmentation limit how much vitamin D people in Canada make from sunlight, Health Canada recommends a daily source: vitamin D foods or a 400 IU (10 µg) supplement for ages 2–50, and a daily 400 IU supplement from age 51. The adult upper limit is 4,000 IU (100 µg) a day, and too much from supplements can be harmful. Evidence that vitamin D supplements improve muscle strength is inconsistent.

- **Claim:** Vitamin D supplements improve muscle strength.
- **Evidence grade:** Conflicting
- **Population:** General adult population; Health Canada's advice covers everyone in Canada by age group.
- **Agreement between sources:** Evidence on strength is inconsistent. Health Canada's daily intake advice (400 IU from a supplement or food) is a public-health guideline, not graded here.
- **Limitations:** The intake guidance does not address athletic performance. Too much vitamin D from supplements can be harmful (adult upper limit 4,000 IU a day).

<a id="src-health-canada-vitamin-d"></a>
#### Vitamin D

- **Id:** `health-canada-vitamin-d`
- **Citation:** Health Canada (2022). Vitamin D. *Government of Canada (canada.ca), page modified 2022-05-02*.
- **Link:** <https://www.canada.ca/en/health-canada/services/nutrients/vitamin-d.html>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Season, time of day, cloud, sunscreen, age and skin pigmentation limit how much vitamin D people in Canada make from sunlight, so a daily food or supplement source is recommended.
  - Ages 2–50: vitamin D foods daily or a 400 IU (10 µg) supplement; ages 51+: a daily 400 IU (10 µg) supplement.
- **Limitations:** Does not give an upper limit or discuss athletic performance.
- **Accessed:** 2026-12-26

<a id="src-health-canada-supplement-advice"></a>
#### Applying Canada's Dietary Guidelines: Advice on vitamin and mineral supplementation

- **Id:** `health-canada-supplement-advice`
- **Citation:** Health Canada (2026). Applying Canada's Dietary Guidelines: Advice on vitamin and mineral supplementation. *Government of Canada (canada.ca), page modified 2026-03-23*.
- **Link:** <https://www.canada.ca/en/health-canada/services/food-guide/explore/dietary-guidelines/applying/advice-vitamin-mineral-supplementation.html>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Vitamin and mineral supplements are usually not needed with a varied diet, but are recommended at certain life stages (food first).
  - Folic acid for anyone who could become pregnant, and vitamin D guidance by age.
- **Limitations:** Written for health professionals applying the food guide; general population advice, not individual.
- **Accessed:** 2026-12-26

<a id="src-nih-ods-vitamin-d"></a>
#### Vitamin D — Fact Sheet for Health Professionals

- **Id:** `nih-ods-vitamin-d`
- **Citation:** Office of Dietary Supplements, US National Institutes of Health (2026). Vitamin D — Fact Sheet for Health Professionals. *NIH Office of Dietary Supplements (ods.od.nih.gov)*.
- **Link:** <https://ods.od.nih.gov/factsheets/vitaminD-healthprofessional/>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adult RDA 600 IU (15 µg) to age 70 and 800 IU (20 µg) over 70; tolerable upper intake level 4,000 IU (100 µg) for adults.
  - Vitamin D toxicity almost always comes from excessive supplement intake.
  - Trials of vitamin D supplements on muscle strength and function have had inconsistent results.
- **Limitations:** US reference values; Canada uses the same values (see Health Canada's dietary reference intake tables).
- **Accessed:** 2026-12-26

<a id="src-nih-ods-vitamin-b12"></a>
#### Vitamin B12 — Fact Sheet for Health Professionals

- **Id:** `nih-ods-vitamin-b12`
- **Citation:** Office of Dietary Supplements, US National Institutes of Health (2025). Vitamin B12 — Fact Sheet for Health Professionals. *NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2025-07-02*.
- **Link:** <https://ods.od.nih.gov/factsheets/VitaminB12-HealthProfessional>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adult RDA 2.4 µg (2.6 µg in pregnancy, 2.8 µg when breastfeeding); no upper limit was set because B12 has low potential for toxicity.
  - Older adults, vegetarians and vegans, and people with pernicious anaemia, gut conditions or gut surgery are at risk of low B12; fortified foods or supplements lower the risk for vegans.
  - B12 supplements do not appear to improve athletic performance or energy in people without a deficiency.
  - Acid-reducing medicines (such as omeprazole) and metformin can lower B12.
- **Limitations:** US fact sheet written for health professionals; it summarises evidence rather than grading it.
- **Accessed:** 2026-12-27

<a id="src-nih-ods-iron"></a>
#### Iron — Fact Sheet for Health Professionals

- **Id:** `nih-ods-iron`
- **Citation:** Office of Dietary Supplements, US National Institutes of Health (2014). Iron — Fact Sheet for Health Professionals. *NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2014-04-08 per the copy read*.
- **Link:** <https://ods.od.nih.gov/factsheets/Iron-HealthProfessional>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adult RDA 8 mg for men and 18 mg for women aged 19–50, 27 mg in pregnancy; vegetarians need about 1.8 times as much. Adult upper limit 45 mg a day.
  - Impaired exercise or work performance is one effect of iron-deficiency anaemia; serum ferritin finds low iron stores earlier than haemoglobin.
  - Accidental iron overdose is a leading cause of fatal poisoning in children under 6; people with haemochromatosis should avoid iron supplements.
  - Iron can reduce the effect of levodopa and levothyroxine; acid-reducing medicines can reduce iron absorption.
- **Limitations:** The copy read showed an older update date; it does not discuss iron supplements for performance in people who are not iron deficient.
- **Accessed:** 2026-12-27

<a id="src-nih-ods-magnesium"></a>
#### Magnesium — Fact Sheet for Health Professionals

- **Id:** `nih-ods-magnesium`
- **Citation:** Office of Dietary Supplements, US National Institutes of Health (2026). Magnesium — Fact Sheet for Health Professionals. *NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2026-01-06*.
- **Link:** <https://ods.od.nih.gov/factsheets/Magnesium-HealthProfessional>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adult RDA 400–420 mg for men and 310–320 mg for women; the 350 mg upper limit applies to supplements and medicines only, not food.
  - High supplement doses commonly cause diarrhoea, nausea and cramping; the risk of toxicity rises with poor kidney function.
  - Magnesium can interact with bisphosphonates, tetracycline and quinolone antibiotics and some diuretics; long-term acid-reducing medicines can lower magnesium.
- **Limitations:** Does not address magnesium supplements for exercise performance, sleep or muscle cramps.
- **Accessed:** 2026-12-27

<a id="src-nih-ods-zinc"></a>
#### Zinc — Fact Sheet for Health Professionals

- **Id:** `nih-ods-zinc`
- **Citation:** Office of Dietary Supplements, US National Institutes of Health (2026). Zinc — Fact Sheet for Health Professionals. *NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2026-01-06*.
- **Link:** <https://ods.od.nih.gov/factsheets/Zinc-HealthProfessional>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adult RDA 11 mg for men and 8 mg for women (11 mg in pregnancy); adult upper limit 40 mg a day.
  - Zinc lozenges or syrup started early may shorten a cold by about 2 days but do not prevent colds; the evidence is of low to very low certainty (2024 Cochrane review).
  - 50 mg or more a day for weeks can lower copper absorption, immune function and HDL cholesterol.
  - Zinc interacts with quinolone and tetracycline antibiotics and penicillamine; thiazide diuretics lower zinc.
- **Limitations:** Does not discuss zinc and athletic performance.
- **Accessed:** 2026-12-27

<a id="src-nih-ods-calcium"></a>
#### Calcium — Fact Sheet for Health Professionals

- **Id:** `nih-ods-calcium`
- **Citation:** Office of Dietary Supplements, US National Institutes of Health (2021). Calcium — Fact Sheet for Health Professionals. *NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2021-08-17 per the copy read*.
- **Link:** <https://ods.od.nih.gov/factsheets/Calcium-HealthProfessional>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adult RDA 1,000 mg for ages 19–50, including pregnancy; upper limit 2,500 mg a day for ages 19–50.
  - People who avoid dairy (lactose intolerance, milk allergy, vegan diets) and postmenopausal women are at risk of low intake.
  - Supplements are absorbed best at 500 mg or less per dose; calcium carbonate is best taken with food.
  - Evidence that calcium (with vitamin D) prevents fractures is mixed; the USPSTF found low doses did not prevent fractures in postmenopausal women.
  - Calcium can interact with levothyroxine, quinolone antibiotics, lithium and dolutegravir.
- **Limitations:** The copy read may predate the latest revision; US reviews of mostly older and postmenopausal adults.
- **Accessed:** 2026-12-27

<a id="src-nih-ods-iodine"></a>
#### Iodine — Fact Sheet for Health Professionals

- **Id:** `nih-ods-iodine`
- **Citation:** Office of Dietary Supplements, US National Institutes of Health (2024). Iodine — Fact Sheet for Health Professionals. *NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2024-11-05*.
- **Link:** <https://ods.od.nih.gov/factsheets/Iodine-HealthProfessional>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adult RDA 150 µg (220 µg in pregnancy, 290 µg when breastfeeding); adult upper limit 1,100 µg a day.
  - People who don't use iodized salt, pregnant people, and vegans or people who eat little dairy, seafood or eggs are at risk of low intake.
  - Too much iodine can cause thyroid problems; people with autoimmune thyroid disease can react at intakes safe for others. Iodine in seaweed and kelp varies widely.
  - Iodine can interact with methimazole, ACE inhibitors and potassium-sparing diuretics.
- **Limitations:** US guidance; pregnancy supplement advice there comes from US professional bodies.
- **Accessed:** 2026-12-27

<a id="src-nih-ods-multivitamin"></a>
#### Multivitamin/mineral Supplements — Fact Sheet for Health Professionals

- **Id:** `nih-ods-multivitamin`
- **Citation:** Office of Dietary Supplements, US National Institutes of Health (2021). Multivitamin/mineral Supplements — Fact Sheet for Health Professionals. *NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2021-03-26 per the copy read*.
- **Link:** <https://ods.od.nih.gov/factsheets/MVMS-HealthProfessional>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - An NIH panel found the evidence insufficient to recommend for or against multivitamins to prevent chronic disease.
  - Combining a multivitamin with other supplements or fortified foods can go over upper limits; men and postmenopausal women should avoid full-iron products unless a doctor finds a deficiency.
  - Smokers should avoid products high in beta-carotene or vitamin A; excess preformed vitamin A in pregnancy can harm the baby.
  - Vitamin K in multivitamins can reduce the effect of warfarin.
- **Limitations:** The copy read may predate the latest revision; does not discuss athletic performance.
- **Accessed:** 2026-12-27

<a id="src-health-canada-dri-vitamins"></a>
#### Dietary reference intakes tables: Reference values for vitamins

- **Id:** `health-canada-dri-vitamins`
- **Citation:** Health Canada (2025). Dietary reference intakes tables: Reference values for vitamins. *Government of Canada (canada.ca), page modified 2025-11-19*.
- **Link:** <https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-vitamins.html>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adults 19–50: vitamin D RDA 15 µg (600 IU) and upper limit 100 µg (4,000 IU), assuming minimal sun; vitamin B12 RDA 2.4 µg with no upper limit set.
  - Over 70: vitamin D RDA 20 µg (800 IU). Over 50: B12 is best met mainly from fortified foods or a supplement, since 10 to 30 percent of older people may malabsorb food-bound B12.
- **Limitations:** Reference values for healthy populations, not individual advice.
- **Accessed:** 2026-12-27

<a id="src-health-canada-dri-elements"></a>
#### Dietary reference intakes tables: Reference values for elements

- **Id:** `health-canada-dri-elements`
- **Citation:** Health Canada (2025). Dietary reference intakes tables: Reference values for elements. *Government of Canada (canada.ca), page modified 2025-11-19*.
- **Link:** <https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-elements.html>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adults 19–50: calcium RDA 1,000 mg (upper limit 2,500 mg); iodine 150 µg (upper limit 1,100 µg); iron 8 mg men, 18 mg women, 27 mg in pregnancy (upper limit 45 mg); zinc 11 mg men, 8 mg women (upper limit 40 mg); magnesium 400–420 mg men, 310–320 mg women.
  - The magnesium upper limit of 350 mg applies only to magnesium from supplements or medicines, not food and water.
  - From 51: calcium upper limit 2,000 mg and RDA 1,200 mg for women (men from 71); iron 8 mg for women (assumed post-menopausal); magnesium 420 mg men, 320 mg women; iodine and zinc unchanged.
- **Limitations:** Reference values for healthy populations, not individual advice.
- **Accessed:** 2026-12-27

<a id="src-health-canada-fortified-food"></a>
#### Fortified foods: About fortification

- **Id:** `health-canada-fortified-food`
- **Citation:** Health Canada (2025). Fortified foods: About fortification. *Government of Canada (canada.ca), page modified 2025-09-03*.
- **Link:** <https://www.canada.ca/en/health-canada/services/fortified-food.html>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Table salt sold in Canada must contain iodine.
- **Limitations:** An overview page; it does not list every fortified food or amount.
- **Accessed:** 2026-12-27

### Supplement regulation in Canada

**Evidence note** (`supplement_quality`): In Canada, licensed natural health products carry an eight-digit NPN on the label, which means Health Canada reviewed the product for safety and efficacy. Health Canada also notes that most people do not need vitamin or mineral supplements if they eat a varied diet, apart from specific life stages.

- **Claim:** Licensed natural health products in Canada carry an eight-digit NPN.
- **Evidence grade:** Not graded (not a research claim)
- **Population:** Not applicable: a regulatory fact.
- **Agreement between sources:** Health Canada pages.
- **Limitations:** An NPN does not mean a product suits a particular person.

<a id="src-health-canada-npn"></a>
#### Product Licensing (natural health products)

- **Id:** `health-canada-npn`
- **Citation:** Health Canada (2009). Product Licensing (natural health products). *Government of Canada (canada.ca), page modified 2009-08-11*.
- **Link:** <https://www.canada.ca/en/health-canada/services/drugs-health-products/natural-non-prescription/applications-submissions/product-licensing.html>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Licensed natural health products show an eight-digit product licence number preceded by 'NPN' on the label, after Health Canada review for safety and efficacy.
- **Limitations:** An older page (2009) that Health Canada notes is being updated; an NPN does not guarantee a product suits a particular person.
- **Accessed:** 2026-12-26

Also relevant:

- [Applying Canada's Dietary Guidelines: Advice on vitamin and mineral supplementation](#src-health-canada-supplement-advice) (`health-canada-supplement-advice`)
- [Fortified foods: About fortification](#src-health-canada-fortified-food) (`health-canada-fortified-food`)

### Sleep and recovery

**Evidence note** (`sleep`): Adults are advised to sleep 7 or more hours a night on a regular basis. In athletes, extending sleep generally improved performance measures such as reaction time and sport skills, and naps helped after short nights, but the studies are few, small and of low to moderate quality. The app's readiness score uses sleep as one self-reported input; it is an estimate, not a measure of recovery.

- **Claim:** Getting more sleep, or napping after a short night, improves athletic performance measures.
- **Evidence grade:** Limited
- **Population:** Studies of 9–31 athletes each; the general 7-hour advice is for adults aged 18–60.
- **Agreement between sources:** The athlete studies point the same way, but there are few of them.
- **Limitations:** Small studies of low to moderate quality, several at high risk of bias. The readiness score's use of sleep is the app's own estimate.

<a id="src-watson-2015-sleep"></a>
#### Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society

- **Id:** `watson-2015-sleep`
- **Citation:** Watson NF (moderator, Consensus Conference Panel), Badr MS, Belenky G, Bliwise DL, Buxton OM, Buysse D, et al. (2015). Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society. *Sleep 38(6):843–844*.
- **Link:** <https://doi.org/10.5665/sleep.4716>
- **Evidence type:** Official guideline or guidance page
- **Supports in the app:**
  - Adults should sleep 7 or more hours per night on a regular basis.
  - More than 9 hours may be appropriate for young adults and people recovering from sleep debt.
- **Limitations:** Consensus statement for adults aged 18–60 about general health; it does not address athletes specifically.
- **Accessed:** 2026-12-26

<a id="src-cunha-2023-sleep"></a>
#### The Impact of Sleep Interventions on Athletic Performance: A Systematic Review

- **Id:** `cunha-2023-sleep`
- **Citation:** Cunha LA, Costa JA, Marques EA, Brito J, Lastella M, Figueiredo P (2023). The Impact of Sleep Interventions on Athletic Performance: A Systematic Review. *Sports Medicine - Open 9:58*.
- **Link:** <https://doi.org/10.1186/s40798-023-00599-z>
- **Evidence type:** Systematic review
- **Supports in the app:**
  - Extending sleep improved performance measures such as reaction time and sport-specific skills in the studies reviewed.
  - Naps (about 20–90 minutes) generally helped cognitive performance and performance after short nights; effects of sleep hygiene education were unclear.
- **Limitations:** Few, small studies (9–31 athletes) of low to moderate quality, with several crossover studies at high risk of bias.
- **Accessed:** 2026-12-26

### Deloads

**Evidence note** (`deload`): A deload is a planned period of reduced training stress, usually fewer sets and sometimes lighter loads or stopping further from failure, meant to manage fatigue. Coaches commonly use about a week every 4–8 weeks, but this comes from an expert consensus (Delphi) study rather than controlled trials. The app's deload triggers (stalled lifts, low readiness, weeks since a lighter week) are its own rules of thumb.

- **Claim:** Planned lighter weeks, about every 4–8 weeks, improve training results.
- **Evidence grade:** Insufficient
- **Population:** Expert coaches in a Delphi panel, not trial participants.
- **Agreement between sources:** Expert consensus only; no controlled trials are in the registry.
- **Limitations:** The app's deload triggers are its own rules of thumb.

<a id="src-bell-2023-deload"></a>
#### Integrating Deloading into Strength and Physique Sports Training Programmes: An International Delphi Consensus Approach

- **Id:** `bell-2023-deload`
- **Citation:** Bell L, Strafford BW, Coleman M, Androulakis Korakakis P, Nolan D (2023). Integrating Deloading into Strength and Physique Sports Training Programmes: An International Delphi Consensus Approach. *Sports Medicine - Open 9:87*.
- **Link:** <https://doi.org/10.1186/s40798-023-00633-0>
- **Evidence type:** Other (primary study or consensus)
- **Supports in the app:**
  - A deload is a planned period of reduced training stress to manage fatigue and prepare for further training.
  - Deloads usually reduce volume (fewer sets, reps or exercises) and may lower intensity or keep sets further from failure; about a week is typical.
  - Coaches commonly place deloads every 4–8 weeks, without a firm consensus on a fixed schedule.
- **Limitations:** Expert opinion (Delphi panel of coaches), not experimental evidence; the app's deload triggers are its own heuristics.
- **Accessed:** 2026-12-26

### Exercise library licensing

**Evidence note** (`exercise_library`): The app's exercise library was written for this project rather than imported from wger, whose code is licensed AGPL-3.0-or-later and whose exercise data carries per-entry Creative Commons licences. Writing original entries avoids share-alike and attribution obligations.

- **Claim:** The exercise library is original to this project and not copied from wger.
- **Evidence grade:** Not graded (not a research claim)
- **Population:** Not applicable: a licensing fact.
- **Agreement between sources:** The wger repository's licence terms.
- **Limitations:** Licence terms are those stated on the access date.

<a id="src-wger-licence"></a>
#### wger: self-hosted fitness, nutrition and weight tracker (repository README, licence section)

- **Id:** `wger-licence`
- **Citation:** wger project (2026). wger: self-hosted fitness, nutrition and weight tracker (repository README, licence section). *GitHub (wger-project/wger)*.
- **Link:** <https://github.com/wger-project/wger>
- **Evidence type:** Dataset / software licence
- **Supports in the app:**
  - The app's exercise library was written for this project instead of importing wger data, because wger's code is AGPL-3.0-or-later and its exercise data carries per-entry Creative Commons licences.
- **Limitations:** Licence terms are those stated in the repository at the access date; individual entries must be checked before any reuse.
- **Licence:** Code: AGPL-3.0-or-later; exercise and ingredient data: Creative Commons (per entry); documentation: CC-BY-SA-4.0.
- **Accessed:** 2026-12-26
