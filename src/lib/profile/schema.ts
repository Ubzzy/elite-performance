/**
 * Validation for the user's profile.
 *
 * The ranges mirror the CHECK constraints on public.profiles (where the
 * product range is narrower, e.g. weight 30–300 kg, the narrower one wins), so
 * a value that passes here is never rejected by the database. All values are
 * metric; the form converts from the user's units before validating.
 */
import { MIN_AGE } from "@/lib/consent";
import { z } from "@/lib/zod-setup";

import {
  ALLERGENS,
  DASHBOARD_MODULES,
  DEFAULT_HIDDEN_MODULES,
  DIET_PREFERENCES,
  EQUIPMENT,
  LIMITATIONS,
  MUSCLE_GROUPS,
  type Profile,
  type ProfileInput,
  type Weekday,
} from "@/lib/types";

export const LIMITS = {
  // The database allows 13 and up; the app is for adults.
  age: { min: MIN_AGE, max: 100 },
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 30, max: 300 },
  bodyFatPct: { min: 2, max: 70 },
  sessionMinutes: { min: 15, max: 180 },
  sleepHours: { min: 0, max: 24 },
  displayName: { max: 80 },
  limitationNotes: { max: 500 },
  /** Matches the cardinality check on profiles.priority_muscles. */
  priorityMuscles: { max: 4 },
} as const;

export const GOALS = [
  "fat_loss",
  "muscle_gain",
  "recomposition",
  "strength",
  "performance",
  "general_fitness",
] as const;

const unique = <T>(arr: readonly T[]) => new Set(arr).size === arr.length;

const uniqueEnumArray = <T extends readonly [string, ...string[]]>(values: T) =>
  z.array(z.enum(values)).refine(unique, { message: "Each option can only be chosen once." });

const weekday = z.literal([0, 1, 2, 3, 4, 5, 6] as const);

const nonNegative = z.number().finite().min(0);

export const nutritionOverridesSchema = z.object({
  calories: nonNegative.optional(),
  proteinG: nonNegative.optional(),
  carbsG: nonNegative.optional(),
  fatG: nonNegative.optional(),
  fiberG: nonNegative.optional(),
  waterMl: nonNegative.optional(),
});

export const profileInputSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(LIMITS.displayName.max, { message: `Keep your name under ${LIMITS.displayName.max} characters.` })
    .nullable(),
  age: z
    .number({ message: "Enter your age as a whole number." })
    .int({ message: "Enter your age as a whole number." })
    .min(LIMITS.age.min, { message: `You need to be ${LIMITS.age.min} or older to use the app.` })
    .max(LIMITS.age.max, { message: `Age must be between ${LIMITS.age.min} and ${LIMITS.age.max}.` })
    .nullable(),
  sex: z.enum(["male", "female", "unspecified"]),
  heightCm: z
    .number()
    .finite()
    .min(LIMITS.heightCm.min, { message: "Height must be between 100 and 250 cm." })
    .max(LIMITS.heightCm.max, { message: "Height must be between 100 and 250 cm." })
    .nullable(),
  weightKg: z
    .number()
    .finite()
    .min(LIMITS.weightKg.min, { message: "Weight must be between 30 and 300 kg." })
    .max(LIMITS.weightKg.max, { message: "Weight must be between 30 and 300 kg." })
    .nullable(),
  bodyFatPct: z
    .number()
    .finite()
    .min(LIMITS.bodyFatPct.min, { message: "Body fat must be between 2 and 70%." })
    .max(LIMITS.bodyFatPct.max, { message: "Body fat must be between 2 and 70%." })
    .nullable(),
  experience: z.enum(["beginner", "intermediate", "advanced"]),
  goal: z.enum(GOALS),
  trainingDays: z
    .array(weekday)
    .min(1, { message: "Pick at least one training day." })
    .refine(unique, { message: "Each day can only be chosen once." }),
  sessionMinutes: z
    .number({ message: "Enter a session length in minutes." })
    .int({ message: "Use whole minutes." })
    .min(LIMITS.sessionMinutes.min, { message: "Sessions can be 15 to 180 minutes." })
    .max(LIMITS.sessionMinutes.max, { message: "Sessions can be 15 to 180 minutes." }),
  equipment: uniqueEnumArray(EQUIPMENT),
  limitations: uniqueEnumArray(LIMITATIONS),
  limitationNotes: z
    .string()
    .trim()
    .max(LIMITS.limitationNotes.max, {
      message: `Keep the note under ${LIMITS.limitationNotes.max} characters.`,
    })
    .nullable(),
  dietPreferences: uniqueEnumArray(DIET_PREFERENCES),
  allergies: uniqueEnumArray(ALLERGENS),
  activityLevel: z.enum(["sedentary", "light", "moderate", "very_active"]),
  typicalSleepHours: z
    .number({ message: "Enter hours of sleep as a number." })
    .finite()
    .min(LIMITS.sleepHours.min, { message: "Sleep must be between 0 and 24 hours." })
    .max(LIMITS.sleepHours.max, { message: "Sleep must be between 0 and 24 hours." })
    .nullable(),
  units: z.enum(["metric", "imperial"]),
  nutritionEnabled: z.boolean(),
  nutritionOverrides: nutritionOverridesSchema,
  priorityMuscles: z
    .array(z.enum(MUSCLE_GROUPS))
    .max(LIMITS.priorityMuscles.max, {
      message: `Pick up to ${LIMITS.priorityMuscles.max} priority muscles.`,
    })
    .refine(unique, { message: "Each muscle can only be chosen once." }),
  hiddenModules: uniqueEnumArray(DASHBOARD_MODULES),
  dashboardOrder: uniqueEnumArray(DASHBOARD_MODULES),
  aiConsent: z.boolean(),
  onboardingComplete: z.boolean(),
});

