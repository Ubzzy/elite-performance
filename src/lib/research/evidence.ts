/**
 * Evidence notes: short, conservative summaries of what the verified sources
 * say about each topic the app makes recommendations on. Used by the coach
 * (retrieval context for the model, citations on built-in answers) and
 * available to other screens through `sourcesForTopic`.
 *
 * Summaries must stay consistent with the cited sources (see
 * docs/RESEARCH_SOURCES.md) and say where evidence is uncertain or where a
 * number is the app's own heuristic.
 */
import { getSource, RESEARCH_TOPICS, type ResearchSource, type ResearchTopic } from "./sources";

export type EvidenceTopic = ResearchTopic;

/** How well the cited sources support a claim. The project's own grading. */
export type EvidenceGrade = "strong" | "moderate" | "limited" | "conflicting" | "insufficient";

export const EVIDENCE_GRADES: readonly EvidenceGrade[] = [
  "strong",
  "moderate",
  "limited",
  "conflicting",
  "insufficient",
];

export const EVIDENCE_GRADE_LABEL: Record<EvidenceGrade, string> = {
  strong: "Strong",
  moderate: "Moderate",
  limited: "Limited",
  conflicting: "Conflicting",
  insufficient: "Insufficient",
};

export const EVIDENCE_GRADE_MEANING: Record<EvidenceGrade, string> = {
  strong: "Several good-quality studies or reviews agree, in people similar to most users.",
  moderate: "Reviews point the same way, but with gaps in who was studied, study length or exact amounts.",
  limited: "Few or small studies, or mostly expert guidance, pointing one way.",
  conflicting: "Studies disagree, so the effect is uncertain.",
  insufficient: "Too little direct evidence to judge; any advice is a rule of thumb.",
};

/** Shown wherever grades appear. */
export const GRADING_STATEMENT =
  "Evidence grades are this project's own judgement of the sources it cites. They are not a formally validated grading system.";

export interface EvidenceNote {
  topic: EvidenceTopic;
  label: string;
  summary: string;
  sourceIds: string[];
  /** The exact claim that is graded. */
  claim: string;
  /** Null for topics that are facts about rules or licences rather than research claims. */
  grade: EvidenceGrade | null;
  /** Who the evidence comes from. */
  population: string;
  /** Whether the cited sources agree. */
  agreement: string;
  limitations: string;
}

const label = (t: EvidenceTopic) => RESEARCH_TOPICS.find((x) => x.id === t)?.label ?? t;

