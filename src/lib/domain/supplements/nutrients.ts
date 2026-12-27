/**
 * One card per common vitamin or mineral, shown under "Vitamins & minerals".
 * Every figure comes from the Health Canada and NIH Office of Dietary
 * Supplements pages in the research registry (src/lib/research/sources.ts),
 * and no amount goes beyond what those pages state. Daily needs and upper
 * limits are totals from food and supplements together, for adults 19–50,
 * not a suggested dose. Food comes first, and every card is optional.
 */
import type { EvidenceGrade } from "@/lib/research/evidence";

export type NutrientId =
  "vitamin_d" | "vitamin_b12" | "iron" | "magnesium" | "zinc" | "calcium" | "iodine" | "multivitamin";

export interface NutrientInfo {
  id: NutrientId;
  title: string;
  /** What it does in the body, in one sentence. */
  purpose: string;
  /** The exact claim that is graded, and its grade (this project's own judgement). */
  claim: string;
  grade: EvidenceGrade;
  /** What a supplement can realistically do, and for whom. */
  benefit: string;
  /** Daily need, upper limit and how people use it, as the sources state, for adults 19–50. */
  usage: string[];
  /** What changes from age 51, from Health Canada's tables; absent where the card has no age-based values. */
  from51?: string;
  /** Who should be careful: upper limits, medicine interactions, pregnancy, conditions. */
  careful: string[];
  /** What is specific to Canada. */
  canada: string;
  sourceIds: string[];
}

/** Shown once above the cards. */
export const NUTRIENT_AGE_NOTE =
  "Daily needs and upper limits are for adults 19 to 50 and count food and supplements together. They are not a suggested dose. Where they change from age 51, the card says so.";

export const NUTRIENT_OPTIONAL_NOTE =
  "Optional. Most people get enough from a varied diet, and a blood test ordered by your healthcare provider is the reliable way to know if you are low.";

