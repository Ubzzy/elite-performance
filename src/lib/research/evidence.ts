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

export interface EvidenceNote {
  topic: EvidenceTopic;
  label: string;
  summary: string;
  sourceIds: string[];
}

const label = (t: EvidenceTopic) => RESEARCH_TOPICS.find((x) => x.id === t)?.label ?? t;

const NOTES: Record<EvidenceTopic, Omit<EvidenceNote, "topic" | "label">> = {
  weekly_volume: {
    summary:
      "More weekly hard sets per muscle are associated with more muscle growth, with diminishing returns as volume rises (more so for strength). The app's weekly ranges (about 6–12 sets for beginners up to 12–20 for advanced lifters) are practical starting points informed by this research, not limits the studies established. Counting a secondary muscle's sets as half a set matches the best-supported counting method in a recent meta-regression.",
    sourceIds: ["schoenfeld-2017-volume", "schoenfeld-2019-volume-rct", "pelland-2026-volume-frequency"],
  },
  frequency: {
    summary:
      "When weekly sets are equal, how many sessions they are split into seems to matter little for muscle growth, although an earlier meta-analysis favoured training each muscle at least twice a week over once. Higher frequency was linked to better strength gains, with diminishing returns. Spreading a muscle's sets over two or more sessions is mainly a practical way to fit the volume in.",
    sourceIds: ["schoenfeld-2016-frequency", "grgic-2019-frequency", "pelland-2026-volume-frequency", "acsm-2009-progression"],
  },
  rir: {
    summary:
      "Sets need to be reasonably hard to drive muscle growth, and growth tended to increase as sets ended closer to failure, but training to complete failure has not been shown to be clearly better than stopping a little short. Strength gains looked similar across a wide range of reps in reserve. The app's targets of about 1–3 reps in reserve are a conservative middle ground; the best exact value is uncertain.",
    sourceIds: ["refalo-2023-failure", "robinson-2024-rir"],
  },
  rest: {
    summary:
      "Muscle growth happens across a wide range of rest periods; a Bayesian meta-analysis found a possible small benefit from resting more than 60 seconds and no clear differences beyond about 90 seconds. ACSM suggests at least 2–3 minutes between sets of heavy compound lifts and 1–2 minutes for assistance work. The evidence is limited, so the app's rest times (1–3.5 minutes) are guides, not rules.",
    sourceIds: ["singer-2024-rest", "acsm-2009-progression"],
  },
  progression: {
    summary:
      "Gradually adding load or reps as you get stronger (progressive overload) is a core principle of ACSM's resistance-training position stand, which suggests adding about 2–10% load once you can do one or two reps more than the target on two consecutive sessions. WHO recommends muscle-strengthening work for all major muscle groups on two or more days a week. The app's double-progression rules apply these principles; they are not a separately tested protocol.",
    sourceIds: ["acsm-2009-progression", "who-2020-physical-activity"],
  },
  protein: {
    summary:
      "With resistance training, a meta-analysis found extra protein stopped adding measurable muscle gains at about 1.6 g per kg of body weight per day on average, with an upper confidence limit near 2.2 g/kg. The ISSN considers 1.4–2.0 g/kg a day sufficient for most exercising people, in meals of roughly 20–40 g, and notes higher intakes may help lean, trained people keep muscle during a calorie deficit. Individual needs vary, so targets are estimates.",
    sourceIds: ["morton-2018-protein", "jager-2017-issn-protein", "aragon-2017-issn-diets"],
  },
  energy_deficit: {
    summary:
      "Slower weight loss helps leaner, trained people keep more muscle; contest-preparation guidance suggests losing roughly 0.5–1% of body weight per week, and leaner people should use smaller deficits. The app's default 20% deficit with a calorie floor is a moderate starting point, and the bodyweight trend over a few weeks is the better guide for adjusting it. These sources are mostly about athletes, so they are a cautious guide for everyone else.",
    sourceIds: ["aragon-2017-issn-diets", "helms-2014-contest-prep"],
  },
  bmr: {
    summary:
      "The app estimates resting energy with the Mifflin–St Jeor equation, developed in 498 healthy adults. A systematic review found it more likely than other common equations to land within 10% of measured resting metabolic rate, but individual errors can still be large. Calorie targets built on it, and the activity multipliers added on top, are estimates to adjust against real weight change.",
    sourceIds: ["mifflin-1990-ree", "frankenfield-2005-rmr"],
  },
  creatine: {
    summary:
      "Creatine monohydrate is the most studied form and is considered safe and well tolerated in healthy people at studied doses. A common approach is 3–5 g a day, which saturates muscle in about 3–4 weeks; an optional loading phase (about 0.3 g/kg a day for 5–7 days) gets there faster. A small early weight gain, mostly water, is the most consistently reported side effect, and people with kidney disease are advised to check with a doctor first.",
    sourceIds: ["kreider-2017-issn-creatine"],
  },
  caffeine: {
    summary:
      "Health Canada advises healthy adults to stay within 400 mg of caffeine a day (300 mg when pregnant, planning pregnancy or breastfeeding; 2.5 mg per kg for children and teens). The ISSN reports small-to-moderate performance benefits at about 3–6 mg/kg, most consistently for endurance, with wide individual differences and possible effects on sleep and anxiety. The app always defers to Health Canada's daily limit, even where research doses are higher.",
    sourceIds: ["health-canada-caffeine", "guest-2021-issn-caffeine"],
  },
  electrolytes: {
    summary:
      "Sweat rates and sweat sodium vary widely, so ACSM recommends individual fluid plans that aim to avoid losing more than about 2% of body weight from water during exercise. Drinks with electrolytes and carbohydrate can help more than water in some conditions, such as long or hot sessions. The app's suggestion that most shorter gym sessions need only water and normal meals is general guidance rather than a finding of this source.",
    sourceIds: ["acsm-2007-fluid"],
  },
  vitamin_d: {
    summary:
      "Because season, sunscreen, age and skin pigmentation limit how much vitamin D people in Canada make from sunlight, Health Canada recommends a daily source: vitamin D foods or a 400 IU (10 µg) supplement for ages 2–50, and a daily 400 IU supplement from age 51. The adult upper limit is 4,000 IU (100 µg) a day, and too much from supplements can be harmful. Evidence that vitamin D supplements improve muscle strength is inconsistent.",
    sourceIds: ["health-canada-vitamin-d", "health-canada-supplement-advice", "nih-ods-vitamin-d"],
  },
  supplement_quality: {
    summary:
      "In Canada, licensed natural health products carry an eight-digit NPN on the label, which means Health Canada reviewed the product for safety and efficacy. Health Canada also notes that most people do not need vitamin or mineral supplements if they eat a varied diet, apart from specific life stages.",
    sourceIds: ["health-canada-npn", "health-canada-supplement-advice"],
  },
  sleep: {
    summary:
      "Adults are advised to sleep 7 or more hours a night on a regular basis. In athletes, extending sleep generally improved performance measures such as reaction time and sport skills, and naps helped after short nights, but the studies are few, small and of low to moderate quality. The app's readiness score uses sleep as one self-reported input; it is an estimate, not a measure of recovery.",
    sourceIds: ["watson-2015-sleep", "cunha-2023-sleep"],
  },
  deload: {
    summary:
      "A deload is a planned period of reduced training stress, usually fewer sets and sometimes lighter loads or stopping further from failure, meant to manage fatigue. Coaches commonly use about a week every 4–8 weeks, but this comes from an expert consensus (Delphi) study rather than controlled trials. The app's deload triggers (stalled lifts, low readiness, weeks since a lighter week) are its own rules of thumb.",
    sourceIds: ["bell-2023-deload"],
  },
  exercise_library: {
    summary:
      "The app's exercise library was written for this project rather than imported from wger, whose code is licensed AGPL-3.0-or-later and whose exercise data carries per-entry Creative Commons licences. Writing original entries avoids share-alike and attribution obligations.",
    sourceIds: ["wger-licence"],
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
  return (EVIDENCE_NOTES[topic]?.sourceIds ?? []).map((id) => getSource(id)).filter((s): s is ResearchSource => !!s);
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