const NOTES: Record<EvidenceTopic, Omit<EvidenceNote, "topic" | "label">> = {
  weekly_volume: {
    summary:
      "More weekly hard sets per muscle are associated with more muscle growth, with diminishing returns as volume rises (more so for strength). The app's weekly ranges (about 6–12 sets for beginners up to 12–20 for advanced lifters) are practical starting points informed by this research, not limits the studies established. Counting a secondary muscle's sets as half a set matches the best-supported counting method in a recent meta-regression.",
    sourceIds: ["schoenfeld-2017-volume", "schoenfeld-2019-volume-rct", "pelland-2026-volume-frequency"],
    claim: "More weekly hard sets per muscle lead to more muscle growth, with diminishing returns.",
    grade: "moderate",
    population:
      "Healthy adults in resistance-training studies; the single trial cited was in 34 resistance-trained men.",
    agreement: "All three sources agree on the direction. None sets an upper limit.",
    limitations:
      "The meta-regressions are exploratory and counting sets involves judgement. The app's weekly ranges are practical starting points, not study findings.",
  },
  frequency: {
    summary:
      "When weekly sets are equal, how many sessions they are split into seems to matter little for muscle growth, although an earlier meta-analysis favoured training each muscle at least twice a week over once. Higher frequency was linked to better strength gains, with diminishing returns. Spreading a muscle's sets over two or more sessions is mainly a practical way to fit the volume in.",
    sourceIds: [
      "schoenfeld-2016-frequency",
      "grgic-2019-frequency",
      "pelland-2026-volume-frequency",
      "acsm-2009-progression",
    ],
    claim:
      "With weekly sets equal, splitting them over more sessions makes little difference to muscle growth.",
    grade: "moderate",
    population: "Healthy adults in mostly short training studies.",
    agreement:
      "Partly. A 2016 meta-analysis favoured twice a week over once; later analyses (2019, 2026) found little difference once volume is equal. Higher frequency was linked to better strength gains.",
    limitations: "Most studies are short, and the newest analysis is exploratory.",
  },
  rir: {
    summary:
      "Sets need to be reasonably hard to drive muscle growth, and growth tended to increase as sets ended closer to failure, but training to complete failure has not been shown to be clearly better than stopping a little short. Strength gains looked similar across a wide range of reps in reserve. The app's targets of about 1–3 reps in reserve are a conservative middle ground; the best exact value is uncertain.",
    sourceIds: ["refalo-2023-failure", "robinson-2024-rir"],
    claim:
      "Sets need to be reasonably hard, but training to failure is not clearly better than stopping a few reps short.",
    grade: "moderate",
    population: "Healthy adults in resistance-training studies.",
    agreement:
      "Both meta-analyses agree that failure is not clearly better. Neither pins down the best number of reps in reserve.",
    limitations:
      "How close to failure sets ended was often estimated from study descriptions, so the app's 1–3 RIR targets are a middle ground, not a tested value.",
  },
  rest: {
    summary:
      "Muscle growth happens across a wide range of rest periods; a Bayesian meta-analysis found a possible small benefit from resting more than 60 seconds and no clear differences beyond about 90 seconds. ACSM suggests at least 2–3 minutes between sets of heavy compound lifts and 1–2 minutes for assistance work. The evidence is limited, so the app's rest times (1–3.5 minutes) are guides, not rules.",
    sourceIds: ["singer-2024-rest", "acsm-2009-progression"],
    claim:
      "Muscle growth happens across a wide range of rest periods, with a possible small benefit from resting more than 60 seconds.",
    grade: "limited",
    population: "9 short studies, mostly in untrained participants.",
    agreement:
      "The meta-analysis and ACSM's advice point the same way, but ACSM's longer rests for heavy lifts rest on lower evidence grades.",
    limitations: "Wide uncertainty, and strength outcomes were not analysed.",
  },
  progression: {
    summary:
      "Gradually adding load or reps as you get stronger (progressive overload) is a core principle of ACSM's resistance-training position stand, which suggests adding about 2–10% load once you can do one or two reps more than the target on two consecutive sessions. WHO recommends muscle-strengthening work for all major muscle groups on two or more days a week. The app's double-progression rules apply these principles; they are not a separately tested protocol.",
    sourceIds: ["acsm-2009-progression", "who-2020-physical-activity"],
    claim:
      "Gradually adding load or reps over time (progressive overload) supports continued gains in strength and muscle.",
    grade: "moderate",
    population: "ACSM summarises studies of healthy adults; WHO's guidance is for general health.",
    agreement: "Both endorse regular, progressive strength training.",
    limitations:
      "ACSM's position stand is from 2009 and some of its advice rests on lower evidence grades. The app's double-progression rules apply the principle; they are not a separately tested protocol.",
  },
  protein: {
    summary:
      "With resistance training, a meta-analysis found extra protein stopped adding measurable muscle gains at about 1.6 g per kg of body weight per day on average, with an upper confidence limit near 2.2 g/kg. The ISSN considers 1.4–2.0 g/kg a day sufficient for most exercising people, in meals of roughly 20–40 g, and notes higher intakes may help lean, trained people keep muscle during a calorie deficit. Individual needs vary, so targets are estimates.",
    sourceIds: ["morton-2018-protein", "jager-2017-issn-protein", "aragon-2017-issn-diets"],
    claim:
      "With resistance training, extra protein stops adding measurable muscle gain at about 1.6 g per kg of body weight a day on average.",
    grade: "strong",
    population: "Healthy adults doing resistance training.",
    agreement:
      "The meta-analysis and the ISSN position stands agree (ISSN: 1.4–2.0 g/kg a day for most exercising people).",
    limitations:
      "The breakpoint has a wide confidence interval (upper limit near 2.2 g/kg), and needs may be higher in a calorie deficit.",
  },
  energy_deficit: {
    summary:
      "Slower weight loss helps leaner, trained people keep more muscle; contest-preparation guidance suggests losing roughly 0.5–1% of body weight per week, and leaner people should use smaller deficits. The app's default 20% deficit with a calorie floor is a moderate starting point, and the bodyweight trend over a few weeks is the better guide for adjusting it. These sources are mostly about athletes, so they are a cautious guide for everyone else.",
    sourceIds: ["aragon-2017-issn-diets", "helms-2014-contest-prep"],
    claim:
      "Slower weight loss, roughly 0.5–1% of body weight a week, helps lean, trained people keep more muscle.",
    grade: "limited",
    population: "Mostly athletes, lean natural bodybuilders and people with obesity.",
    agreement: "Both sources point the same way. Neither tested the app's default 20% deficit.",
    limitations:
      "Expert reviews of studies of varied quality; other people may lose weight faster or slower safely.",
  },
  bmr: {
    summary:
      "The app estimates resting energy with the Mifflin–St Jeor equation, developed in 498 healthy adults. A systematic review found it more likely than other common equations to land within 10% of measured resting metabolic rate, but individual errors can still be large. Calorie targets built on it, and the activity multipliers added on top, are estimates to adjust against real weight change.",
    sourceIds: ["mifflin-1990-ree", "frankenfield-2005-rmr"],
    claim:
      "The Mifflin–St Jeor equation is more likely than other common equations to estimate resting energy within 10%.",
    grade: "moderate",
    population: "Developed in 498 healthy US adults aged 19–78.",
    agreement: "The systematic review supports it over the other equations it compared.",
    limitations:
      "Individual errors can be large, and may be larger in some age and ethnic groups. The activity multipliers added on top are not validated by these sources.",
  },
  creatine: {
    summary:
      "Creatine monohydrate is the most studied form and is considered safe and well tolerated in healthy people at studied doses. A common approach is 3–5 g a day, which saturates muscle in about 3–4 weeks; an optional loading phase (about 0.3 g/kg a day for 5–7 days) gets there faster. A small early weight gain, mostly water, is the most consistently reported side effect, and people with kidney disease are advised to check with a doctor first.",
    sourceIds: ["kreider-2017-issn-creatine"],
    claim:
      "Creatine monohydrate modestly supports strength and high-intensity training and is safe in healthy people at studied doses.",
    grade: "strong",
    population: "Healthy adults; safety evidence is strongest at studied doses.",
    agreement: "Graded from one position stand that summarises a large body of trials.",
    limitations:
      "Some authors are industry consultants. People with kidney disease are advised to check with a doctor first.",
  },
  caffeine: {
    summary:
      "Health Canada advises healthy adults to stay within 400 mg of caffeine a day (300 mg when pregnant, planning pregnancy or breastfeeding; 2.5 mg per kg for children and teens). The ISSN reports small-to-moderate performance benefits at about 3–6 mg/kg, most consistently for endurance, with wide individual differences and possible effects on sleep and anxiety. The app always defers to Health Canada's daily limit, even where research doses are higher.",
    sourceIds: ["health-canada-caffeine", "guest-2021-issn-caffeine"],
    claim:
      "Caffeine at about 3–6 mg per kg of body weight can modestly improve exercise performance, most consistently for endurance.",
    grade: "moderate",
    population: "Adults in exercise studies; responses vary widely between people.",
    agreement:
      "The ISSN reports benefits. Health Canada's 400 mg daily limit is a safety limit, not performance advice, and the app always keeps to it.",
    limitations:
      "Research doses can exceed Health Canada's limit for heavier people, and caffeine can affect sleep and anxiety.",
  },
  electrolytes: {
    summary:
      "Sweat rates and sweat sodium vary widely, so ACSM recommends individual fluid plans that aim to avoid losing more than about 2% of body weight from water during exercise. Drinks with electrolytes and carbohydrate can help more than water in some conditions, such as long or hot sessions. The app's suggestion that most shorter gym sessions need only water and normal meals is general guidance rather than a finding of this source.",
    sourceIds: ["acsm-2007-fluid"],
    claim: "Drinks with electrolytes and carbohydrate can help more than water in long or hot sessions.",
    grade: "limited",
    population: "Mainly endurance and hot-weather exercise.",
    agreement:
      "One position stand. The app's advice that shorter gym sessions usually need only water and meals is general guidance, not a finding of this source.",
    limitations: "Sweat rates and sweat sodium vary widely, so plans need to be individual.",
  },
  vitamin_d: {
    summary:
      "Because season, sunscreen, age and skin pigmentation limit how much vitamin D people in Canada make from sunlight, Health Canada recommends a daily source: vitamin D foods or a 400 IU (10 µg) supplement for ages 2–50, and a daily 400 IU supplement from age 51. The adult upper limit is 4,000 IU (100 µg) a day, and too much from supplements can be harmful. Evidence that vitamin D supplements improve muscle strength is inconsistent.",
    sourceIds: [
      "health-canada-vitamin-d",
      "health-canada-supplement-advice",
      "nih-ods-vitamin-d",
      "health-canada-dri-vitamins",
      "health-canada-dri-elements",
      "health-canada-fortified-food",
      "nih-ods-vitamin-b12",
      "nih-ods-iron",
      "nih-ods-magnesium",
      "nih-ods-zinc",
      "nih-ods-calcium",
      "nih-ods-iodine",
      "nih-ods-multivitamin",
    ],
    claim: "Vitamin D supplements improve muscle strength.",
    grade: "conflicting",
    population: "General adult population; Health Canada's advice covers everyone in Canada by age group.",
    agreement:
      "Evidence on strength is inconsistent. Health Canada's daily intake advice (400 IU from a supplement or food) is a public-health guideline, not graded here.",
    limitations:
      "The intake guidance does not address athletic performance. Too much vitamin D from supplements can be harmful (adult upper limit 4,000 IU a day).",
  },
  supplement_quality: {
    summary:
      "In Canada, licensed natural health products carry an eight-digit NPN on the label, which means Health Canada reviewed the product for safety and efficacy. Health Canada also notes that most people do not need vitamin or mineral supplements if they eat a varied diet, apart from specific life stages.",
    sourceIds: ["health-canada-npn", "health-canada-supplement-advice"],
    claim: "Licensed natural health products in Canada carry an eight-digit NPN.",
    grade: null,
    population: "Not applicable: a regulatory fact.",
    agreement: "Health Canada pages.",
    limitations: "An NPN does not mean a product suits a particular person.",
  },
  sleep: {
    summary:
      "Adults are advised to sleep 7 or more hours a night on a regular basis. In athletes, extending sleep generally improved performance measures such as reaction time and sport skills, and naps helped after short nights, but the studies are few, small and of low to moderate quality. The app's readiness score uses sleep as one self-reported input; it is an estimate, not a measure of recovery.",
    sourceIds: ["watson-2015-sleep", "cunha-2023-sleep"],
    claim: "Getting more sleep, or napping after a short night, improves athletic performance measures.",
    grade: "limited",
    population: "Studies of 9–31 athletes each; the general 7-hour advice is for adults aged 18–60.",
    agreement: "The athlete studies point the same way, but there are few of them.",
    limitations:
      "Small studies of low to moderate quality, several at high risk of bias. The readiness score's use of sleep is the app's own estimate.",
  },
  deload: {
    summary:
      "A deload is a planned period of reduced training stress, usually fewer sets and sometimes lighter loads or stopping further from failure, meant to manage fatigue. Coaches commonly use about a week every 4–8 weeks, but this comes from an expert consensus (Delphi) study rather than controlled trials. The app's deload triggers (stalled lifts, low readiness, weeks since a lighter week) are its own rules of thumb.",
    sourceIds: ["bell-2023-deload"],
    claim: "Planned lighter weeks, about every 4–8 weeks, improve training results.",
    grade: "insufficient",
    population: "Expert coaches in a Delphi panel, not trial participants.",
    agreement: "Expert consensus only; no controlled trials are in the registry.",
    limitations: "The app's deload triggers are its own rules of thumb.",
  },
  exercise_library: {
    summary:
      "The app's exercise library was written for this project rather than imported from wger, whose code is licensed AGPL-3.0-or-later and whose exercise data carries per-entry Creative Commons licences. Writing original entries avoids share-alike and attribution obligations.",
    sourceIds: ["wger-licence"],
    claim: "The exercise library is original to this project and not copied from wger.",
    grade: null,
    population: "Not applicable: a licensing fact.",
    agreement: "The wger repository's licence terms.",
    limitations: "Licence terms are those stated on the access date.",
  },
};

