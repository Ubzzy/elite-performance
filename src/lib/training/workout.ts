/**
 * Pure helpers for the workout logger and history views: prefilling sets from
 * a progression suggestion, finding previous performance, formatting targets
 * and summarising a finished session. No React, no storage.
 */
import { fromKg, formatWeight } from "@/lib/domain/units";
import {
  MEASURES,
  findPersonalRecords,
  lbStepFor,
  measureOf,
  normalizePlanned,
  perSideSuffix,
  setMeasure,
  sessionVolumeKg,
  workingSets,
} from "@/lib/domain/training";
import type {
  Exercise,
  ExerciseMeasure,
  PersonalRecord,
  PlannedExercise,
  ProgressionSuggestion,
  SessionWithSets,
  UnitSystem,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Exercise kinds
// ---------------------------------------------------------------------------

/** Mobility and conditioning work is not taken to an RIR target. */
export function tracksEffort(exercise: Pick<Exercise, "kind"> | undefined): boolean {
  return !exercise || (exercise.kind !== "mobility" && exercise.kind !== "conditioning");
}

/** Whether to show a load field for this exercise. */
export function tracksLoad(exercise: Pick<Exercise, "bodyweight" | "loadIncrementKg"> | undefined): boolean {
  return !!exercise && exercise.bodyweight !== true && exercise.loadIncrementKg > 0;
}

/**
 * A completed working set of a loaded exercise with no weight entered. The set
 * still counts (some people log a bodyweight variation), but the logger points
 * it out so a forgotten weight is easy to spot and fix.
 */
export function missingLoad(
  set: Pick<WorkoutSet, "completed" | "isWarmup" | "weightKg">,
  showsLoad: boolean,
): boolean {
  return showsLoad && set.completed && !set.isWarmup && set.weightKg === null;
}

/**
 * What a set's number counts for this exercise (reps, seconds, minutes or
 * metres). The value always lives in the reps field.
 */
export function repsUnit(exercise: Pick<Exercise, "measure"> | undefined): ExerciseMeasure {
  return measureOf(exercise);
}

/** " s", " min", " m" after a number; nothing for reps (the "× 8" reads as reps). */
function amountSuffix(measure: ExerciseMeasure): string {
  return measure === "reps" ? "" : ` ${MEASURES[measure].unit}`;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/** 45 → "45 s", 90 → "1:30", 120 → "2 min". */
export function formatRest(seconds: number): string {
  if (!(seconds > 0)) return "No rest";
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m} min` : `${m}:${String(s).padStart(2, "0")}`;
}

/** Countdown/elapsed clock: 75 → "1:15", 3725 → "1:02:05". */
export function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** 42 → "42 min", 65 → "1 h 5 min". */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} h` : `${h} h ${rest} min`;
}

/** Thousands separators without locale data (stable across server and client). */
export function groupThousands(n: number): string {
  const [int, dec] = String(n).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return dec ? `${grouped}.${dec}` : grouped;
}

/** Total load lifted (kg stored) in the user's units, whole numbers: "12,480 kg". */
export function formatLoadVolume(kg: number, units: UnitSystem): string {
  const value = Math.round(fromKg(kg, units));
  return `${groupThousands(value)} ${units === "imperial" ? "lb" : "kg"}`;
}

export interface TargetText {
  /** "3 × 6–10" or "1 × 20–30 min" */
  volume: string;
  /** "2 RIR" or null when effort is not tracked. */
  effort: string | null;
  rest: string;
}

export function describeTarget(stored: PlannedExercise, exercise: Exercise | undefined): TargetText {
  const planned = normalizePlanned(stored);
  const range =
    planned.repMin === planned.repMax ? `${planned.repMin}` : `${planned.repMin}–${planned.repMax}`;
  return {
    volume: `${planned.sets} × ${range}${amountSuffix(measureOf(exercise))}${perSideSuffix(exercise)}`,
    effort: tracksEffort(exercise) ? `${planned.targetRir} RIR` : null,
    rest: formatRest(planned.restSeconds),
  };
}

/** A dumbbell in each hand: the logged weight is per dumbbell. */
export function isPerDumbbell(exercise?: Pick<Exercise, "loadCount"> | null): boolean {
  return exercise?.loadCount === 2;
}

/** "80 kg × 8", "20 kg each × 10", "12 reps", "25 min", "30 s", "32 kg × 40 m". */
export function formatSetResult(
  set: Pick<WorkoutSet, "weightKg" | "reps">,
  units: UnitSystem,
  exercise?: Pick<Exercise, "measure" | "legacyRepsBelow" | "loadCount">,
): string {
  const reps = set.reps ?? 0;
  const measure = setMeasure(exercise, set.reps);
  if (measure === "minutes") return `${reps} min`;
  if (set.weightKg !== null && set.weightKg > 0)
    return `${formatWeight(set.weightKg, units)}${isPerDumbbell(exercise) ? " each" : ""} × ${reps}${amountSuffix(measure)}`;
  return `${reps} ${MEASURES[measure].unit}`;
}

// ---------------------------------------------------------------------------
// Steppers
// ---------------------------------------------------------------------------

/**
 * Weight stepper increment in the user's units. Metric uses the exercise's
 * load increment (falling back to 2.5 kg); imperial uses plate-friendly 5 or
 * 10 lb jumps.
 */
export function weightStep(
  exercise: Pick<Exercise, "loadIncrementKg"> | undefined,
  units: UnitSystem,
): number {
  if (units === "imperial") return lbStepFor(exercise);
  return exercise && exercise.loadIncrementKg > 0 ? exercise.loadIncrementKg : 2.5;
}

/**
 * Where an empty weight field starts on its first +: the empty bar for
 * barbell lifts (20 kg / 45 lb), otherwise four steps, so a first session
 * needs a few taps instead of dozens.
 */
export function weightStart(
  exercise: Pick<Exercise, "loadIncrementKg" | "equipment"> | undefined,
  units: UnitSystem,
): number {
  if (exercise?.equipment.includes("barbell")) return units === "imperial" ? 45 : 20;
  return weightStep(exercise, units) * 4;
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

/** Sessions other than `currentId` that started before `before` (when given). */
export function historyExcluding(
  history: SessionWithSets[],
  currentId: string,
  before?: string,
): SessionWithSets[] {
  const cutoff = before ? Date.parse(before) : Number.POSITIVE_INFINITY;
  return history.filter((h) => h.session.id !== currentId && Date.parse(h.session.startedAt) < cutoff);
}

/**
 * Working sets for an exercise from the most recent other session that has
 * any, ordered by set number. Empty when there is no history.
 */
export function previousSets(
  history: SessionWithSets[],
  exerciseId: string,
  currentId?: string,
): WorkoutSet[] {
  const ordered = [...history].sort(
    (a, b) => Date.parse(b.session.startedAt) - Date.parse(a.session.startedAt),
  );
  for (const h of ordered) {
    if (currentId && h.session.id === currentId) continue;
    const sets = workingSets(h.sets, exerciseId);
    if (sets.length > 0) return [...sets].sort((a, b) => a.setNumber - b.setNumber);
  }
  return [];
}

/**
 * The previous set to show beside working set `index` (0-based among working
 * sets): the same-numbered set last time, or the last one if there were fewer.
 */
export function previousForIndex(previous: WorkoutSet[], index: number): WorkoutSet | null {
  if (previous.length === 0 || index < 0) return null;
  return previous[Math.min(index, previous.length - 1)] ?? null;
}

// ---------------------------------------------------------------------------
// Building sets
// ---------------------------------------------------------------------------

export interface SetContext {
  sessionId: string;
  userId: string;
  nowIso: string;
  newId: () => string;
}

/**
 * Load, reps and reps in reserve to prefill a new set with. RIR starts at the
 * plan's target for effort-tracked work, so a set done as planned is one tap;
 * cardio and timed work carry no RIR.
 */
export function prefillValues(
  planned: PlannedExercise,
  exercise: Exercise | undefined,
  suggestion: ProgressionSuggestion | null,
): { weightKg: number | null; reps: number; rir: number | null } {
  const rir = tracksEffort(exercise) ? planned.targetRir : null;
  if (!tracksEffort(exercise) || !tracksLoad(exercise)) {
    return {
      weightKg: null,
      reps: tracksEffort(exercise) ? (suggestion?.suggestedRepTarget ?? planned.repMin) : planned.repMin,
      rir,
    };
  }
  return {
    weightKg: suggestion?.suggestedWeightKg ?? null,
    reps: suggestion?.suggestedRepTarget ?? planned.repMin,
    rir,
  };
}

/** Planned working sets for one exercise, prefilled from the suggestion. */
export function prefillSets(
  planned: PlannedExercise,
  exercise: Exercise | undefined,
  suggestion: ProgressionSuggestion | null,
  order: number,
  ctx: SetContext,
): WorkoutSet[] {
  const { weightKg, reps, rir } = prefillValues(planned, exercise, suggestion);
  return Array.from({ length: Math.max(1, planned.sets) }, (_, i) => ({
    id: ctx.newId(),
    sessionId: ctx.sessionId,
    userId: ctx.userId,
    exerciseId: exercise?.id ?? planned.exerciseId,
    exerciseOrder: order,
    setNumber: i + 1,
    weightKg,
    reps,
    rir,
    completed: false,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: ctx.nowIso,
  }));
}

/**
 * A new set appended to an exercise: copies the last set's load, reps and RIR
 * so adding a set is one tap.
 */
export function appendSet(
  existing: WorkoutSet[],
  template: Omit<WorkoutSet, "id" | "setNumber" | "updatedAt">,
  ctx: SetContext,
): WorkoutSet {
  const last = [...existing].sort((a, b) => a.setNumber - b.setNumber).at(-1);
  return {
    ...template,
    id: ctx.newId(),
    setNumber: (last?.setNumber ?? 0) + 1,
    weightKg: last?.weightKg ?? template.weightKg,
    reps: last?.reps ?? template.reps,
    rir: last?.rir ?? template.rir,
    completed: false,
    isWarmup: false,
    updatedAt: ctx.nowIso,
  };
}

/**
 * After a set is completed, later sets of the same exercise that the user has
 * not edited follow its load and reps (people often adjust on the first set,
 * and the next set usually repeats it). Returns only the sets that changed.
 */
export function carryForward(
  sets: WorkoutSet[],
  completed: WorkoutSet,
  touched: ReadonlySet<string>,
): WorkoutSet[] {
  if (completed.isWarmup) return [];
  return sets
    .filter(
      (s) =>
        s.exerciseOrder === completed.exerciseOrder &&
        s.setNumber > completed.setNumber &&
        !s.completed &&
        !s.isWarmup &&
        !touched.has(s.id) &&
        (s.weightKg !== completed.weightKg || s.reps !== completed.reps),
    )
    .map((s) => ({ ...s, weightKg: completed.weightKg, reps: completed.reps }));
}

/** Renumbers an exercise's sets 1..n in their current order. */
export function renumber(sets: WorkoutSet[]): WorkoutSet[] {
  return [...sets]
    .sort((a, b) => a.setNumber - b.setNumber)
    .map((s, i) => (s.setNumber === i + 1 ? s : { ...s, setNumber: i + 1 }));
}

// ---------------------------------------------------------------------------
// Grouping & summaries
// ---------------------------------------------------------------------------

export interface ExerciseGroup {
  order: number;
  exerciseId: string;
  substitutedFrom: string | null;
  sets: WorkoutSet[];
}

/** Sets grouped by exercise slot, in workout order. */
export function groupByExercise(sets: WorkoutSet[]): ExerciseGroup[] {
  const map = new Map<number, WorkoutSet[]>();
  for (const s of sets) {
    const list = map.get(s.exerciseOrder) ?? [];
    list.push(s);
    map.set(s.exerciseOrder, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([order, list]) => {
      const sorted = [...list].sort((a, b) => a.setNumber - b.setNumber);
      return {
        order,
        exerciseId: sorted[0].exerciseId,
        substitutedFrom: sorted.find((s) => s.substitutedFrom)?.substitutedFrom ?? null,
        sets: sorted,
      };
    });
}

export interface SessionSummary {
  durationMinutes: number | null;
  completedSets: number;
  workingSets: number;
  volumeKg: number;
  exercises: number;
}

export function summarizeSession(
  session: WorkoutSession,
  sets: WorkoutSet[],
  endIso?: string,
): SessionSummary {
  const end = session.completedAt ?? endIso ?? null;
  const duration = end ? (Date.parse(end) - Date.parse(session.startedAt)) / 60000 : null;
  const done = sets.filter((s) => s.completed);
  return {
    durationMinutes:
      duration !== null && Number.isFinite(duration) ? Math.max(0, Math.round(duration)) : null,
    completedSets: done.length,
    workingSets: workingSets(sets).length,
    volumeKg: sessionVolumeKg(sets),
    exercises: new Set(done.map((s) => s.exerciseId)).size,
  };
}

/**
 * Records set in `current` that beat the best from earlier sessions. An
 * exercise with no earlier history has no record to beat, so a first
 * attempt is not reported as a PR.
 */
export function newPersonalRecords(before: SessionWithSets[], current: SessionWithSets): PersonalRecord[] {
  const earlier = before.filter((h) => h.session.id !== current.session.id);
  const previous = new Map(findPersonalRecords(earlier).map((r) => [`${r.exerciseId}|${r.kind}`, r]));
  return findPersonalRecords([...earlier, current]).filter((r) => {
    if (r.sessionId !== current.session.id) return false;
    const prev = previous.get(`${r.exerciseId}|${r.kind}`);
    return prev !== undefined && r.value > prev.value;
  });
}

/** Best estimated 1RM (Epley) and latest working sets for an exercise. */
export function exerciseStats(
  history: SessionWithSets[],
  exerciseId: string,
): { bestE1rm: PersonalRecord | null; bestReps: PersonalRecord | null; last: SessionWithSets | null } {
  const records = findPersonalRecords(history).filter((r) => r.exerciseId === exerciseId);
  const ordered = [...history].sort(
    (a, b) => Date.parse(b.session.startedAt) - Date.parse(a.session.startedAt),
  );
  const last = ordered.find((h) => workingSets(h.sets, exerciseId).length > 0) ?? null;
  return {
    bestE1rm: records.find((r) => r.kind === "e1rm") ?? null,
    bestReps: records.find((r) => r.kind === "reps_at_weight") ?? null,
    last: last ? { session: last.session, sets: workingSets(last.sets, exerciseId) } : null,
  };
}

/**
 * The set to do next: the first incomplete set in workout order (exercise
 * order, then set number), or null when everything is done.
 */
export function nextIncompleteSet(sets: readonly WorkoutSet[]): WorkoutSet | null {
  return (
    [...sets]
      .sort((a, b) => a.exerciseOrder - b.exerciseOrder || a.setNumber - b.setNumber)
      .find((s) => !s.completed) ?? null
  );
}

/**
 * Swaps the sets still to do in one exercise slot.
 *
 * - Nothing logged yet: the slot's sets change exercise in place.
 * - Some sets logged: those stay on the exercise they were done on. The sets
 *   left move to a new slot right after it (exercise_order + 1, set numbers
 *   from 1), and every later slot moves down one place. Each moved row keeps
 *   its id, so the change syncs as ordinary upserts, offline too.
 *
 * Returns only the sets that changed. `values` are the prefilled weight, reps
 * and RIR for the new exercise.
 */
export function swapRemainingSets(
  sets: readonly WorkoutSet[],
  order: number,
  newExerciseId: string,
  originalId: string,
  values: { weightKg: number | null; reps: number | null; rir: number | null },
  stamp: string,
  /** The slot already holds the rest of a swapped exercise: keep its link to the original. */
  continuation = false,
): WorkoutSet[] {
  const own = sets.filter((s) => s.exerciseOrder === order);
  const remaining = own.filter((s) => !s.completed).sort((a, b) => a.setNumber - b.setNumber);
  if (remaining.length === 0) return [];
  const substitutedFrom = newExerciseId === originalId && !continuation ? null : originalId;
  const swapped = (s: WorkoutSet, patch: Partial<WorkoutSet> = {}): WorkoutSet => ({
    ...s,
    exerciseId: newExerciseId,
    substitutedFrom,
    weightKg: values.weightKg,
    reps: values.reps,
    rir: values.rir,
    updatedAt: stamp,
    ...patch,
  });
  const anyLogged = remaining.length < own.length;
  if (!anyLogged) return remaining.map((s) => swapped(s));
  const shifted = sets
    .filter((s) => s.exerciseOrder > order)
    .map((s) => ({ ...s, exerciseOrder: s.exerciseOrder + 1, updatedAt: stamp }));
  const moved = remaining.map((s, i) =>
    swapped(s, { exerciseOrder: order + 1, setNumber: i + 1, substitutedFrom: originalId }),
  );
  return [...shifted, ...moved];
}

/**
 * Matches exercise slots to the plan's exercises. A slot made by swapping the
 * rest of an exercise (its sets say they replace the slot before it) shares
 * that slot's planned entry, so later slots still line up with the plan.
 */
export function planForSlots<P>(
  slots: readonly { order: number; substitutedFrom: string | null; originalId?: string }[],
  planned: readonly P[] | null,
  plannedId: (p: P) => string,
): Map<number, P | null> {
  const out = new Map<number, P | null>();
  let next = 0;
  let prevPlanned: P | null = null;
  for (const slot of slots) {
    const continues: boolean =
      prevPlanned !== null &&
      slot.substitutedFrom !== null &&
      slot.substitutedFrom === plannedId(prevPlanned);
    const pe: P | null = continues ? prevPlanned : (planned?.[next++] ?? null);
    out.set(slot.order, pe);
    prevPlanned = pe;
  }
  return out;
}
