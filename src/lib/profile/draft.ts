/**
 * The profile form's working state.
 *
 * Numbers the user types (age, height, weight, body fat, sleep, a custom
 * session length) are kept as text in the user's chosen units until the form
 * is submitted, so typing "17" on the way to "176 lb" never gets rounded or
 * converted mid-keystroke. `resolveDraft` parses the text, converts to metric
 * and validates the whole profile with the zod schema.
 */
import { fromCm, fromKg, roundTo, toCm, toKg } from "@/lib/domain/units";
import type { ProfileInput, UnitSystem } from "@/lib/types";

import { SESSION_PRESETS } from "./options";
import { LIMITS, profileInputSchema } from "./schema";

export interface DraftText {
  displayName: string;
  limitationNotes: string;
  age: string;
  /** Metric height. */
  heightCm: string;
  /** Imperial height, feet part. */
  heightFt: string;
  /** Imperial height, inches part. */
  heightIn: string;
  /** Weight in the draft's units. */
  weight: string;
  bodyFat: string;
  sleep: string;
  /** Custom session length in minutes (used when customSession is true). */
  sessionMinutes: string;
}

export interface ProfileDraft {
  input: ProfileInput;
  text: DraftText;
  customSession: boolean;
}

/** Field keys that can carry a validation message. */
export type DraftField =
  | "displayName"
  | "goal"
  | "experience"
  | "trainingDays"
  | "sessionMinutes"
  | "equipment"
  | "limitations"
  | "limitationNotes"
  | "priorityMuscles"
  | "age"
  | "sex"
  | "height"
  | "weight"
  | "bodyFat"
  | "activityLevel"
  | "sleep"
  | "dietPreferences"
  | "allergies"
  | "form";

export type DraftErrors = Partial<Record<DraftField, string>>;

export type ResolveResult = { ok: true; input: ProfileInput } | { ok: false; errors: DraftErrors };

const str = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "" : String(n));

function heightText(
  cm: number | null,
  units: UnitSystem,
): Pick<DraftText, "heightCm" | "heightFt" | "heightIn"> {
  if (cm == null) return { heightCm: "", heightFt: "", heightIn: "" };
  if (units === "metric") return { heightCm: str(roundTo(cm, 1)), heightFt: "", heightIn: "" };
  const totalIn = Math.round(fromCm(cm, "imperial"));
  return { heightCm: "", heightFt: String(Math.floor(totalIn / 12)), heightIn: String(totalIn % 12) };
}

export function draftFromInput(input: ProfileInput): ProfileDraft {
  const units = input.units;
  return {
    input,
    customSession: !(SESSION_PRESETS as readonly number[]).includes(input.sessionMinutes),
    text: {
      displayName: input.displayName ?? "",
      limitationNotes: input.limitationNotes ?? "",
      age: str(input.age),
      ...heightText(input.heightCm, units),
      weight: input.weightKg == null ? "" : str(fromKg(input.weightKg, units)),
      bodyFat: str(input.bodyFatPct),
      sleep: str(input.typicalSleepHours),
      sessionMinutes: str(input.sessionMinutes),
    },
  };
}

type Parsed = { value: number | null } | { error: string };

/** "" → null; "72,5" and "72.5" → 72.5; anything else → error. */
export function parseNumber(text: string): Parsed {
  const t = text.trim().replace(",", ".");
  if (t === "") return { value: null };
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return { error: "Enter a number." };
  return { value: Number(t) };
}

const inRange = (v: number, r: { min: number; max: number }) => v >= r.min && v <= r.max;

/** "3′ 4″" for 40 inches. */
const feetInches = (totalIn: number) => `${Math.floor(totalIn / 12)}′ ${totalIn % 12}″`;

export function heightRangeMessage(units: UnitSystem): string {
  if (units === "metric")
    return `Enter a height between ${LIMITS.heightCm.min} and ${LIMITS.heightCm.max} cm.`;
  const lo = Math.ceil(LIMITS.heightCm.min / 2.54);
  const hi = Math.floor(LIMITS.heightCm.max / 2.54);
  return `Enter a height between ${feetInches(lo)} and ${feetInches(hi)}.`;
}

export function weightRangeMessage(units: UnitSystem): string {
  if (units === "metric")
    return `Enter a weight between ${LIMITS.weightKg.min} and ${LIMITS.weightKg.max} kg.`;
  const lo = Math.ceil(fromKg(LIMITS.weightKg.min, "imperial"));
  const hi = Math.floor(fromKg(LIMITS.weightKg.max, "imperial"));
  return `Enter a weight between ${lo} and ${hi} lb.`;
}

/** Parse the draft's height text into cm (null when empty). */
export function parseHeight(text: DraftText, units: UnitSystem): Parsed {
  if (units === "metric") {
    const p = parseNumber(text.heightCm);
    if ("error" in p || p.value == null) return p;
    const cm = toCm(p.value, "metric");
    return inRange(cm, LIMITS.heightCm) ? { value: cm } : { error: heightRangeMessage(units) };
  }
  const ft = parseNumber(text.heightFt);
  const inch = parseNumber(text.heightIn);
  if ("error" in ft || "error" in inch) return { error: "Enter feet and inches as numbers." };
  if (ft.value == null && inch.value == null) return { value: null };
  const totalIn = (ft.value ?? 0) * 12 + (inch.value ?? 0);
  const cm = toCm(totalIn, "imperial");
  return inRange(cm, LIMITS.heightCm) ? { value: cm } : { error: heightRangeMessage(units) };
}

