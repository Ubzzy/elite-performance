/**
 * Affordable, practical meal and snack ideas, plus a deterministic suggester.
 *
 * Macros are rough estimates for a typical home-made portion (calories are
 * derived from the macros with 4/4/9 kcal per gram so they always add up).
 * Allergen and diet tags are a guide only: users should check labels, and
 * "halal" assumes halal-certified meat and products without alcohol or
 * non-halal gelatin.
 */
import type { Allergen, DietPreference, Macros, MealSlot } from "@/lib/types";

export type MealTiming = "pre_workout" | "post_workout";

export interface MealIdea {
  id: string;
  name: string;
  description: string;
  slots: MealSlot[];
  /** Estimated per serving. */
  macros: Macros;
  /** Every DietPreference this idea satisfies ("omnivore" is always included). */
  diets: DietPreference[];
  /** Allergens the idea contains as written. */
  allergens: Allergen[];
  prepMinutes: number;
  budget: "low" | "medium";
  timing: MealTiming[];
  /** Optional practical tip, e.g. a swap. */
  tip?: string;
}

type Base = "vegan" | "vegetarian" | "pescatarian" | "meat";

interface IdeaSpec {
  id: string;
  name: string;
  description: string;
  slots: MealSlot[];
  /** protein, carbs, fat, fibre in grams. */
  p: number;
  c: number;
  f: number;
  fib: number;
  base: Base;
  /** Halal-friendly (vegan/vegetarian default true; fish true; shellfish false; meat assumes certified meat). */
  halal?: boolean;
  allergens?: Allergen[];
  prep: number;
  budget?: "low" | "medium";
  timing?: MealTiming[];
  tip?: string;
}

const MEAT_HALAL_TIP = "If you eat halal, use halal-certified meat.";

function idea(s: IdeaSpec): MealIdea {
  const allergens = [...(s.allergens ?? [])].sort();
  const diets: DietPreference[] = ["omnivore"];
  if (s.base === "vegan") diets.push("vegan", "vegetarian", "pescatarian");
  if (s.base === "vegetarian") diets.push("vegetarian", "pescatarian");
  if (s.base === "pescatarian") diets.push("pescatarian");
  const halal = s.halal ?? (s.base !== "pescatarian" || !allergens.includes("shellfish"));
  if (halal) diets.push("halal");
  if (!allergens.includes("dairy")) diets.push("dairy_free");
  if (!allergens.includes("gluten")) diets.push("gluten_free");
  const tip = s.base === "meat" && halal ? [s.tip, MEAT_HALAL_TIP].filter(Boolean).join(" ") : s.tip;
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    slots: s.slots,
    macros: {
      calories: Math.round((s.p * 4 + s.c * 4 + s.f * 9) / 10) * 10,
      proteinG: s.p,
      carbsG: s.c,
      fatG: s.f,
      fiberG: s.fib,
    },
    diets,
    allergens,
    prepMinutes: s.prep,
    budget: s.budget ?? "low",
    timing: s.timing ?? [],
    ...(tip ? { tip } : {}),
  };
}