export const NUTRIENTS: readonly NutrientInfo[] = [
  {
    id: "vitamin_d",
    title: "Vitamin D",
    purpose: "Helps your body absorb calcium and keep bones strong.",
    claim: "Vitamin D supplements improve muscle strength.",
    grade: "conflicting",
    benefit:
      "Useful for keeping a steady supply when sunlight is low; trials on muscle strength have had inconsistent results, so don't expect it to make you stronger.",
    usage: [
      "Daily need: 600 IU (15 µg) for adults up to 70.",
      "Upper limit: 4,000 IU (100 µg) a day from all sources.",
    ],
    from51: "From age 71 the daily need is 800 IU (20 µg); the upper limit stays 4,000 IU.",
    careful: [
      "Too much, almost always from supplements, raises blood calcium and can cause nausea, weakness, kidney stones and, in extreme cases, kidney failure.",
      "Can interact with orlistat, statins, steroid medicines like prednisone and thiazide diuretics; ask a pharmacist if you take any of these.",
    ],
    canada:
      "Health Canada advises a daily source of vitamin D: foods with vitamin D every day or a 400 IU (10 µg) supplement for ages 2 to 50, and a daily 400 IU supplement from age 51, because sunlight here is often too weak.",
    sourceIds: [
      "health-canada-vitamin-d",
      "health-canada-supplement-advice",
      "health-canada-dri-vitamins",
      "nih-ods-vitamin-d",
    ],
  },
  {
    id: "vitamin_b12",
    title: "Vitamin B12",
    purpose: "Needed for healthy red blood cells, nerves and making DNA.",
    claim: "B12 supplements improve energy or endurance in people who already get enough.",
    grade: "limited",
    benefit:
      "Important on a vegan diet and for some older adults or people with gut conditions; it does not boost energy or performance if you are not low.",
    usage: [
      "Daily need: 2.4 µg (2.6 µg in pregnancy, 2.8 µg when breastfeeding).",
      "No upper limit has been set, because B12 has a low risk of harm.",
      "Vegans can get it from fortified foods or a supplement.",
    ],
    from51:
      "Over 50, Health Canada advises getting B12 mainly from fortified foods or a supplement, because 10 to 30% of older people absorb the B12 in food poorly. The daily need stays 2.4 µg.",
    careful: [
      "Long-term acid-reducing medicines (such as omeprazole) and metformin can lower B12; ask your doctor whether to check it.",
      "Vegans who are pregnant or breastfeeding should make sure they get enough, since the baby depends on it.",
    ],
    canada: "Canada's reference values match: 2.4 µg a day for adults, with no upper limit.",
    sourceIds: ["nih-ods-vitamin-b12", "health-canada-dri-vitamins"],
  },
  {
    id: "iron",
    title: "Iron",
    purpose: "Carries oxygen in your blood and to your muscles.",
    claim: "Low iron (anaemia) can hold back exercise performance.",
    grade: "limited",
    benefit:
      "Correcting a diagnosed deficiency can help; there is no good evidence that extra iron helps if your levels are normal. Only take iron if a blood test and your healthcare provider say you need it.",
    usage: [
      "Daily need: 8 mg for men and 18 mg for women aged 19 to 50, 27 mg in pregnancy. Vegetarians need about 1.8 times as much because plant iron is absorbed less well.",
      "Upper limit: 45 mg a day from all sources.",
      "A ferritin blood test shows low iron stores earlier than the usual haemoglobin test.",
    ],
    from51: "From age 51 women need 8 mg, the same as men (after menopause); the upper limit stays 45 mg.",
    careful: [
      "Don't take iron without a test: too much is harmful, and people with haemochromatosis should avoid it.",
      "Iron pills are a leading cause of fatal poisoning in children under 6. Keep them locked away.",
      "Iron can weaken levodopa and thyroid medicine (levothyroxine); acid-reducing medicines can lower how much you absorb.",
      "Pregnant people need more, and screening for anaemia in pregnancy is recommended.",
    ],
    canada:
      "Canada's reference values are the same: 8 mg for men, 18 mg for women, 27 mg in pregnancy, and a 45 mg upper limit.",
    sourceIds: ["nih-ods-iron", "health-canada-dri-elements"],
  },
  {
    id: "magnesium",
    title: "Magnesium",
    purpose: "Helps muscles and nerves work, and supports blood sugar and blood pressure control.",
    claim: "Magnesium supplements improve exercise performance, sleep or muscle cramps.",
    grade: "insufficient",
    benefit:
      "Can help people who are low, for example with gut conditions, type 2 diabetes or heavy drinking; the sources checked don't support it for performance, sleep or cramps.",
    usage: [
      "Daily need: 400 to 420 mg for men and 310 to 320 mg for women.",
      "Upper limit: 350 mg a day from supplements and medicines only; magnesium in food doesn't count towards it.",
    ],
    from51: "From age 51: 420 mg for men and 320 mg for women; the 350 mg supplement limit stays.",
    careful: [
      "High supplement doses often cause diarrhoea, nausea and stomach cramps.",
      "If you have kidney disease, ask your doctor first: weak kidneys can't clear extra magnesium.",
      "Can interact with bisphosphonates (like alendronate), some antibiotics (tetracyclines, ciprofloxacin) and some diuretics.",
    ],
    canada:
      "Health Canada's tables give the same values and note that the 350 mg upper limit covers supplements, not food and water.",
    sourceIds: ["nih-ods-magnesium", "health-canada-dri-elements"],
  },
  {
    id: "zinc",
    title: "Zinc",
    purpose: "Supports the immune system, wound healing, growth and taste.",
    claim: "Zinc lozenges started early shorten a cold.",
    grade: "limited",
    benefit:
      "Lozenges started early may shorten a cold by about 2 days but don't prevent colds, and the evidence is weak. No benefit for training is shown.",
    usage: [
      "Daily need: 11 mg for men and 8 mg for women (11 mg in pregnancy).",
      "Upper limit: 40 mg a day from all sources.",
    ],
    from51: "From age 51 the values don't change.",
    careful: [
      "50 mg or more a day for weeks can cause low copper, weaker immunity and lower HDL (good) cholesterol.",
      "Can interact with some antibiotics (quinolones, tetracyclines) and penicillamine; thiazide diuretics lower zinc.",
      "Vegetarians and vegans, and people with gut conditions, are more likely to be low.",
    ],
    canada: "Canada's reference values are the same, with a 40 mg upper limit.",
    sourceIds: ["nih-ods-zinc", "health-canada-dri-elements"],
  },
  {
    id: "calcium",
    title: "Calcium",
    purpose: "Builds bones and teeth, and helps muscles, nerves and blood clotting.",
    claim: "Calcium supplements (with vitamin D) prevent fractures in healthy adults.",
    grade: "conflicting",
    benefit:
      "Mainly useful if you eat little dairy or fortified foods; for healthy adults the evidence that it prevents fractures is mixed.",
    usage: [
      "Daily need: 1,000 mg for ages 19 to 50, including pregnancy.",
      "Upper limit: 2,500 mg a day from all sources.",
      "Supplements absorb best at 500 mg or less at a time; calcium carbonate works best with a meal.",
    ],
    from51: "From age 51 women need 1,200 mg (men from age 71), and the upper limit drops to 2,000 mg.",
    careful: [
      "Can interfere with thyroid medicine (levothyroxine), some antibiotics (quinolones), lithium and the HIV medicine dolutegravir; space them apart as your pharmacist advises.",
      "Large supplement amounts have been linked with kidney stones in some studies; stay under the upper limit.",
    ],
    canada:
      "Canada's reference values are the same: 1,000 mg a day for adults 19 to 50, with a 2,500 mg upper limit.",
    sourceIds: ["nih-ods-calcium", "health-canada-dri-elements"],
  },
  {
    id: "iodine",
    title: "Iodine",
    purpose: "Needed to make thyroid hormones, which control metabolism, and for a baby's brain development.",
    claim: "An iodine supplement helps people who are not at risk of low intake.",
    grade: "insufficient",
    benefit:
      "Matters most in pregnancy and on diets low in iodized salt, dairy, seafood and eggs; for others, iodized salt and food usually cover it.",
    usage: [
      "Daily need: 150 µg (220 µg in pregnancy, 290 µg when breastfeeding).",
      "Upper limit: 1,100 µg a day from all sources.",
    ],
    from51: "From age 51 the values don't change.",
    careful: [
      "Too much can cause thyroid problems; people with autoimmune thyroid disease can react to amounts safe for others.",
      "Seaweed and kelp supplements vary hugely in iodine, so the dose is hard to know.",
      "Can interact with methimazole, ACE inhibitors (like lisinopril) and potassium-sparing diuretics.",
      "If you are pregnant or planning to be, ask your healthcare provider about iodine.",
    ],
    canada:
      "Table salt sold in Canada must contain iodine; Canada's reference values match (150 µg, upper limit 1,100 µg).",
    sourceIds: ["nih-ods-iodine", "health-canada-fortified-food", "health-canada-dri-elements"],
  },
  {
    id: "multivitamin",
    title: "Multivitamin",
    purpose: "Several vitamins and minerals in one product; what's in them varies a lot.",
    claim: "A multivitamin prevents chronic disease in healthy adults.",
    grade: "insufficient",
    benefit:
      "Can fill gaps for people with restricted diets or absorption problems, and is recommended for anyone who could become pregnant; there isn't enough evidence that it prevents disease or helps training.",
    usage: [
      "Check that combined products and fortified foods don't push any nutrient over its upper limit.",
      "Men and postmenopausal women should avoid full-iron products unless a doctor finds a deficiency.",
    ],
    careful: [
      "Smokers should avoid products high in beta-carotene or vitamin A.",
      "In pregnancy, too much preformed vitamin A can harm the baby; ask your healthcare provider which product to use.",
      "Vitamin K in multivitamins can weaken warfarin.",
    ],
    canada:
      "Health Canada says supplements are generally not needed with a varied diet, but advises anyone who could become pregnant to take a daily multivitamin with 400 µg (0.4 mg) of folic acid. Licensed products show an eight-digit NPN on the label.",
    sourceIds: ["nih-ods-multivitamin", "health-canada-supplement-advice", "health-canada-npn"],
  },
];
