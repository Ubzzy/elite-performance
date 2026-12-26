/**
 * Plain-language, evidence-informed supplement information. This is general
 * education, not medical advice, and the app never recommends a supplement a
 * user hasn't chosen to track. Food comes first.
 */
import type { SupplementKind } from "@/lib/types";

export interface SupplementInfo {
  title: string;
  summary: string;
  typicalUse: string[];
  evidenceNotes: string[];
  cautions: string[];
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
  },
};

/** Suggested text for the dose field when a user adds a supplement. */
export const DEFAULT_SUPPLEMENT_DOSES: Record<SupplementKind, string> = {
  protein: "1 scoop (about 20–30 g protein) when meals fall short",
  creatine: "3–5 g daily, any time",
  electrolytes: "As labelled, for long or very sweaty sessions",
  other: "As labelled; check with a pharmacist or doctor",
};