// Compile-time check: the schema's output is assignable to ProfileInput and vice versa.
type SchemaOutput = z.output<typeof profileInputSchema>;
type AssertAssignable<A, B extends A> = B;
export type _SchemaMatchesProfileInput = AssertAssignable<ProfileInput, SchemaOutput>;
export type _ProfileInputMatchesSchema = AssertAssignable<z.input<typeof profileInputSchema>, ProfileInput>;

/** Sensible starting values; nothing personal is assumed. */
export function defaultProfileInput(): ProfileInput {
  return {
    displayName: null,
    age: null,
    sex: "unspecified",
    heightCm: null,
    weightKg: null,
    bodyFatPct: null,
    experience: "beginner",
    goal: "recomposition",
    trainingDays: [1, 3, 5],
    sessionMinutes: 60,
    equipment: [...EQUIPMENT],
    limitations: [],
    limitationNotes: null,
    dietPreferences: [],
    allergies: [],
    activityLevel: "moderate",
    typicalSleepHours: null,
    units: "metric",
    nutritionEnabled: true,
    nutritionOverrides: {},
    priorityMuscles: [],
    hiddenModules: [...DEFAULT_HIDDEN_MODULES],
    dashboardOrder: [],
    aiConsent: false,
    onboardingComplete: false,
  };
}

/** Strip the row metadata from a stored profile so it can be edited and saved again. */
export function profileToInput(profile: Profile): ProfileInput {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, ...input } = profile;
  return { ...defaultProfileInput(), ...input };
}

const sameSet = <T>(a: readonly T[], b: readonly T[]) => {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
};

type PlanFields = Pick<
  ProfileInput,
  "experience" | "goal" | "trainingDays" | "sessionMinutes" | "equipment" | "limitations"
> & { priorityMuscles?: ProfileInput["priorityMuscles"] };

/** True when a change would produce a different generated training plan. */
export function profileChangesAffectPlan(prev: PlanFields | null | undefined, next: PlanFields): boolean {
  if (!prev) return true;
  return (
    prev.experience !== next.experience ||
    prev.goal !== next.goal ||
    prev.sessionMinutes !== next.sessionMinutes ||
    !sameSet<Weekday>(prev.trainingDays, next.trainingDays) ||
    !sameSet(prev.equipment, next.equipment) ||
    !sameSet(prev.limitations, next.limitations) ||
    !sameSet(prev.priorityMuscles ?? [], next.priorityMuscles ?? [])
  );
}

type NutritionFields = Pick<
  ProfileInput,
  "sex" | "age" | "heightCm" | "weightKg" | "bodyFatPct" | "activityLevel" | "goal"
>;

/** True when a change would change the calculated nutrition targets. */
export function profileChangesAffectNutrition(
  prev: NutritionFields | null | undefined,
  next: NutritionFields,
): boolean {
  if (!prev) return true;
  return (
    prev.sex !== next.sex ||
    prev.age !== next.age ||
    prev.heightCm !== next.heightCm ||
    prev.weightKg !== next.weightKg ||
    prev.bodyFatPct !== next.bodyFatPct ||
    prev.activityLevel !== next.activityLevel ||
    prev.goal !== next.goal
  );
}

/** Fields edited by the profile form (onboarding steps and Settings → Profile & body). */
export const PROFILE_FORM_KEYS = [
  "displayName",
  "goal",
  "experience",
  "trainingDays",
  "sessionMinutes",
  "equipment",
  "limitations",
  "limitationNotes",
  "priorityMuscles",
  "age",
  "sex",
  "heightCm",
  "weightKg",
  "bodyFatPct",
  "activityLevel",
  "typicalSleepHours",
  "dietPreferences",
  "allergies",
] as const satisfies readonly (keyof ProfileInput)[];

export type ProfileFormKey = (typeof PROFILE_FORM_KEYS)[number];

/** Copy only the form's fields from `source` onto `base`. */
export function mergeFormFields(base: ProfileInput, source: ProfileInput): ProfileInput {
  const next: ProfileInput = { ...base };
  for (const key of PROFILE_FORM_KEYS) {
    (next as unknown as Record<string, unknown>)[key] = source[key];
  }
  return next;
}

const normalizeForCompare = (v: unknown): unknown =>
  Array.isArray(v) ? [...v].map(String).sort() : v === undefined ? null : v;

/** True when the form's fields are the same (list order doesn't matter). */
export function formFieldsEqual(a: ProfileInput, b: ProfileInput): boolean {
  return PROFILE_FORM_KEYS.every(
    (key) => JSON.stringify(normalizeForCompare(a[key])) === JSON.stringify(normalizeForCompare(b[key])),
  );
}
