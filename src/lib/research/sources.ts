/**
 * Research source registry: the only sources the app (and the AI coach) may
 * cite.
 *
 * Every entry was opened and checked by hand on the `accessed` date: title,
 * authors or organisation, year and venue were confirmed on the journal page,
 * a bibliographic record (PubMed Central, a university repository or an
 * indexing service) or the official guideline page, and the `supports` lines
 * were checked against the abstract or full text. Nothing here is generated.
 *
 * This is a curated list assembled from the author's review of the
 * literature, not a formal systematic review. `docs/RESEARCH_SOURCES.md` is
 * rendered from this file by `scripts/build-research-doc.mjs`; never edit the
 * Markdown by hand.
 *
 * This module has no imports so the doc script and the browser can load it.
 */

export type ResearchSourceType =
  "systematic_review" | "meta_analysis" | "position_stand" | "guideline" | "rct" | "dataset" | "other";

/** Topics the app makes evidence-based statements about. */
export type ResearchTopic =
  | "weekly_volume"
  | "frequency"
  | "rir"
  | "rest"
  | "progression"
  | "protein"
  | "energy_deficit"
  | "bmr"
  | "creatine"
  | "caffeine"
  | "electrolytes"
  | "vitamin_d"
  | "supplement_quality"
  | "sleep"
  | "deload"
  | "exercise_library";

/** Display order and labels for topics (docs and UI). */
export const RESEARCH_TOPICS: readonly { id: ResearchTopic; label: string }[] = [
  { id: "weekly_volume", label: "Weekly training volume" },
  { id: "frequency", label: "Training frequency" },
  { id: "rir", label: "Proximity to failure (reps in reserve)" },
  { id: "rest", label: "Rest between sets" },
  { id: "progression", label: "Progressive overload and resistance-training guidelines" },
  { id: "protein", label: "Protein intake" },
  { id: "energy_deficit", label: "Calorie deficits and rate of weight loss" },
  { id: "bmr", label: "Resting energy (BMR) estimate" },
  { id: "creatine", label: "Creatine" },
  { id: "caffeine", label: "Caffeine" },
  { id: "electrolytes", label: "Fluids and electrolytes" },
  { id: "vitamin_d", label: "Vitamin D and vitamin/mineral supplements" },
  { id: "supplement_quality", label: "Supplement regulation in Canada" },
  { id: "sleep", label: "Sleep and recovery" },
  { id: "deload", label: "Deloads" },
  { id: "exercise_library", label: "Exercise library licensing" },
];

export interface ResearchSource {
  /** Stable slug; used in citation markers as [src:<id>]. Never rename. */
  id: string;
  title: string;
  authorsOrOrg: string;
  year: number;
  /** Journal (with volume/pages where verified) or publisher. */
  venue: string;
  /** DOI URL or official page. Always https. */
  url: string;
  type: ResearchSourceType;
  /** ISO date the page was opened and checked. */
  accessed: string;
  topics: ResearchTopic[];
  /** The specific claims in the app this source supports. */
  supports: string[];
  limitations: string;
  /** For datasets and code: the licence terms. */
  licence?: string;
}

const ACCESSED = "2026-12-26";
/** Sources added for the separate vitamin and mineral cards. */
const ACCESSED_DEC27 = "2026-12-27";