export const MEAL_IDEAS: readonly MealIdea[] = [
  // --- Breakfast -----------------------------------------------------------
  idea({
    id: "greek-yogurt-chia-berry-bowl",
    name: "Greek yogurt berry bowl",
    description: "Plain Greek yogurt topped with thawed frozen berries and a spoon of chia seeds.",
    slots: ["breakfast", "snack"],
    p: 25,
    c: 30,
    f: 9,
    fib: 7,
    base: "vegetarian",
    allergens: ["dairy"],
    prep: 3,
    timing: ["post_workout"],
    tip: "Frozen berries cost less than fresh and keep for months.",
  }),
  idea({
    id: "overnight-protein-oats",
    name: "Overnight protein oats",
    description: "Rolled oats soaked overnight in milk with Greek yogurt, then topped with sliced banana.",
    slots: ["breakfast"],
    p: 28,
    c: 70,
    f: 9,
    fib: 8,
    base: "vegetarian",
    allergens: ["dairy", "gluten"],
    prep: 5,
    timing: ["pre_workout"],
    tip: "Make three jars at once for the week. Certified gluten-free oats suit a gluten-free diet.",
  }),
  idea({
    id: "veggie-egg-scramble-toast",
    name: "Veggie egg scramble on toast",
    description: "Three eggs scrambled with spinach and peppers, served on two slices of wholegrain toast.",
    slots: ["breakfast", "lunch"],
    p: 27,
    c: 30,
    f: 16,
    fib: 6,
    base: "vegetarian",
    allergens: ["eggs", "gluten"],
    prep: 10,
  }),
  idea({
    id: "tofu-scramble-wrap",
    name: "Tofu scramble breakfast wrap",
    description: "Crumbled firm tofu fried with peppers and salsa, wrapped in a whole-wheat tortilla.",
    slots: ["breakfast", "lunch"],
    p: 28,
    c: 35,
    f: 15,
    fib: 7,
    base: "vegan",
    allergens: ["soy", "gluten"],
    prep: 12,
    tip: "A pinch of turmeric gives the tofu colour; use a corn tortilla for gluten-free.",
  }),
  idea({
    id: "cottage-cheese-pineapple",
    name: "Cottage cheese with pineapple",
    description: "A bowl of cottage cheese with canned pineapple chunks (drained).",
    slots: ["breakfast", "snack"],
    p: 28,
    c: 22,
    f: 5,
    fib: 1,
    base: "vegetarian",
    allergens: ["dairy"],
    prep: 2,
    timing: ["post_workout"],
  }),
  idea({
    id: "peanut-banana-oatmeal",
    name: "Peanut butter banana oatmeal",
    description:
      "Oats cooked in soy milk, stirred with a tablespoon of peanut butter and topped with banana.",
    slots: ["breakfast"],
    p: 18,
    c: 75,
    f: 14,
    fib: 9,
    base: "vegan",
    allergens: ["peanuts", "soy", "gluten"],
    prep: 6,
    timing: ["pre_workout"],
  }),
  idea({
    id: "smoked-salmon-bagel",
    name: "Smoked salmon bagel",
    description: "A wholegrain bagel with light cream cheese, smoked salmon, cucumber and lemon.",
    slots: ["breakfast", "lunch"],
    p: 25,
    c: 50,
    f: 10,
    fib: 3,
    base: "pescatarian",
    allergens: ["fish", "gluten", "dairy"],
    prep: 5,
    budget: "medium",
  }),
  idea({
    id: "cottage-cheese-oat-pancakes",
    name: "Blender oat pancakes",
    description: "Oats, eggs, banana and cottage cheese blended into a batter and cooked as small pancakes.",
    slots: ["breakfast"],
    p: 30,
    c: 45,
    f: 10,
    fib: 5,
    base: "vegetarian",
    allergens: ["eggs", "dairy", "gluten"],
    prep: 15,
  }),
  idea({
    id: "chia-soy-pudding",
    name: "Berry chia pudding",
    description: "Chia seeds set overnight in soy milk, topped with berries.",
    slots: ["breakfast", "snack"],
    p: 15,
    c: 30,
    f: 15,
    fib: 14,
    base: "vegan",
    allergens: ["soy"],
    prep: 5,
  }),

  // --- Lunch & dinner ------------------------------------------------------
  idea({
    id: "chicken-rice-veg-bowl",
    name: "Chicken, rice and veg bowl",
    description:
      "Seasoned chicken breast with rice and a big handful of frozen mixed vegetables, finished with olive oil.",
    slots: ["lunch", "dinner"],
    p: 45,
    c: 55,
    f: 10,
    fib: 5,
    base: "meat",
    prep: 25,
    timing: ["post_workout"],
    tip: "Cook a tray of chicken and a pot of rice on Sunday for several lunches.",
  }),
  idea({
    id: "black-bean-lentil-chili",
    name: "Black bean and lentil chili",
    description: "A big-batch chili of black beans, lentils, canned tomatoes, peppers and spices.",
    slots: ["lunch", "dinner"],
    p: 24,
    c: 70,
    f: 8,
    fib: 22,
    base: "vegan",
    prep: 30,
    tip: "Freezes well in portions.",
  }),
  idea({
    id: "lean-beef-bean-chili",
    name: "Lean beef chili",
    description: "Lean ground beef simmered with kidney beans, tomatoes, onion and chili spices.",
    slots: ["lunch", "dinner"],
    p: 38,
    c: 40,
    f: 14,
    fib: 12,
    base: "meat",
    prep: 30,
  }),
  idea({
    id: "tuna-pasta-salad",
    name: "Tuna pasta salad",
    description: "Whole-wheat pasta with canned tuna, peas, sweetcorn and a little light mayonnaise.",
    slots: ["lunch", "dinner"],
    p: 35,
    c: 60,
    f: 12,
    fib: 7,
    base: "pescatarian",
    allergens: ["fish", "gluten", "eggs"],
    prep: 15,
  }),
  idea({
    id: "red-lentil-dal-rice",
    name: "Red lentil dal with rice",
    description: "Red lentils simmered with onion, garlic, spices and spinach, served over rice.",
    slots: ["lunch", "dinner"],
    p: 22,
    c: 85,
    f: 8,
    fib: 16,
    base: "vegan",
    prep: 30,
  }),
  idea({
    id: "smashed-chickpea-wrap",
    name: "Smashed chickpea salad wrap",
    description: "Chickpeas mashed with lemon, mustard and chopped veg, rolled in a whole-wheat wrap.",
    slots: ["lunch"],
    p: 18,
    c: 60,
    f: 14,
    fib: 14,
    base: "vegan",
    allergens: ["gluten"],
    prep: 10,
  }),
  idea({
    id: "salmon-potatoes-greens",
    name: "Baked salmon, potatoes and green beans",
    description: "An oven-baked salmon fillet with roast potatoes and green beans.",
    slots: ["dinner"],
    p: 35,
    c: 40,
    f: 18,
    fib: 6,
    base: "pescatarian",
    allergens: ["fish"],
    prep: 25,
    budget: "medium",
    tip: "Frozen salmon fillets are usually cheaper than fresh.",
  }),
  idea({
    id: "sheet-pan-chicken-thighs",
    name: "Sheet-pan chicken thighs and veg",
    description: "Skinless chicken thighs roasted on one tray with potatoes and broccoli.",
    slots: ["dinner"],
    p: 40,
    c: 45,
    f: 15,
    fib: 7,
    base: "meat",
    prep: 35,
  }),
  idea({
    id: "veggie-egg-fried-rice",
    name: "Veggie egg fried rice",
    description: "Day-old rice stir-fried with eggs, frozen peas and carrots, and a splash of soy sauce.",
    slots: ["lunch", "dinner"],
    p: 24,
    c: 70,
    f: 15,
    fib: 5,
    base: "vegetarian",
    allergens: ["eggs", "soy", "gluten"],
    prep: 15,
    tip: "Tamari is a gluten-free swap for soy sauce.",
  }),
  idea({
    id: "tofu-veg-noodle-stir-fry",
    name: "Tofu and vegetable noodle stir-fry",
    description: "Pan-fried firm tofu with rice noodles, frozen stir-fry vegetables and soy sauce.",
    slots: ["lunch", "dinner"],
    p: 28,
    c: 70,
    f: 14,
    fib: 6,
    base: "vegan",
    allergens: ["soy", "gluten"],
    prep: 20,
    timing: ["post_workout"],
  }),
  idea({
    id: "bean-cheese-quesadilla",
    name: "Black bean and cheese quesadilla",
    description:
      "Whole-wheat tortilla filled with mashed black beans, grated cheese and salsa, crisped in a pan.",
    slots: ["lunch", "dinner"],
    p: 28,
    c: 55,
    f: 16,
    fib: 12,
    base: "vegetarian",
    allergens: ["dairy", "gluten"],
    prep: 10,
  }),
  idea({
    id: "garlic-shrimp-rice-bowl",
    name: "Garlic shrimp rice bowl",
    description: "Frozen shrimp sautéed with garlic, served with rice and stir-fried vegetables.",
    slots: ["lunch", "dinner"],
    p: 32,
    c: 55,
    f: 8,
    fib: 4,
    base: "pescatarian",
    halal: false,
    allergens: ["shellfish"],
    prep: 15,
    budget: "medium",
  }),
  idea({
    id: "chicken-salad-sandwich",
    name: "Sliced chicken sandwich",
    description: "Wholegrain bread with sliced cooked chicken, lettuce, tomato and mustard.",
    slots: ["lunch"],
    p: 30,
    c: 40,
    f: 8,
    fib: 6,
    base: "meat",
    allergens: ["gluten"],
    prep: 5,
  }),
  idea({
    id: "beef-broccoli-rice",
    name: "Beef and broccoli rice bowl",
    description: "Thin strips of lean beef stir-fried with broccoli, garlic and ginger over rice.",
    slots: ["dinner"],
    p: 38,
    c: 55,
    f: 15,
    fib: 5,
    base: "meat",
    prep: 20,
    budget: "medium",
  }),
  idea({
    id: "sardines-on-toast",
    name: "Sardines on toast",
    description: "Canned sardines with lemon and black pepper on wholegrain toast, with a side of tomatoes.",
    slots: ["breakfast", "lunch"],
    p: 25,
    c: 30,
    f: 14,
    fib: 5,
    base: "pescatarian",
    allergens: ["fish", "gluten"],
    prep: 5,
  }),
  idea({
    id: "lentil-pasta-marinara",
    name: "Lentil pasta marinara",
    description: "Red lentil or chickpea pasta with tomato sauce and sautéed vegetables.",
    slots: ["lunch", "dinner"],
    p: 26,
    c: 70,
    f: 9,
    fib: 14,
    base: "vegan",
    prep: 15,
    budget: "medium",
  }),
  idea({
    id: "loaded-baked-potato",
    name: "Loaded baked potato",
    description: "A microwaved baked potato topped with baked beans and cottage cheese.",
    slots: ["lunch", "dinner"],
    p: 30,
    c: 70,
    f: 4,
    fib: 13,
    base: "vegetarian",
    allergens: ["dairy"],
    prep: 10,
  }),
  idea({
    id: "chicken-veggie-wrap",
    name: "Chicken and veggie wrap",
    description: "Leftover chicken, shredded lettuce, peppers and salsa in a whole-wheat wrap.",
    slots: ["lunch"],
    p: 35,
    c: 40,
    f: 12,
    fib: 5,
    base: "meat",
    allergens: ["gluten"],
    prep: 10,
  }),
  idea({
    id: "quinoa-black-bean-salad",
    name: "Quinoa black bean salad",
    description: "Quinoa with black beans, sweetcorn, salsa, lime and a little avocado.",
    slots: ["lunch"],
    p: 18,
    c: 65,
    f: 14,
    fib: 16,
    base: "vegan",
    prep: 20,
    budget: "medium",
  }),

  // --- Snacks & workout-friendly items -----------------------------------
  idea({
    id: "rice-cakes-banana-jam",
    name: "Rice cakes with banana and jam",
    description: "Two rice cakes with jam and a banana: quick, easy-to-digest carbohydrate.",
    slots: ["snack"],
    p: 3,
    c: 50,
    f: 1,
    fib: 3,
    base: "vegan",
    prep: 2,
    timing: ["pre_workout"],
  }),
  idea({
    id: "yogurt-banana-smoothie",
    name: "Yogurt banana smoothie",
    description: "Greek yogurt, milk and a banana blended until smooth.",
    slots: ["breakfast", "snack"],
    p: 30,
    c: 50,
    f: 7,
    fib: 3,
    base: "vegetarian",
    allergens: ["dairy"],
    prep: 3,
    timing: ["post_workout"],
  }),
  idea({
    id: "soy-berry-smoothie",
    name: "Soy milk berry smoothie",
    description: "Soy milk blended with frozen berries, banana and chia seeds.",
    slots: ["breakfast", "snack"],
    p: 12,
    c: 50,
    f: 8,
    fib: 9,
    base: "vegan",
    allergens: ["soy"],
    prep: 3,
    timing: ["pre_workout", "post_workout"],
  }),
  idea({
    id: "boiled-eggs-apple",
    name: "Boiled eggs and an apple",
    description: "Two hard-boiled eggs with an apple; boil a batch for the week.",
    slots: ["snack"],
    p: 13,
    c: 25,
    f: 10,
    fib: 4,
    base: "vegetarian",
    allergens: ["eggs"],
    prep: 2,
  }),
  idea({
    id: "crispy-roasted-chickpeas",
    name: "Crispy roasted chickpeas",
    description: "Canned chickpeas, dried well, tossed with spices and roasted until crunchy.",
    slots: ["snack"],
    p: 11,
    c: 35,
    f: 6,
    fib: 10,
    base: "vegan",
    prep: 30,
  }),
  idea({
    id: "salted-edamame",
    name: "Salted edamame",
    description: "A cup of shelled frozen edamame, microwaved and lightly salted.",
    slots: ["snack"],
    p: 18,
    c: 14,
    f: 8,
    fib: 8,
    base: "vegan",
    allergens: ["soy"],
    prep: 5,
  }),
  idea({
    id: "hummus-veg-pita",
    name: "Hummus, veg sticks and pita",
    description: "Hummus with carrot and cucumber sticks and a small whole-wheat pita.",
    slots: ["snack", "lunch"],
    p: 9,
    c: 40,
    f: 10,
    fib: 8,
    base: "vegan",
    allergens: ["gluten"],
    prep: 5,
  }),
  idea({
    id: "almonds-raisins",
    name: "Almonds and raisins",
    description: "A small handful of almonds with raisins; easy to keep in a bag.",
    slots: ["snack"],
    p: 8,
    c: 20,
    f: 18,
    fib: 4,
    base: "vegan",
    allergens: ["nuts"],
    prep: 1,
    budget: "medium",
  }),
  idea({
    id: "chocolate-milk",
    name: "Glass of chocolate milk",
    description: "About 500 ml of low-fat chocolate milk: carbohydrate, protein and fluid in one.",
    slots: ["snack"],
    p: 16,
    c: 52,
    f: 5,
    fib: 1,
    base: "vegetarian",
    allergens: ["dairy"],
    prep: 1,
    timing: ["post_workout"],
  }),
  idea({
    id: "tuna-rice-crackers",
    name: "Tuna with rice crackers",
    description: "A can of tuna mixed with lemon and pepper, scooped onto rice crackers.",
    slots: ["snack", "lunch"],
    p: 27,
    c: 25,
    f: 3,
    fib: 1,
    base: "pescatarian",
    allergens: ["fish"],
    prep: 3,
  }),
];