/** Parse the draft's weight text into kg (null when empty). */
export function parseWeight(text: DraftText, units: UnitSystem): Parsed {
  const p = parseNumber(text.weight);
  if ("error" in p || p.value == null) return p;
  const kg = toKg(p.value, units);
  return inRange(kg, LIMITS.weightKg) ? { value: kg } : { error: weightRangeMessage(units) };
}

/**
 * Switch units, carrying any valid height and weight across so the user
 * doesn't have to retype them. Invalid text is kept as typed.
 */
export function changeDraftUnits(draft: ProfileDraft, units: UnitSystem): ProfileDraft {
  const from = draft.input.units;
  if (from === units) return draft;
  const h = parseHeight(draft.text, from);
  const w = parseWeight(draft.text, from);
  const text: DraftText = { ...draft.text };
  if ("value" in h) Object.assign(text, heightText(h.value, units));
  if ("value" in w) text.weight = w.value == null ? "" : str(fromKg(w.value, units));
  return { ...draft, input: { ...draft.input, units }, text };
}

function setError(errors: DraftErrors, field: DraftField, message: string) {
  if (!errors[field]) errors[field] = message;
}

/** Map a zod issue path to the form field that shows it. */
function fieldForPath(key: PropertyKey | undefined): DraftField {
  switch (key) {
    case "heightCm":
      return "height";
    case "weightKg":
      return "weight";
    case "bodyFatPct":
      return "bodyFat";
    case "typicalSleepHours":
      return "sleep";
    case "displayName":
    case "goal":
    case "experience":
    case "trainingDays":
    case "sessionMinutes":
    case "equipment":
    case "limitations":
    case "limitationNotes":
    case "priorityMuscles":
    case "age":
    case "sex":
    case "activityLevel":
    case "dietPreferences":
    case "allergies":
      return key;
    default:
      return "form";
  }
}

/** Parse, convert to metric and validate the whole draft. */
export function resolveDraft(draft: ProfileDraft): ResolveResult {
  const { text, input } = draft;
  const units = input.units;
  const errors: DraftErrors = {};
  const next: ProfileInput = { ...input };

  const name = text.displayName.trim();
  next.displayName = name === "" ? null : name;
  const notes = text.limitationNotes.trim();
  next.limitationNotes = notes === "" ? null : notes;

  const age = parseNumber(text.age);
  if ("error" in age) setError(errors, "age", "Enter your age as a whole number.");
  else next.age = age.value;

  const height = parseHeight(text, units);
  if ("error" in height) setError(errors, "height", height.error);
  else next.heightCm = height.value;

  const weight = parseWeight(text, units);
  if ("error" in weight) setError(errors, "weight", weight.error);
  else next.weightKg = weight.value;

  const bodyFat = parseNumber(text.bodyFat);
  if ("error" in bodyFat) setError(errors, "bodyFat", "Enter body fat as a percentage, e.g. 18.");
  else next.bodyFatPct = bodyFat.value == null ? null : roundTo(bodyFat.value, 1);

  const sleep = parseNumber(text.sleep);
  if ("error" in sleep) setError(errors, "sleep", "Enter hours of sleep as a number, e.g. 7.5.");
  else next.typicalSleepHours = sleep.value == null ? null : roundTo(sleep.value, 1);

  if (draft.customSession) {
    const minutes = parseNumber(text.sessionMinutes);
    if ("error" in minutes || minutes.value == null) {
      setError(errors, "sessionMinutes", "Enter a session length in minutes.");
    } else {
      next.sessionMinutes = minutes.value;
    }
  }

  const result = profileInputSchema.safeParse(next);
  if (!result.success) {
    for (const issue of result.error.issues) {
      setError(errors, fieldForPath(issue.path[0]), issue.message);
    }
  }
  // Unit-aware wording beats the schema's metric wording.
  if (errors.height && !("error" in height)) errors.height = heightRangeMessage(units);
  if (errors.weight && !("error" in weight)) errors.weight = weightRangeMessage(units);

  if (Object.keys(errors).length > 0 || !result.success) return { ok: false, errors };
  return { ok: true, input: result.data };
}

/** Errors limited to the given fields (for validating one step at a time). */
export function pickErrors(errors: DraftErrors, fields: readonly DraftField[]): DraftErrors {
  const out: DraftErrors = {};
  for (const f of fields) if (errors[f]) out[f] = errors[f];
  return out;
}

/** Clear the text behind the given fields (used by "Skip" on optional steps). */
export function clearFields(draft: ProfileDraft, fields: readonly DraftField[]): ProfileDraft {
  const text = { ...draft.text };
  const input = { ...draft.input };
  for (const f of fields) {
    if (f === "age") {
      text.age = "";
      input.age = null;
    } else if (f === "height") {
      text.heightCm = text.heightFt = text.heightIn = "";
      input.heightCm = null;
    } else if (f === "weight") {
      text.weight = "";
      input.weightKg = null;
    } else if (f === "bodyFat") {
      text.bodyFat = "";
      input.bodyFatPct = null;
    } else if (f === "sleep") {
      text.sleep = "";
      input.typicalSleepHours = null;
    }
  }
  return { ...draft, text, input };
}
