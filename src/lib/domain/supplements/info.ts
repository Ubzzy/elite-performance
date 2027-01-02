/**
 * Plain-language, evidence-informed supplement information. This is general
 * education, not medical advice, and the app never recommends a supplement a
 * user hasn't chosen to track. Food comes first.
 *
 * `sourceIds` point to entries in the verified research registry
 * (src/lib/research/sources.ts) that back each entry's evidence-based
 * statements; the UI lists them as "Sources".
 */
import type { ResearchTopic } from "@/lib/research/sources";
import type { SupplementKind } from "@/lib/types";

export interface SupplementInfo {
  title: string;
  summary: string;
  typicalUse: string[];
  evidenceNotes: string[];
  cautions: string[];
  /** Registry source ids backing this entry (see docs/RESEARCH_SOURCES.md). */
  sourceIds: string[];
  /**
   * Evidence topic whose graded claim applies (src/lib/research/evidence.ts).
   * Null when there is no single claim to grade.
   */
  evidenceTopic: ResearchTopic | null;
}

export const GENERAL_SUPPLEMENT_DISCLAIMER =
  "Supplements are optional. This is general information, not medical advice. Talk to a doctor or pharmacist before starting one if you have a medical condition, take medication, or are pregnant or breastfeeding.";

export const SUPPLEMENT_INFO: Record<SupplementKind, SupplementInfo> = {
  protein: {
    title: "Protein powder",
    summary:
      "A convenient food, not a requirement. What matters is your total protein across the day; powder simply makes it easier to reach when meals fall short.",
    typicalUse: [
      "One scoop, commonly about 20–30 g of protein, in water, milk, oats or yogurt.",
      "Useful when you are busy, travelling, or find it hard to hit your protein target from meals.",
      "Any time of day works; it does not need to be taken right after training.",
    ],
    evidenceNotes: [
      "Total daily protein matters far more than brand, timing or 'special' blends.",
      "Whey, casein, soy and pea proteins can all help you reach your target; choose what suits your diet and budget.",
      "Higher price or added ingredients do not mean better results.",
    ],
    cautions: [
      "Check labels for milk, soy, gluten or other allergens.",
      "Look for third-party tested products, since supplements are less tightly regulated than medicines.",
      "If you have kidney disease or have been told to limit protein, check with your doctor before increasing intake.",
    ],
    sourceIds: ["morton-2018-protein", "jager-2017-issn-protein"],
    evidenceTopic: "protein",
  },
  creatine: {
    title: "Creatine monohydrate",
    summary:
      "One of the most researched sports supplements. It can modestly support strength and high-intensity training over time, but it is optional.",
    typicalUse: [
      "Commonly 3–5 g per day, taken consistently.",
      "Timing is not essential: take it whenever it is easiest to remember.",
      "A loading phase is optional; it only reaches saturation sooner, and a steady daily dose gets there within a few weeks.",
    ],
    evidenceNotes: [
      "Creatine monohydrate has the strongest evidence; pricier forms have not been shown to work better.",
      "Some people gain a little weight early on, mostly from water stored in muscle.",
      "Effects are gradual and modest; training, sleep and nutrition still matter most.",
    ],
    cautions: [
      "Drink enough fluids through the day.",
      "If you have kidney disease, another medical condition, or take regular medication, talk to a qualified professional first.",
      "Not well studied in pregnancy or for under-18s; seek medical advice in those cases.",
      "Choose a third-party tested product.",
    ],
    sourceIds: ["kreider-2017-issn-creatine"],
    evidenceTopic: "creatine",
  },
  electrolytes: {
    title: "Electrolytes",
    summary:
      "Sodium, potassium and related minerals lost in sweat. How much you need depends on how much you sweat, how long you exercise, the heat, and what you eat.",
    typicalUse: [
      "Most people doing typical gym sessions of an hour or less don't need them; water and normal meals are usually enough.",
      "They can help in long sessions (roughly 90 minutes or more), hot or humid conditions, or if you sweat heavily.",
      "Follow the product's label rather than doubling up.",
    ],
    evidenceNotes: [
      "Needs vary a lot between people: sweat rate and saltiness differ widely.",
      "A regular meal with some salt replaces sodium for most everyday training.",
      "Sports drinks also add sugar, which can be useful in long sessions but is unnecessary otherwise.",
    ],
    cautions: [
      "If you have high blood pressure, heart or kidney conditions, or are on a low-sodium diet, ask your doctor first.",
      "Drinking very large amounts of plain water during long events without replacing sodium can be harmful; aim to drink to thirst.",
      "Seek medical help for dizziness, confusion or cramping that does not settle with rest.",
    ],
    sourceIds: ["acsm-2007-fluid"],
    evidenceTopic: "electrolytes",
  },
  caffeine: {
    title: "Caffeine",
    summary:
      "A stimulant found in coffee, tea, energy drinks and pre-workouts. It can modestly help some people train, but it is optional and how well you tolerate it varies a lot.",
    typicalUse: [
      "Health Canada advises healthy adults to limit caffeine to 400 mg a day from all sources (roughly three 8 oz cups of brewed coffee).",
      "Less is advised in pregnancy, while trying to conceive or when breastfeeding (up to 300 mg a day), and for children and teens, whose limit is based on body weight (about 2.5 mg per kg per day).",
      "If you use it for training, a cup of coffee or tea beforehand is often enough; count pre-workouts, energy drinks and gels towards your daily total.",
    ],
    evidenceNotes: [
      "It may modestly improve endurance performance and, for some people, some measures of strength and power.",
      "Responses vary between people; more is not better, and higher doses mainly increase side effects.",
      "Regular use builds some tolerance; caffeine does not replace sleep, food or a sensible training plan.",
    ],
    cautions: [
      "Caffeine late in the day can disrupt sleep, which matters more for recovery than any pre-workout. Many people avoid it for at least 6 hours before bed.",
      "It can cause jitteriness, anxiety, a racing heart, stomach upset or headaches; cut back if you notice these.",
      "Talk to a doctor or pharmacist first if you have a heart condition, high blood pressure, anxiety, or take medication, since caffeine can interact with some medicines.",
      "Check labels: pre-workouts and energy drinks can contain a lot of caffeine per serving. Don't combine several sources or take more than labelled.",
    ],
    sourceIds: ["health-canada-caffeine", "guest-2021-issn-caffeine"],
    evidenceTopic: "caffeine",
  },
  vitamin_mineral: {
    title: "Vitamins & minerals",
    summary:
      "Multivitamins and single vitamins or minerals. They are only useful to correct a shortfall or for specific groups as advised by a health professional; a varied diet comes first.",
    typicalUse: [
      "Food first: most people get what they need from a varied diet with vegetables, fruit, whole grains and protein foods.",
      "Some groups may benefit from a specific supplement, for example during pregnancy, on a vegan diet (vitamin B12), or with a diagnosed deficiency.",
      "Vitamin D is a common consideration in Canada in winter because there is little sunlight; talk to your doctor, pharmacist or a registered dietitian about whether you need it and how much.",
    ],
    evidenceNotes: [
      "Taking vitamins or minerals you are not short of has not been shown to improve strength, muscle gain or performance.",
      "A blood test, ordered by your healthcare provider, is the reliable way to know if you are low in something like iron or vitamin D.",
      "In Canada, licensed natural health products carry an eight-digit NPN (Natural Product Number) on the label, which shows Health Canada has reviewed them.",
    ],
    cautions: [
      "More is not better: the fat-soluble vitamins (A, D, E and K) can build up in the body and cause harm in excess.",
      "Too much iron can be harmful, and iron supplements are a serious poisoning risk for young children; don't take iron unless advised to, and store supplements out of reach.",
      "Check the combined amount if you take more than one product, and follow the label.",
      "Talk to a healthcare provider before starting if you are pregnant, take medication, or have a medical condition.",
    ],
    sourceIds: [
      "health-canada-supplement-advice",
      "health-canada-vitamin-d",
      "nih-ods-vitamin-d",
      "health-canada-npn",
    ],
    evidenceTopic: "vitamin_d",
  },
  other: {
    title: "Other supplements",
    summary:
      "Many supplements are marketed for fitness, but most have weak or mixed evidence. A balanced diet, enough sleep and consistent training matter far more.",
    typicalUse: [
      "Track anything you already take so you can see it alongside your training.",
      "Consider a supplement only for a specific, known need, ideally discussed with a doctor or registered dietitian.",
    ],
    evidenceNotes: [
      "Many products lack good-quality evidence for the claims on the label.",
      "'Proprietary blends' can hide doses and ingredients.",
      "Some products have been found to contain undeclared or banned substances.",
    ],
    cautions: [
      "Choose third-party tested products where possible.",
      "Supplements can interact with medications; check with a pharmacist or doctor.",
      "Get medical advice before taking supplements if you are pregnant, breastfeeding or under 18.",
      "Stop and seek medical advice if you notice side effects.",
    ],
    sourceIds: ["health-canada-npn"],
    evidenceTopic: null,
  },
};

/** Suggested text for the dose field when a user adds a supplement. */
export const DEFAULT_SUPPLEMENT_DOSES: Record<SupplementKind, string> = {
  protein: "1 scoop (about 20–30 g protein) when meals fall short",
  creatine: "3–5 g daily, any time",
  electrolytes: "As labelled, for long or very sweaty sessions",
  caffeine: "As labelled; stay within 400 mg a day from all sources",
  vitamin_mineral: "As advised by your healthcare provider or the label",
  other: "As labelled; check with a pharmacist or doctor",
};
