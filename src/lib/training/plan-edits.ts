/**
 * Pure, immutable edit operations for a training plan (the plan editor).
 *
 * Every operation returns a new plan and never mutates its input. Operations
 * that change exercises or weekdays recompute each day's estimated minutes and
 * the plan's weekly volume, so the editor can show live totals and warnings.
 * An operation that does not apply (unknown day, index out of range, a move
 * past either end) returns the original plan object unchanged, which lets
 * callers detect a no-op with `===`.
 *
 * No React, no storage.
 */
import {
  EXERCISES,
  EXERCISE_MAP,
  STRETCH_HOLD,
  measureInfo,
  measureOf,
  MAX_WEEKLY_SETS,
  WARMUP_MINUTES,
  conflictsWithLimitations,
  estimateExerciseMinutes,
  hasEquipmentFor,
  volumeFromPlan,
} from "@/lib/domain/training";
import { fitPlanToSessionLength } from "@/lib/domain/training/program";
import type {
  Equipment,
  Exercise,
  Experience,
  Limitation,
  MuscleGroup,
  PlanDay,
  PlannedExercise,
  TrainingPlan,
  Weekday,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------

export const PLAN_EDIT_LIMITS = {
  sets: { min: 1, max: 8 },
  reps: { min: 1, max: 50 },
  rir: { min: 0, max: 5 },
  rest: { min: 30, max: 300 },
} as const;

/** Most exercises a single training day may hold in the editor. */
export const MAX_EXERCISES_PER_DAY = 12;

/** A session this many minutes over the profile's session length gets a warning. */
export const SESSION_OVERRUN_MINUTES = 10;

export type PrescriptionField = "sets" | "repMin" | "repMax" | "targetRir" | "restSeconds";
export type PrescriptionPatch = Partial<Pick<PlannedExercise, PrescriptionField>>;
export type PrescriptionErrors = Partial<Record<PrescriptionField, string>>;

/** Rest of 0 ("no rest") is allowed for conditioning blocks, which the generator plans without rest. */
function restAllowsZero(exerciseId: string): boolean {
  return EXERCISE_MAP[exerciseId]?.kind === "conditioning";
}

function inIntRange(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

/**
 * Validates the fields of `patch` as applied to `current`. Only the fields
 * being changed are checked (plus min ≤ max whenever either rep bound
 * changes), so an older plan with out-of-range values can still be edited.
 */
export function validatePrescription(current: PlannedExercise, patch: PrescriptionPatch): PrescriptionErrors {
  const next = { ...current, ...patch };
  const errors: PrescriptionErrors = {};
  const { sets, reps, rir, rest } = PLAN_EDIT_LIMITS;
  if ("sets" in patch && !inIntRange(next.sets, sets.min, sets.max))
    errors.sets = `Sets must be a whole number from ${sets.min} to ${sets.max}.`;
  const measure = measureInfo(EXERCISE_MAP[next.exerciseId]);
  const amountMax = measure.planMax;
  const Word = measure.label;
  if ("repMin" in patch && !inIntRange(next.repMin, reps.min, amountMax))
    errors.repMin = `${Word} must be a whole number from ${reps.min} to ${amountMax}.`;
  if ("repMax" in patch && !inIntRange(next.repMax, reps.min, amountMax))
    errors.repMax = `${Word} must be a whole number from ${reps.min} to ${amountMax}.`;
  if (
    ("repMin" in patch || "repMax" in patch) &&
    !errors.repMin &&
    !errors.repMax &&
    next.repMin > next.repMax
  )
    errors.repMin = "The low end of the range can't be above the high end.";
  if ("targetRir" in patch && !inIntRange(next.targetRir, rir.min, rir.max))
    errors.targetRir = `Reps in reserve must be from ${rir.min} to ${rir.max}.`;
  if (
    "restSeconds" in patch &&
    !inIntRange(next.restSeconds, rest.min, rest.max) &&
    !(next.restSeconds === 0 && restAllowsZero(next.exerciseId))
  )
    errors.restSeconds = `Rest must be from ${rest.min} to ${rest.max} seconds.`;
  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}

// ---------------------------------------------------------------------------
// Recomputing derived values
// ---------------------------------------------------------------------------

/** Estimated minutes for a day, matching the generator's formula. */
export function estimateDayMinutes(day: Pick<PlanDay, "kind" | "exercises">): number {
  if (day.kind === "rest" || day.exercises.length === 0) return 0;
  const work = day.exercises.reduce((sum, pe) => sum + estimateExerciseMinutes(pe), 0);
  return Math.round(day.kind === "training" ? WARMUP_MINUTES + work : work);
}

/** Monday-first position of a weekday (Mon = 0 … Sun = 6). */
function weekPosition(d: Weekday): number {
  return (d + 6) % 7;
}

/**
 * Recomputes every day's estimatedMinutes and the plan's weeklyVolume, and
 * keeps days in Monday-first order. Returns a new plan.
 */
export function recomputePlan(plan: TrainingPlan): TrainingPlan {
  const days = [...plan.days]
    .sort((a, b) => weekPosition(a.weekday) - weekPosition(b.weekday))
    .map((d) => {
      const minutes = estimateDayMinutes(d);
      return d.estimatedMinutes === minutes ? d : { ...d, estimatedMinutes: minutes };
    });
  return { ...plan, days, weeklyVolume: volumeFromPlan({ days }) };
}

// ---------------------------------------------------------------------------
// Edit operations
// ---------------------------------------------------------------------------

function findDay(plan: TrainingPlan, dayKey: string): number {
  return plan.days.findIndex((d) => d.key === dayKey);
}

/** Applies `update` to one day's exercise list, then recomputes. No-op if the day is missing. */
function withExercises(
  plan: TrainingPlan,
  dayKey: string,
  update: (exercises: PlannedExercise[]) => PlannedExercise[] | null,
): TrainingPlan {
  const i = findDay(plan, dayKey);
  if (i === -1) return plan;
  const next = update(plan.days[i].exercises);
  if (next === null) return plan;
  const days = plan.days.map((d, j) => (j === i ? { ...d, exercises: next } : d));
  return recomputePlan({ ...plan, days });
}

/** Moves the exercise at `index` up (-1) or down (+1) within its day. */
export function moveExercise(
  plan: TrainingPlan,
  dayKey: string,
  index: number,
  direction: -1 | 1,
): TrainingPlan {
  return withExercises(plan, dayKey, (list) => {
    const to = index + direction;
    if (index < 0 || index >= list.length || to < 0 || to >= list.length) return null;
    const next = [...list];
    [next[index], next[to]] = [next[to], next[index]];
    return next;
  });
}

/**
 * Replaces the exercise at `index`, keeping its sets, reps, effort and rest
 * (so the session's shape stays the same). The coaching note is dropped
 * because it was written for the old exercise.
 */
export function swapExercise(
  plan: TrainingPlan,
  dayKey: string,
  index: number,
  newExerciseId: string,
): TrainingPlan {
  const exercise = EXERCISE_MAP[newExerciseId];
  if (!exercise) return plan;
  return withExercises(plan, dayKey, (list) => {
    const current = list[index];
    if (!current || current.exerciseId === newExerciseId) return null;
    const restSeconds =
      current.restSeconds === 0 && exercise.kind !== "conditioning"
        ? defaultPrescription(exercise).restSeconds
        : current.restSeconds;
    const replaced: PlannedExercise = {
      exerciseId: newExerciseId,
      sets: current.sets,
      repMin: current.repMin,
      repMax: current.repMax,
      targetRir: current.targetRir,
      restSeconds,
    };
    return list.map((pe, j) => (j === index ? replaced : pe));
  });
}

export function removeExercise(plan: TrainingPlan, dayKey: string, index: number): TrainingPlan {
  return withExercises(plan, dayKey, (list) =>
    index < 0 || index >= list.length ? null : list.filter((_, j) => j !== index),
  );
}

/** A sensible starting prescription for an exercise added by hand. */
export function defaultPrescription(exercise: Exercise): PlannedExercise {
  const base = { exerciseId: exercise.id };
  if (measureOf(exercise) === "metres")
    return { ...base, sets: 3, repMin: 20, repMax: 40, targetRir: 2, restSeconds: 90 };
  switch (exercise.kind) {
    case "compound":
      return { ...base, sets: 3, repMin: 6, repMax: 10, targetRir: 2, restSeconds: 120 };
    case "isolation":
      return { ...base, sets: 3, repMin: 10, repMax: 15, targetRir: 2, restSeconds: 75 };
    case "core":
      if (measureOf(exercise) === "seconds")
        return { ...base, sets: 3, repMin: 20, repMax: 45, targetRir: 2, restSeconds: 60 };
      return { ...base, sets: 3, repMin: 10, repMax: 15, targetRir: 2, restSeconds: 60 };
    case "conditioning":
      if (measureOf(exercise) === "minutes")
        return { ...base, sets: 1, repMin: 10, repMax: 15, targetRir: 4, restSeconds: 60 };
      return { ...base, sets: 3, repMin: 10, repMax: 15, targetRir: 4, restSeconds: 60 };
    case "mobility":
      if (measureOf(exercise) === "seconds") return { ...base, ...STRETCH_HOLD, targetRir: 4 };
      return { ...base, sets: 2, repMin: 6, repMax: 10, targetRir: 4, restSeconds: 30 };
    default:
      return { ...base, sets: 2, repMin: 6, repMax: 10, targetRir: 4, restSeconds: 30 };
  }
}

/** Appends an exercise to a training day with a default prescription. */
export function addExercise(plan: TrainingPlan, dayKey: string, exerciseId: string): TrainingPlan {
  const exercise = EXERCISE_MAP[exerciseId];
  if (!exercise) return plan;
  return withExercises(plan, dayKey, (list) =>
    list.length >= MAX_EXERCISES_PER_DAY ? null : [...list, defaultPrescription(exercise)],
  );
}

/** Puts an exercise back at `index` (clamped), e.g. to undo a removal. */
export function insertExercise(
  plan: TrainingPlan,
  dayKey: string,
  index: number,
  planned: PlannedExercise,
): TrainingPlan {
  if (!EXERCISE_MAP[planned.exerciseId]) return plan;
  return withExercises(plan, dayKey, (list) => {
    if (list.length >= MAX_EXERCISES_PER_DAY) return null;
    const at = Math.max(0, Math.min(list.length, Math.trunc(index)));
    return [...list.slice(0, at), { ...planned }, ...list.slice(at)];
  });
}

export type EditResult = { ok: true; plan: TrainingPlan } | { ok: false; errors: PrescriptionErrors };

/** Changes sets / reps / RIR / rest for one exercise, after validating the change. */
export function updatePrescription(
  plan: TrainingPlan,
  dayKey: string,
  index: number,
  patch: PrescriptionPatch,
): EditResult {
  const i = findDay(plan, dayKey);
  const current = i === -1 ? undefined : plan.days[i].exercises[index];
  if (!current) return { ok: true, plan };
  const errors = validatePrescription(current, patch);
  if (hasErrors(errors)) return { ok: false, errors };
  const clean: PrescriptionPatch = {};
  for (const key of ["sets", "repMin", "repMax", "targetRir", "restSeconds"] as const) {
    if (key in patch && patch[key] !== undefined) clean[key] = patch[key];
  }
  return {
    ok: true,
    plan: withExercises(plan, dayKey, (list) =>
      list.map((pe, j) => (j === index ? { ...pe, ...clean } : pe)),
    ),
  };
}

/**
 * Moves a day to another weekday. Whatever was on that weekday (a rest day,
 * recovery day or another training day) takes the moved day's old weekday, so
 * every weekday still has exactly one day. Day keys never change, so logged
 * workouts keep pointing at the right day.
 */
export function moveDay(plan: TrainingPlan, dayKey: string, toWeekday: Weekday): TrainingPlan {
  const i = findDay(plan, dayKey);
  if (i === -1 || !Number.isInteger(toWeekday) || toWeekday < 0 || toWeekday > 6) return plan;
  const from = plan.days[i].weekday;
  if (from === toWeekday) return plan;
  const days = plan.days.map((d, j) => {
    if (j === i) return { ...d, weekday: toWeekday };
    if (d.weekday === toWeekday) return { ...d, weekday: from };
    return d;
  });
  return recomputePlan({ ...plan, days });
}

// ---------------------------------------------------------------------------
// Session length
// ---------------------------------------------------------------------------

/** Session lengths the editor offers (the same presets as onboarding). */
export const SESSION_LENGTH_PRESETS = [45, 60, 75, 90] as const;

/**
 * Re-fits every training session to about `minutes`, using the generator's
 * own time-budget rules (see fitPlanToSessionLength) rather than a second set
 * of rules here.
 *
 * Re-fitting is preferred to regenerating because the plan may be hand-edited:
 * regenerating would silently throw away swaps, moved days and custom sets,
 * while a re-fit keeps every exercise choice and only trims or adds sets (and,
 * when a session must get much shorter, drops accessories the same way a new
 * plan would). The editor shows the result before it is applied, and nothing
 * is stored until the user saves.
 *
 * Returns the original plan object when nothing changes, so callers can
 * detect a no-op with `===`.
 */
export function fitSessionLength(
  plan: TrainingPlan,
  minutes: number,
  opts: { experience: Experience },
): TrainingPlan {
  if (!Number.isFinite(minutes) || minutes <= 0) return plan;
  const next = recomputePlan(fitPlanToSessionLength(plan, minutes, opts));
  return samePlanDays(plan, next) ? plan : next;
}

export interface SessionLengthChange {
  dayKey: string;
  title: string;
  weekday: Weekday;
  beforeMinutes: number;
  afterMinutes: number;
  setsBefore: number;
  setsAfter: number;
  /** Exercise ids dropped from the day. */
  removed: string[];
}

/** Per-training-day summary of what a session-length change does, for the preview. */
export function sessionLengthChanges(before: TrainingPlan, after: TrainingPlan): SessionLengthChange[] {
  const sets = (d: PlanDay) => d.exercises.reduce((sum, pe) => sum + pe.sets, 0);
  const out: SessionLengthChange[] = [];
  for (const day of before.days) {
    if (day.kind !== "training") continue;
    const next = after.days.find((d) => d.key === day.key);
    if (!next) continue;
    const kept = new Set(next.exercises.map((pe) => pe.exerciseId));
    out.push({
      dayKey: day.key,
      title: day.title,
      weekday: day.weekday,
      beforeMinutes: estimateDayMinutes(day),
      afterMinutes: estimateDayMinutes(next),
      setsBefore: sets(day),
      setsAfter: sets(next),
      removed: day.exercises.map((pe) => pe.exerciseId).filter((id) => !kept.has(id)),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Warnings, comparison, search
// ---------------------------------------------------------------------------

export type PlanWarning =
  | { kind: "long_session"; dayKey: string; minutes: number; limit: number }
  | { kind: "muscle_volume"; muscle: MuscleGroup; sets: number; limit: number }
  | { kind: "empty_day"; dayKey: string };

/** Live warnings for the editor: long sessions, very high weekly volume and empty training days. */
export function planWarnings(plan: TrainingPlan, opts: { sessionMinutes: number | null }): PlanWarning[] {
  const out: PlanWarning[] = [];
  const target = opts.sessionMinutes;
  for (const d of plan.days) {
    if (d.kind !== "training") continue;
    if (d.exercises.length === 0) out.push({ kind: "empty_day", dayKey: d.key });
    else if (target && target > 0 && d.estimatedMinutes > target + SESSION_OVERRUN_MINUTES)
      out.push({ kind: "long_session", dayKey: d.key, minutes: d.estimatedMinutes, limit: target });
  }
  const volume = volumeFromPlan(plan);
  for (const [muscle, sets] of Object.entries(volume) as [MuscleGroup, number][]) {
    if (sets > MAX_WEEKLY_SETS) out.push({ kind: "muscle_volume", muscle, sets, limit: MAX_WEEKLY_SETS });
  }
  return out;
}

/** True when two plans have the same days (order, weekdays and prescriptions). */
export function samePlanDays(a: TrainingPlan, b: TrainingPlan): boolean {
  if (a === b) return true;
  if (a.days.length !== b.days.length) return false;
  return a.days.every((d, i) => {
    const o = b.days[i];
    return (
      d.key === o.key &&
      d.weekday === o.weekday &&
      d.exercises.length === o.exercises.length &&
      d.exercises.every((pe, j) => {
        const q = o.exercises[j];
        return (
          pe.exerciseId === q.exerciseId &&
          pe.sets === q.sets &&
          pe.repMin === q.repMin &&
          pe.repMax === q.repMax &&
          pe.targetRir === q.targetRir &&
          pe.restSeconds === q.restSeconds &&
          (pe.note ?? "") === (q.note ?? "")
        );
      })
    );
  });
}

export interface ExerciseMatch {
  exercise: Exercise;
  /** Fits the user's equipment and movement preferences. */
  allowed: boolean;
  missingEquipment: Equipment[];
  conflicts: Limitation[];
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Searches the whole exercise library by name, muscle, equipment or pattern.
 * Exercises that fit the user's equipment and preferences come first; the
 * rest are still returned (flagged) so a user can choose knowingly.
 */
export function searchExercises(
  query: string,
  opts: { equipment: Equipment[]; limitations: Limitation[]; exclude?: readonly string[]; limit?: number },
): ExerciseMatch[] {
  const terms = normalize(query).split(" ").filter(Boolean);
  const exclude = new Set(opts.exclude ?? []);
  const limit = opts.limit ?? 20;
  const matches: (ExerciseMatch & { score: number })[] = [];
  for (const exercise of EXERCISES) {
    if (exclude.has(exercise.id)) continue;
    const name = normalize(exercise.name);
    const aliases = (exercise.aliases ?? []).map(normalize);
    const haystack = [
      name,
      ...aliases,
      ...exercise.primaryMuscles.map(normalize),
      ...exercise.secondaryMuscles.map(normalize),
      ...exercise.equipment.map(normalize),
      normalize(exercise.pattern),
      normalize(exercise.kind),
    ].join(" ");
    if (!terms.every((t) => haystack.includes(t))) continue;
    const missingEquipment = exercise.equipment.filter(
      (e) => e !== "bodyweight" && !opts.equipment.includes(e),
    );
    const conflicts = exercise.avoidWith.filter((l) => opts.limitations.includes(l));
    const allowed =
      hasEquipmentFor(exercise, opts.equipment) && !conflictsWithLimitations(exercise, opts.limitations);
    const nameHit =
      terms.length === 0 ? 0 : [name, ...aliases].some((n) => terms.every((t) => n.includes(t))) ? 2 : 0;
    const prefix = terms.length > 0 && name.startsWith(terms[0]) ? 1 : 0;
    matches.push({
      exercise,
      allowed,
      missingEquipment,
      conflicts,
      score: (allowed ? 10 : 0) + nameHit + prefix,
    });
  }
  return matches
    .sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name))
    .slice(0, limit)
    .map(({ exercise, allowed, missingEquipment, conflicts }) => ({
      exercise,
      allowed,
      missingEquipment,
      conflicts,
    }));
}