export interface SuggestMealsInput {
  dietPreferences: readonly DietPreference[];
  allergies: readonly Allergen[];
  slot?: MealSlot;
  /** What is left of today's targets. Negative calories/protein are treated as 0. */
  remaining?: Macros;
  /** Defaults to 5. */
  limit?: number;
  timing?: MealTiming;
}

/** True when the idea satisfies every selected preference ("omnivore" imposes nothing). */
export function fitsDiet(meal: MealIdea, prefs: readonly DietPreference[]): boolean {
  return prefs.every((p) => p === "omnivore" || meal.diets.includes(p));
}

export function containsAllergen(meal: MealIdea, allergies: readonly Allergen[]): boolean {
  return meal.allergens.some((a) => allergies.includes(a));
}

/**
 * Ranking score (higher is better):
 * - protein density: grams of protein per 100 kcal × 10 (≈ 5–100);
 * - with `remaining`: −1 per 5 kcal above the remaining calories, and
 *   +0.5 per gram of protein that counts toward the remaining protein.
 * Rounded to 3 decimals so floating-point noise never changes the order.
 */
export function scoreMeal(meal: MealIdea, remaining?: Macros): number {
  const { calories, proteinG } = meal.macros;
  let score = calories > 0 ? (proteinG / calories) * 1000 : 0;
  if (remaining) {
    const remCal = Number.isFinite(remaining.calories) ? Math.max(0, remaining.calories) : Infinity;
    const remPro = Number.isFinite(remaining.proteinG) ? Math.max(0, remaining.proteinG) : 0;
    score -= Math.max(0, calories - remCal) / 5;
    score += Math.min(proteinG, remPro) / 2;
  }
  return Math.round(score * 1000) / 1000;
}