export const EVIDENCE_NOTES: Record<EvidenceTopic, EvidenceNote> = Object.fromEntries(
  RESEARCH_TOPICS.map(({ id }) => [id, { topic: id, label: label(id), ...NOTES[id] }]),
) as Record<EvidenceTopic, EvidenceNote>;

export const EVIDENCE_TOPICS: readonly EvidenceTopic[] = RESEARCH_TOPICS.map((t) => t.id);

export function evidenceFor(topic: EvidenceTopic): EvidenceNote {
  return EVIDENCE_NOTES[topic];
}

/** The registry sources behind a topic's evidence note, in citation order. */
export function sourcesForTopic(topic: EvidenceTopic): ResearchSource[] {
  return (EVIDENCE_NOTES[topic]?.sourceIds ?? [])
    .map((id) => getSource(id))
    .filter((s): s is ResearchSource => !!s);
}

/** Registry sources for a list of ids, unknown ids dropped, duplicates removed, order kept. */
export function sourcesByIds(ids: readonly string[]): ResearchSource[] {
  const seen = new Set<string>();
  const out: ResearchSource[] = [];
  for (const id of ids) {
    const s = getSource(id);
    if (s && !seen.has(id)) {
      seen.add(id);
      out.push(s);
    }
  }
  return out;
}