export const RESEARCH_SOURCES: ResearchSource[] = [
  // -------------------------------------------------------------------------
  // Training volume, frequency, effort, rest, progression
  // -------------------------------------------------------------------------
  {
    id: "schoenfeld-2017-volume",
    title:
      "Dose-response relationship between weekly resistance training volume and increases in muscle mass: A systematic review and meta-analysis",
    authorsOrOrg: "Schoenfeld BJ, Ogborn D, Krieger JW",
    year: 2016,
    venue: "Journal of Sports Sciences (published online July 2016; print issue 2017)",
    url: "https://doi.org/10.1080/02640414.2016.1210197",
    type: "meta_analysis",
    accessed: ACCESSED,
    topics: ["weekly_volume"],
    supports: [
      "Higher weekly set volume is associated with greater muscle growth (graded dose-response; each extra weekly set was associated with about 0.37% more growth).",
      "Weekly hard sets per muscle is a reasonable unit for tracking hypertrophy volume.",
    ],
    limitations:
      "15 studies; the three-category comparison (<5, 5–9, 10+ sets) only showed a trend (P = 0.074). Does not define an upper limit. Often cited as 2017 (print issue); the print volume and pages were not re-verified.",
  },
  {
    id: "schoenfeld-2019-volume-rct",
    title: "Resistance Training Volume Enhances Muscle Hypertrophy but Not Strength in Trained Men",
    authorsOrOrg: "Schoenfeld BJ, Contreras B, Krieger J, Grgic J, Delcastillo K, Belliard R, Alto A",
    year: 2019,
    venue: "Medicine & Science in Sports & Exercise 51(1):94–103",
    url: "https://doi.org/10.1249/MSS.0000000000001764",
    type: "rct",
    accessed: ACCESSED,
    topics: ["weekly_volume"],
    supports: [
      "In trained men, more weekly sets produced more muscle growth, while strength improved similarly across volumes.",
    ],
    limitations:
      "A single 8-week study in 34 resistance-trained men. The high-volume condition (5 sets per exercise, three sessions a week) is well above the app's ranges, so it does not show that such volumes are needed or advisable.",
  },
  {
    id: "pelland-2026-volume-frequency",
    title:
      "The Resistance Training Dose-Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gain",
    authorsOrOrg: "Pelland J, Remmert J, Robinson Z, Hinson S, Zourdos M",
    year: 2026,
    venue: "Sports Medicine 56(2):481–505 (open preprint on SportRxiv, linked)",
    url: "https://sportrxiv.org/index.php/server/preprint/view/460",
    type: "meta_analysis",
    accessed: ACCESSED,
    topics: ["weekly_volume", "frequency"],
    supports: [
      "Muscle growth and strength both increase with weekly volume, with diminishing returns (more pronounced for strength).",
      "Counting indirect (secondary-muscle) sets as half a set had the strongest support, which is how the app counts volume.",
      "Training frequency had a weak, possibly negligible relationship with hypertrophy, and a positive but diminishing relationship with strength.",
    ],
    limitations:
      "Exploratory meta-regressions across 67 studies; set classification involves judgement. Authors and findings were checked on the preprint page and the journal citation on the SPONET record; the journal DOI was not verified, so the open preprint is linked.",
  },
  {
    id: "schoenfeld-2016-frequency",
    title:
      "Effects of Resistance Training Frequency on Measures of Muscle Hypertrophy: A Systematic Review and Meta-Analysis",
    authorsOrOrg: "Schoenfeld BJ, Ogborn D, Krieger JW",
    year: 2016,
    venue: "Sports Medicine 46:1689–1697",
    url: "https://doi.org/10.1007/s40279-016-0543-8",
    type: "meta_analysis",
    accessed: ACCESSED,
    topics: ["frequency"],
    supports: [
      "On a volume-equated basis, training each muscle twice a week produced better hypertrophy than once a week.",
    ],
    limitations:
      "Whether three sessions per muscle beat two was unresolved. Later analyses (Grgic 2019, Pelland 2026) suggest frequency matters little once weekly volume is equal.",
  },
  {
    id: "grgic-2019-frequency",
    title: "Resistance training frequency and skeletal muscle hypertrophy: A review of available evidence",
    authorsOrOrg: "Grgic J, Schoenfeld BJ, Latella C",
    year: 2019,
    venue: "Journal of Science and Medicine in Sport 22(3):361–370",
    url: "https://doi.org/10.1016/j.jsams.2018.09.223",
    type: "systematic_review",
    accessed: ACCESSED,
    topics: ["frequency"],
    supports: [
      "When weekly volume is equal, training frequency does not seem to have a pronounced effect on muscle growth; frequency is mainly a way to distribute volume.",
    ],
    limitations: "Narrative review of available studies, not a new meta-analysis; most studies are short.",
  },
  {
    id: "refalo-2023-failure",
    title:
      "Influence of Resistance Training Proximity-to-Failure on Skeletal Muscle Hypertrophy: A Systematic Review with Meta-analysis",
    authorsOrOrg: "Refalo MC, Helms ER, Trexler ET, Hamilton DL, Fyfe JJ",
    year: 2023,
    venue: "Sports Medicine 53(3):649–665 (online 2022)",
    url: "https://doi.org/10.1007/s40279-022-01784-y",
    type: "meta_analysis",
    accessed: ACCESSED,
    topics: ["rir"],
    supports: [
      "Training to momentary failure has not been shown to be clearly superior to stopping short of failure for hypertrophy (trivial advantage, interpret with caution).",
      "Sets should generally end reasonably close to failure; going all the way to failure can be used selectively.",
    ],
    limitations:
      "Non-failure conditions rarely reported how close to failure sets actually were; the relationship may be non-linear and is uncertain.",
  },
  {
    id: "robinson-2024-rir",
    title:
      "Exploring the dose-response relationship between estimated resistance training proximity to failure, strength gain, and muscle hypertrophy: a series of meta-regressions",
    authorsOrOrg: "Robinson ZP, Pelland JC, Remmert JF, Refalo MC, Jukic I, Steele J, Zourdos MC",
    year: 2024,
    venue: "Sports Medicine 54(9):2209–2231",
    url: "https://doi.org/10.1007/s40279-024-02069-2",
    type: "meta_analysis",
    accessed: ACCESSED,
    topics: ["rir"],
    supports: [
      "Muscle growth tended to increase as sets ended closer to failure (fewer reps in reserve).",
      "Strength gains were similar across a wide range of reps in reserve.",
    ],
    limitations:
      "Reps in reserve were estimated from study descriptions; model fit was modest and the analysis exploratory, so exact RIR targets cannot be derived from it.",
  },
  {
    id: "singer-2024-rest",
    title:
      "Give it a rest: a systematic review with Bayesian meta-analysis on the effect of inter-set rest interval duration on muscle hypertrophy",
    authorsOrOrg:
      "Singer A, Wolf M, Generoso L, Arias E, Delcastillo K, Echevarria E, Martinez A, Androulakis Korakakis P, Refalo MC, Swinton PA, Schoenfeld BJ, et al.",
    year: 2024,
    venue: "Frontiers in Sports and Active Living 6:1429789",
    url: "https://doi.org/10.3389/fspor.2024.1429789",
    type: "meta_analysis",
    accessed: ACCESSED,
    topics: ["rest"],
    supports: [
      "Muscle growth occurs across a wide range of rest intervals; resting more than 60 seconds may give a small benefit.",
      "No appreciable hypertrophy differences were detected when resting more than about 90 seconds.",
    ],
    limitations:
      "Only 9 studies, mostly short and in untrained participants, with wide uncertainty; does not address strength outcomes.",
  },
  {
    id: "acsm-2009-progression",
    title:
      "American College of Sports Medicine position stand. Progression models in resistance training for healthy adults",
    authorsOrOrg:
      "American College of Sports Medicine (Ratamess NA, Alvar BA, Evetoch TK, Housh TJ, Kibler WB, Kraemer WJ, Triplett NT)",
    year: 2009,
    venue: "Medicine & Science in Sports & Exercise 41(3):687",
    url: "https://doi.org/10.1249/MSS.0b013e3181915670",
    type: "position_stand",
    accessed: ACCESSED,
    topics: ["progression", "rest", "frequency"],
    supports: [
      "Progressive overload: increase load by about 2–10% once one or two reps beyond the target can be done on two consecutive sessions.",
      "Rest at least 2–3 minutes between sets of heavy core lifts; 1–2 minutes is suitable for assistance exercises and much hypertrophy work.",
      "Novices train 2–3 days a week (full body) and intermediates 3–4 days a week.",
    ],
    limitations:
      "Published in 2009; several recommendations rest on lower evidence grades (B/C), and newer meta-analyses refine volume, frequency and rest advice.",
  },
  {
    id: "who-2020-physical-activity",
    title: "WHO Guidelines on Physical Activity and Sedentary Behaviour",
    authorsOrOrg: "World Health Organization",
    year: 2020,
    venue: "World Health Organization, Geneva (NCBI Bookshelf NBK566048)",
    url: "https://www.ncbi.nlm.nih.gov/books/NBK566048/",
    type: "guideline",
    accessed: ACCESSED,
    topics: ["progression"],
    supports: [
      "Adults should do muscle-strengthening activities at moderate or greater intensity, involving all major muscle groups, on 2 or more days a week.",
      "Adults should also do 150–300 minutes of moderate (or 75–150 minutes of vigorous) aerobic activity a week.",
    ],
    limitations:
      "Public-health guidance for general health, not a programme for maximising strength or muscle.",
  },

  // -------------------------------------------------------------------------
  // Nutrition
  // -------------------------------------------------------------------------
  {
    id: "morton-2018-protein",
    title:
      "A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults",
    authorsOrOrg:
      "Morton RW, Murphy KT, McKellar SR, Schoenfeld BJ, Henselmans M, Helms E, Aragon AA, Devries MC, Banfield L, Krieger JW, Phillips SM",
    year: 2018,
    venue: "British Journal of Sports Medicine 52:376–384",
    url: "https://doi.org/10.1136/bjsports-2017-097608",
    type: "meta_analysis",
    accessed: ACCESSED,
    topics: ["protein"],
    supports: [
      "With resistance training, protein intakes above about 1.6 g/kg/day (breakpoint 1.62; 95% CI 1.03–2.20) gave no further gains in fat-free mass on average.",
      "The app's 1.6–2.2 g/kg/day rule of thumb spans the breakpoint estimate and its upper confidence limit.",
    ],
    limitations:
      "Average effects in healthy adults; the breakpoint has a wide confidence interval, and needs during an energy deficit may be higher.",
  },
  {
    id: "jager-2017-issn-protein",
    title: "International Society of Sports Nutrition Position Stand: protein and exercise",
    authorsOrOrg: "Jäger R, Kerksick CM, Campbell BI, Cribb PJ, Wells SD, Skwiat TM, et al.",
    year: 2017,
    venue: "Journal of the International Society of Sports Nutrition 14:20",
    url: "https://doi.org/10.1186/s12970-017-0177-8",
    type: "position_stand",
    accessed: ACCESSED,
    topics: ["protein"],
    supports: [
      "About 1.4–2.0 g/kg/day of protein is sufficient for most exercising people.",
      "Higher intakes (about 2.3–3.1 g/kg/day of fat-free mass) may help resistance-trained people keep lean mass in a calorie deficit.",
      "Per-meal doses of about 0.25 g/kg or 20–40 g, spread every 3–4 hours.",
    ],
    limitations:
      "Position stand from a sports-nutrition society with industry-adjacent authors; recommendations are expert syntheses.",
  },
  {
    id: "aragon-2017-issn-diets",
    title: "International society of sports nutrition position stand: diets and body composition",
    authorsOrOrg: "Aragon AA, Schoenfeld BJ, Wildman R, Kleiner S, VanDusseldorp T, Taylor L, et al.",
    year: 2017,
    venue: "Journal of the International Society of Sports Nutrition 14:16",
    url: "https://doi.org/10.1186/s12970-017-0174-y",
    type: "position_stand",
    accessed: ACCESSED,
    topics: ["energy_deficit", "protein"],
    supports: [
      "Slower rates of weight loss can better preserve lean mass in leaner people.",
      "The leaner the person, the smaller the calorie deficit should be; higher body fat allows a more aggressive deficit.",
    ],
    limitations:
      "Expert position stand drawing on studies of varied quality, many in athletes or people with obesity.",
  },
  {
    id: "helms-2014-contest-prep",
    title:
      "Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation",
    authorsOrOrg: "Helms ER, Aragon AA, Fitschen PJ",
    year: 2014,
    venue: "Journal of the International Society of Sports Nutrition 11:20",
    url: "https://doi.org/10.1186/1550-2783-11-20",
    type: "systematic_review",
    accessed: ACCESSED,
    topics: ["energy_deficit"],
    supports: ["Set calories so that bodyweight falls by roughly 0.5–1% per week during a fat-loss phase."],
    limitations:
      "Written for lean natural bodybuilders preparing for competition; general users may lose weight faster or slower safely, and individual guidance from a professional is better.",
  },
  {
    id: "mifflin-1990-ree",
    title: "A new predictive equation for resting energy expenditure in healthy individuals",
    authorsOrOrg: "Mifflin MD, St Jeor ST, Hill LA, Scott BJ, Daugherty SA, Koh YO",
    year: 1990,
    venue: "American Journal of Clinical Nutrition 51(2):241–247",
    url: "https://doi.org/10.1093/ajcn/51.2.241",
    type: "other",
    accessed: ACCESSED,
    topics: ["bmr"],
    supports: [
      "The app's BMR formula: 10 × weight (kg) + 6.25 × height (cm) − 5 × age + 5 (men) or − 161 (women), derived from 498 healthy adults.",
    ],
    limitations:
      "Developed in healthy US adults aged 19–78; the 'unspecified sex' constant (−78) is the app's own average of the two published constants, not part of the paper.",
  },
  {
    id: "frankenfield-2005-rmr",
    title:
      "Comparison of predictive equations for resting metabolic rate in healthy nonobese and obese adults: a systematic review",
    authorsOrOrg: "Frankenfield D, Roth-Yousey L, Compher C",
    year: 2005,
    venue: "Journal of the American Dietetic Association 105(5):775–789",
    url: "https://doi.org/10.1016/j.jada.2005.02.005",
    type: "systematic_review",
    accessed: ACCESSED,
    topics: ["bmr"],
    supports: [
      "Mifflin–St Jeor was more likely than the other equations tested to estimate resting metabolic rate within 10% of measured values.",
      "Individual errors can still be large, so calorie targets are labelled as estimates.",
    ],
    limitations:
      "Compared four equations; errors may be larger in some age and ethnic groups. Activity multipliers used for TDEE are not validated by this review.",
  },

  // -------------------------------------------------------------------------
  // Supplements
  // -------------------------------------------------------------------------
  {
    id: "kreider-2017-issn-creatine",
    title:
      "International Society of Sports Nutrition position stand: safety and efficacy of creatine supplementation in exercise, sport, and medicine",
    authorsOrOrg:
      "Kreider RB, Kalman DS, Antonio J, Ziegenfuss TN, Wildman R, Collins R, Candow DG, Kleiner SM, Almada AL, Lopez HL",
    year: 2017,
    venue: "Journal of the International Society of Sports Nutrition 14",
    url: "https://doi.org/10.1186/s12970-017-0173-z",
    type: "position_stand",
    accessed: ACCESSED,
    topics: ["creatine"],
    supports: [
      "Creatine monohydrate is the most extensively studied and clinically effective form; other forms have not been shown to work better.",
      "Loading (about 0.3 g/kg/day for 5–7 days) is optional; 3–5 g/day raises muscle stores over about 3–4 weeks and maintains them.",
      "Short- and long-term use is considered safe and well tolerated in healthy people; a small early weight gain (water) is the most consistent side effect.",
      "No compelling evidence of harm to kidney function in healthy people; people with kidney disease are advised to consult a physician.",
    ],
    limitations:
      "Position stand whose authors include industry consultants; safety evidence is strongest for healthy adults at studied doses.",
  },
  {
    id: "guest-2021-issn-caffeine",
    title: "International society of sports nutrition position stand: caffeine and exercise performance",
    authorsOrOrg: "Guest NS, VanDusseldorp TA, Nelson MT, Grgic J, Schoenfeld BJ, Jenkins NDM, et al.",
    year: 2021,
    venue: "Journal of the International Society of Sports Nutrition 18",
    url: "https://doi.org/10.1186/s12970-020-00383-4",
    type: "position_stand",
    accessed: ACCESSED,
    topics: ["caffeine"],
    supports: [
      "Caffeine gives small-to-moderate performance benefits, most consistently for aerobic endurance; strength effects are generally small.",
      "Effective doses are about 3–6 mg/kg; very high doses add side effects without clear extra benefit.",
      "Responses vary between people, and caffeine can disturb sleep or increase anxiety.",
    ],
    limitations:
      "Research doses can exceed Health Canada's 400 mg daily limit for heavier people; the app always defers to the Health Canada limit.",
  },
  {
    id: "health-canada-caffeine",
    title: "Caffeine in Foods",
    authorsOrOrg: "Health Canada",
    year: 2025,
    venue: "Government of Canada (canada.ca), page modified 2025-04-02",
    url: "https://www.canada.ca/en/health-canada/services/food-nutrition/food-safety/food-additives/caffeine-foods.html",
    type: "guideline",
    accessed: ACCESSED,
    topics: ["caffeine"],
    supports: [
      "Healthy adults: up to 400 mg of caffeine a day.",
      "People who are pregnant, planning pregnancy or breastfeeding: up to 300 mg a day.",
      "Children and adolescents: up to 2.5 mg per kg of body weight a day.",
    ],
    limitations: "Population safety limits, not performance advice; individual tolerance varies.",
  },
  {
    id: "acsm-2007-fluid",
    title: "American College of Sports Medicine position stand. Exercise and fluid replacement",
    authorsOrOrg: "American College of Sports Medicine",
    year: 2007,
    venue: "Medicine & Science in Sports & Exercise 39(2):377–390",
    url: "https://pubmed.ncbi.nlm.nih.gov/17277604/",
    type: "position_stand",
    accessed: ACCESSED,
    topics: ["electrolytes"],
    supports: [
      "Sweat rates and sweat electrolyte content vary widely, so fluid plans should be individualised (for example by weighing before and after exercise).",
      "During exercise, aim to prevent dehydration of more than about 2% of body weight.",
      "Drinks with electrolytes and carbohydrate can help more than water alone in some conditions.",
    ],
    limitations:
      "Aimed mainly at endurance and hot-weather exercise; details were checked on an indexing record (SPONET/LIDA) because the journal and PubMed pages could not be opened. The app's statement that most short gym sessions need only water and meals is general guidance, not a finding of this source.",
  },
  {
    id: "health-canada-vitamin-d",
    title: "Vitamin D",
    authorsOrOrg: "Health Canada",
    year: 2022,
    venue: "Government of Canada (canada.ca), page modified 2022-05-02",
    url: "https://www.canada.ca/en/health-canada/services/nutrients/vitamin-d.html",
    type: "guideline",
    accessed: ACCESSED,
    topics: ["vitamin_d"],
    supports: [
      "Season, time of day, cloud, sunscreen, age and skin pigmentation limit how much vitamin D people in Canada make from sunlight, so a daily food or supplement source is recommended.",
      "Ages 2–50: vitamin D foods daily or a 400 IU (10 µg) supplement; ages 51+: a daily 400 IU (10 µg) supplement.",
    ],
    limitations: "Does not give an upper limit or discuss athletic performance.",
  },
  {
    id: "health-canada-supplement-advice",
    title: "Applying Canada's Dietary Guidelines: Advice on vitamin and mineral supplementation",
    authorsOrOrg: "Health Canada",
    year: 2026,
    venue: "Government of Canada (canada.ca), page modified 2026-03-23",
    url: "https://www.canada.ca/en/health-canada/services/food-guide/explore/dietary-guidelines/applying/advice-vitamin-mineral-supplementation.html",
    type: "guideline",
    accessed: ACCESSED,
    topics: ["vitamin_d", "supplement_quality"],
    supports: [
      "Vitamin and mineral supplements are usually not needed with a varied diet, but are recommended at certain life stages (food first).",
      "Folic acid for anyone who could become pregnant, and vitamin D guidance by age.",
    ],
    limitations:
      "Written for health professionals applying the food guide; general population advice, not individual.",
  },
  {
    id: "nih-ods-vitamin-d",
    title: "Vitamin D — Fact Sheet for Health Professionals",
    authorsOrOrg: "Office of Dietary Supplements, US National Institutes of Health",
    year: 2026,
    venue: "NIH Office of Dietary Supplements (ods.od.nih.gov)",
    url: "https://ods.od.nih.gov/factsheets/vitaminD-healthprofessional/",
    type: "guideline",
    accessed: ACCESSED,
    topics: ["vitamin_d"],
    supports: [
      "Adult RDA 600 IU (15 µg) to age 70 and 800 IU (20 µg) over 70; tolerable upper intake level 4,000 IU (100 µg) for adults.",
      "Vitamin D toxicity almost always comes from excessive supplement intake.",
      "Trials of vitamin D supplements on muscle strength and function have had inconsistent results.",
    ],
    limitations:
      "US reference values; Canada uses the same values (see Health Canada's dietary reference intake tables).",
  },
  {
    id: "nih-ods-vitamin-b12",
    title: "Vitamin B12 — Fact Sheet for Health Professionals",
    authorsOrOrg: "Office of Dietary Supplements, US National Institutes of Health",
    year: 2025,
    venue: "NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2025-07-02",
    url: "https://ods.od.nih.gov/factsheets/VitaminB12-HealthProfessional",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "Adult RDA 2.4 µg (2.6 µg in pregnancy, 2.8 µg when breastfeeding); no upper limit was set because B12 has low potential for toxicity.",
      "Older adults, vegetarians and vegans, and people with pernicious anaemia, gut conditions or gut surgery are at risk of low B12; fortified foods or supplements lower the risk for vegans.",
      "B12 supplements do not appear to improve athletic performance or energy in people without a deficiency.",
      "Acid-reducing medicines (such as omeprazole) and metformin can lower B12.",
    ],
    limitations:
      "US fact sheet written for health professionals; it summarises evidence rather than grading it.",
  },
  {
    id: "nih-ods-iron",
    title: "Iron — Fact Sheet for Health Professionals",
    authorsOrOrg: "Office of Dietary Supplements, US National Institutes of Health",
    year: 2014,
    venue: "NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2014-04-08 per the copy read",
    url: "https://ods.od.nih.gov/factsheets/Iron-HealthProfessional",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "Adult RDA 8 mg for men and 18 mg for women aged 19–50, 27 mg in pregnancy; vegetarians need about 1.8 times as much. Adult upper limit 45 mg a day.",
      "Impaired exercise or work performance is one effect of iron-deficiency anaemia; serum ferritin finds low iron stores earlier than haemoglobin.",
      "Accidental iron overdose is a leading cause of fatal poisoning in children under 6; people with haemochromatosis should avoid iron supplements.",
      "Iron can reduce the effect of levodopa and levothyroxine; acid-reducing medicines can reduce iron absorption.",
    ],
    limitations:
      "The copy read showed an older update date; it does not discuss iron supplements for performance in people who are not iron deficient.",
  },
  {
    id: "nih-ods-magnesium",
    title: "Magnesium — Fact Sheet for Health Professionals",
    authorsOrOrg: "Office of Dietary Supplements, US National Institutes of Health",
    year: 2026,
    venue: "NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2026-01-06",
    url: "https://ods.od.nih.gov/factsheets/Magnesium-HealthProfessional",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "Adult RDA 400–420 mg for men and 310–320 mg for women; the 350 mg upper limit applies to supplements and medicines only, not food.",
      "High supplement doses commonly cause diarrhoea, nausea and cramping; the risk of toxicity rises with poor kidney function.",
      "Magnesium can interact with bisphosphonates, tetracycline and quinolone antibiotics and some diuretics; long-term acid-reducing medicines can lower magnesium.",
    ],
    limitations: "Does not address magnesium supplements for exercise performance, sleep or muscle cramps.",
  },
  {
    id: "nih-ods-zinc",
    title: "Zinc — Fact Sheet for Health Professionals",
    authorsOrOrg: "Office of Dietary Supplements, US National Institutes of Health",
    year: 2026,
    venue: "NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2026-01-06",
    url: "https://ods.od.nih.gov/factsheets/Zinc-HealthProfessional",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "Adult RDA 11 mg for men and 8 mg for women (11 mg in pregnancy); adult upper limit 40 mg a day.",
      "Zinc lozenges or syrup started early may shorten a cold by about 2 days but do not prevent colds; the evidence is of low to very low certainty (2024 Cochrane review).",
      "50 mg or more a day for weeks can lower copper absorption, immune function and HDL cholesterol.",
      "Zinc interacts with quinolone and tetracycline antibiotics and penicillamine; thiazide diuretics lower zinc.",
    ],
    limitations: "Does not discuss zinc and athletic performance.",
  },
  {
    id: "nih-ods-calcium",
    title: "Calcium — Fact Sheet for Health Professionals",
    authorsOrOrg: "Office of Dietary Supplements, US National Institutes of Health",
    year: 2021,
    venue: "NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2021-08-17 per the copy read",
    url: "https://ods.od.nih.gov/factsheets/Calcium-HealthProfessional",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "Adult RDA 1,000 mg for ages 19–50, including pregnancy; upper limit 2,500 mg a day for ages 19–50.",
      "People who avoid dairy (lactose intolerance, milk allergy, vegan diets) and postmenopausal women are at risk of low intake.",
      "Supplements are absorbed best at 500 mg or less per dose; calcium carbonate is best taken with food.",
      "Evidence that calcium (with vitamin D) prevents fractures is mixed; the USPSTF found low doses did not prevent fractures in postmenopausal women.",
      "Calcium can interact with levothyroxine, quinolone antibiotics, lithium and dolutegravir.",
    ],
    limitations:
      "The copy read may predate the latest revision; US reviews of mostly older and postmenopausal adults.",
  },
  {
    id: "nih-ods-iodine",
    title: "Iodine — Fact Sheet for Health Professionals",
    authorsOrOrg: "Office of Dietary Supplements, US National Institutes of Health",
    year: 2024,
    venue: "NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2024-11-05",
    url: "https://ods.od.nih.gov/factsheets/Iodine-HealthProfessional",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "Adult RDA 150 µg (220 µg in pregnancy, 290 µg when breastfeeding); adult upper limit 1,100 µg a day.",
      "People who don't use iodized salt, pregnant people, and vegans or people who eat little dairy, seafood or eggs are at risk of low intake.",
      "Too much iodine can cause thyroid problems; people with autoimmune thyroid disease can react at intakes safe for others. Iodine in seaweed and kelp varies widely.",
      "Iodine can interact with methimazole, ACE inhibitors and potassium-sparing diuretics.",
    ],
    limitations: "US guidance; pregnancy supplement advice there comes from US professional bodies.",
  },
  {
    id: "nih-ods-multivitamin",
    title: "Multivitamin/mineral Supplements — Fact Sheet for Health Professionals",
    authorsOrOrg: "Office of Dietary Supplements, US National Institutes of Health",
    year: 2021,
    venue: "NIH Office of Dietary Supplements (ods.od.nih.gov), updated 2021-03-26 per the copy read",
    url: "https://ods.od.nih.gov/factsheets/MVMS-HealthProfessional",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "An NIH panel found the evidence insufficient to recommend for or against multivitamins to prevent chronic disease.",
      "Combining a multivitamin with other supplements or fortified foods can go over upper limits; men and postmenopausal women should avoid full-iron products unless a doctor finds a deficiency.",
      "Smokers should avoid products high in beta-carotene or vitamin A; excess preformed vitamin A in pregnancy can harm the baby.",
      "Vitamin K in multivitamins can reduce the effect of warfarin.",
    ],
    limitations: "The copy read may predate the latest revision; does not discuss athletic performance.",
  },
  {
    id: "health-canada-dri-vitamins",
    title: "Dietary reference intakes tables: Reference values for vitamins",
    authorsOrOrg: "Health Canada",
    year: 2025,
    venue: "Government of Canada (canada.ca), page modified 2025-11-19",
    url: "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-vitamins.html",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "Adults 19–50: vitamin D RDA 15 µg (600 IU) and upper limit 100 µg (4,000 IU), assuming minimal sun; vitamin B12 RDA 2.4 µg with no upper limit set.",
      "Over 70: vitamin D RDA 20 µg (800 IU). Over 50: B12 is best met mainly from fortified foods or a supplement, since 10 to 30 percent of older people may malabsorb food-bound B12.",
    ],
    limitations: "Reference values for healthy populations, not individual advice.",
  },
  {
    id: "health-canada-dri-elements",
    title: "Dietary reference intakes tables: Reference values for elements",
    authorsOrOrg: "Health Canada",
    year: 2025,
    venue: "Government of Canada (canada.ca), page modified 2025-11-19",
    url: "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-elements.html",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d"],
    supports: [
      "Adults 19–50: calcium RDA 1,000 mg (upper limit 2,500 mg); iodine 150 µg (upper limit 1,100 µg); iron 8 mg men, 18 mg women, 27 mg in pregnancy (upper limit 45 mg); zinc 11 mg men, 8 mg women (upper limit 40 mg); magnesium 400–420 mg men, 310–320 mg women.",
      "The magnesium upper limit of 350 mg applies only to magnesium from supplements or medicines, not food and water.",
      "From 51: calcium upper limit 2,000 mg and RDA 1,200 mg for women (men from 71); iron 8 mg for women (assumed post-menopausal); magnesium 420 mg men, 320 mg women; iodine and zinc unchanged.",
    ],
    limitations: "Reference values for healthy populations, not individual advice.",
  },
  {
    id: "health-canada-fortified-food",
    title: "Fortified foods: About fortification",
    authorsOrOrg: "Health Canada",
    year: 2025,
    venue: "Government of Canada (canada.ca), page modified 2025-09-03",
    url: "https://www.canada.ca/en/health-canada/services/fortified-food.html",
    type: "guideline",
    accessed: ACCESSED_DEC27,
    topics: ["vitamin_d", "supplement_quality"],
    supports: ["Table salt sold in Canada must contain iodine."],
    limitations: "An overview page; it does not list every fortified food or amount.",
  },
  {
    id: "health-canada-npn",
    title: "Product Licensing (natural health products)",
    authorsOrOrg: "Health Canada",
    year: 2009,
    venue: "Government of Canada (canada.ca), page modified 2009-08-11",
    url: "https://www.canada.ca/en/health-canada/services/drugs-health-products/natural-non-prescription/applications-submissions/product-licensing.html",
    type: "guideline",
    accessed: ACCESSED,
    topics: ["supplement_quality"],
    supports: [
      "Licensed natural health products show an eight-digit product licence number preceded by 'NPN' on the label, after Health Canada review for safety and efficacy.",
    ],
    limitations:
      "An older page (2009) that Health Canada notes is being updated; an NPN does not guarantee a product suits a particular person.",
  },

  // -------------------------------------------------------------------------
  // Recovery
  // -------------------------------------------------------------------------
  {
    id: "watson-2015-sleep",
    title:
      "Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society",
    authorsOrOrg:
      "Watson NF (moderator, Consensus Conference Panel), Badr MS, Belenky G, Bliwise DL, Buxton OM, Buysse D, et al.",
    year: 2015,
    venue: "Sleep 38(6):843–844",
    url: "https://doi.org/10.5665/sleep.4716",
    type: "guideline",
    accessed: ACCESSED,
    topics: ["sleep"],
    supports: [
      "Adults should sleep 7 or more hours per night on a regular basis.",
      "More than 9 hours may be appropriate for young adults and people recovering from sleep debt.",
    ],
    limitations:
      "Consensus statement for adults aged 18–60 about general health; it does not address athletes specifically.",
  },
  {
    id: "cunha-2023-sleep",
    title: "The Impact of Sleep Interventions on Athletic Performance: A Systematic Review",
    authorsOrOrg: "Cunha LA, Costa JA, Marques EA, Brito J, Lastella M, Figueiredo P",
    year: 2023,
    venue: "Sports Medicine - Open 9:58",
    url: "https://doi.org/10.1186/s40798-023-00599-z",
    type: "systematic_review",
    accessed: ACCESSED,
    topics: ["sleep"],
    supports: [
      "Extending sleep improved performance measures such as reaction time and sport-specific skills in the studies reviewed.",
      "Naps (about 20–90 minutes) generally helped cognitive performance and performance after short nights; effects of sleep hygiene education were unclear.",
    ],
    limitations:
      "Few, small studies (9–31 athletes) of low to moderate quality, with several crossover studies at high risk of bias.",
  },
  {
    id: "bell-2023-deload",
    title:
      "Integrating Deloading into Strength and Physique Sports Training Programmes: An International Delphi Consensus Approach",
    authorsOrOrg: "Bell L, Strafford BW, Coleman M, Androulakis Korakakis P, Nolan D",
    year: 2023,
    venue: "Sports Medicine - Open 9:87",
    url: "https://doi.org/10.1186/s40798-023-00633-0",
    type: "other",
    accessed: ACCESSED,
    topics: ["deload"],
    supports: [
      "A deload is a planned period of reduced training stress to manage fatigue and prepare for further training.",
      "Deloads usually reduce volume (fewer sets, reps or exercises) and may lower intensity or keep sets further from failure; about a week is typical.",
      "Coaches commonly place deloads every 4–8 weeks, without a firm consensus on a fixed schedule.",
    ],
    limitations:
      "Expert opinion (Delphi panel of coaches), not experimental evidence; the app's deload triggers are its own heuristics.",
  },

  // -------------------------------------------------------------------------
  // Licensing
  // -------------------------------------------------------------------------
  {
    id: "wger-licence",
    title: "wger: self-hosted fitness, nutrition and weight tracker (repository README, licence section)",
    authorsOrOrg: "wger project",
    year: 2026,
    venue: "GitHub (wger-project/wger)",
    url: "https://github.com/wger-project/wger",
    type: "dataset",
    accessed: ACCESSED,
    topics: ["exercise_library"],
    supports: [
      "The app's exercise library was written for this project instead of importing wger data, because wger's code is AGPL-3.0-or-later and its exercise data carries per-entry Creative Commons licences.",
    ],
    limitations:
      "Licence terms are those stated in the repository at the access date; individual entries must be checked before any reuse.",
    licence:
      "Code: AGPL-3.0-or-later; exercise and ingredient data: Creative Commons (per entry); documentation: CC-BY-SA-4.0.",
  },
];

export const SOURCE_BY_ID: ReadonlyMap<string, ResearchSource> = new Map(
  RESEARCH_SOURCES.map((s) => [s.id, s]),
);

export function getSource(id: string): ResearchSource | undefined {
  return SOURCE_BY_ID.get(id);
}

export function isKnownSourceId(id: string): boolean {
  return SOURCE_BY_ID.has(id);
}

/** "Morton et al. 2018" style short label for lists and prompts. */
export function shortCitation(s: ResearchSource): string {
  const first = s.authorsOrOrg.split(/[,(:]/)[0].trim();
  const isPeople = /\b[A-Z]{1,3}$/.test(first) && s.authorsOrOrg.includes(",");
  const name = isPeople ? first.replace(/\s+[A-Z]{1,3}$/, "") : first;
  return `${isPeople ? `${name} et al.` : name} ${s.year}`;
}