/**
 * Suggest meal ideas: drops anything containing a listed allergen or failing
 * any selected diet preference, optionally filters by slot and timing, then
 * ranks by `scoreMeal` with ties broken by id. Deterministic.
 */
export function suggestMeals(input: SuggestMealsInput): MealIdea[] {
  const { dietPreferences, allergies, slot, remaining, timing } = input;
  const limit = Math.max(0, Math.floor(input.limit ?? 5));
  return MEAL_IDEAS.filter(
    (m) =>
      !containsAllergen(m, allergies) &&
      fitsDiet(m, dietPreferences) &&
      (!slot || m.slots.includes(slot)) &&
      (!timing || m.timing.includes(timing)),
  )
    .map((m) => ({ m, s: scoreMeal(m, remaining) }))
    .sort((a, b) => b.s - a.s || (a.m.id < b.m.id ? -1 : a.m.id > b.m.id ? 1 : 0))
    .slice(0, limit)
    .map(({ m }) => m);
}

/** Practical, non-prescriptive guidance around training. */
export const WORKOUT_NUTRITION_GUIDANCE: { pre: string[]; post: string[]; general: string[] } = {
  pre: [
    "A normal meal 2–3 hours before training is plenty for most people; nothing special is required.",
    "If you train within an hour of eating, keep it small and easy to digest, such as a banana, rice cakes or a smoothie.",
    "Large, very fatty or very high-fibre meals right before training can feel heavy. Notice what works for you.",
    "Training first thing without eating is fine for many people; a small carbohydrate snack may help longer or harder sessions.",
  ],
  post: [
    "Aim for a meal or snack with a good source of protein (very roughly 20–40 g) within a few hours after training.",
    "Add carbohydrate, such as rice, potatoes, fruit or bread, especially after long or hard sessions or if you train again soon.",
    "There is no need to rush: total protein and calories across the day matter more than an exact post-workout window.",
    "Rehydrate with water over the next few hours; a meal with some salt usually covers sodium after typical sessions.",
  ],
  general: [
    "Spread protein over 3–5 meals or snacks across the day rather than in one large serving.",
    "Build most meals around a protein source, a carbohydrate, vegetables or fruit, and a little fat.",
    "Batch-cooking a few staples, like rice, chicken, lentils or chili, makes the rest of the week quicker.",
    "Frozen vegetables, canned beans and fish, eggs, oats and rice are inexpensive and keep well.",
    "Food comes first. Supplements are optional conveniences, not requirements.",
    "These are general ideas, not medical advice. If you have a health condition, are pregnant or have a history of disordered eating, talk to a doctor or registered dietitian.",
  ],
};
