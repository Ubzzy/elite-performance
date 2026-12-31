/**
 * Progressive-overload helpers: double progression with RIR guidance,
 * plateau detection, deload heuristics, personal records and session volume.
 *
 * Double progression: keep the load while adding reps across the planned
 * range; once every working set reaches the top of the range at (or easier
 * than) the target effort, add the smallest sensible load increment and start
 * again from the bottom of the range.
 *
 * The thresholds in this file are practical coaching heuristics, not
 * scientific constants. They are deliberately conservative and never suggest
 * trading technique for load.
 */
import type {
  Exercise,
  PersonalRecord,
  PlannedExercise,
  ProgressionSuggestion,
  SessionWithSets,
  WorkoutSet,
  UnitSystem,
} from "@/lib/types";
import { localDateOf } from "@/lib/data/store";
import { kgToLb, lbToKg } from "@/lib/domain/units";
import { EXERCISE_MAP } from "./exercises";
import { e1rmApplies, measureInfo, measureOf, perSideSuffix, recordsApply } from "./measures";

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------

/** Epley estimate of a one-rep max, rounded to 0.1 kg. Returns 0 for invalid input. */
export function estimate1RM(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) return 0;
  if (reps <= 1) return round1(weightKg);
  return round1(weightKg * (1 + reps / 30));
}

/** Rounds to the nearest multiple of `incrementKg` (no-op when the increment is 0). */
export function roundToIncrement(valueKg: number, incrementKg: number): number {
  if (!Number.isFinite(valueKg)) return 0;
  if (!(incrementKg > 0)) return round2(valueKg);
  return round2(Math.round(valueKg / incrementKg) * incrementKg);
}

/**
 * The load step in pounds for an exercise: 10 lb where its kg step is over
 * 2.5 kg (machines, stacks), otherwise 5 lb (a pair of 2.5 lb plates on a
 * barbell, or the usual dumbbell jump).
 */
export function lbStepFor(exercise: Pick<Exercise, "loadIncrementKg"> | undefined): number {
  const inc = exercise && exercise.loadIncrementKg > 0 ? exercise.loadIncrementKg : 2.5;
  return inc > 2.5 ? 10 : 5;
}

/**
 * Rounds a load (kg) to the nearest weight that can be loaded in the lifter's
 * units, returned in kg: the exercise's kg step in metric, its lb step in
 * imperial (so 80 kg, about 176.4 lb, becomes 175 lb).
 */
export function snapLoad(
  valueKg: number,
  exercise: Pick<Exercise, "loadIncrementKg">,
  units: UnitSystem = "metric",
): number {
  if (!Number.isFinite(valueKg) || valueKg <= 0) return 0;
  if (units === "metric") return roundToIncrement(valueKg, exercise.loadIncrementKg);
  const step = lbStepFor(exercise);
  return round2(lbToKg(Math.round(kgToLb(valueKg) / step) * step));
}

/**
 * A weight that was really lifted, in pounds, as one to load again: kept when
 * it is a whole multiple of 2.5 lb (a 12.5 lb dumbbell, 132.5 lb on the bar),
 * otherwise (odd values from a kg history, like 176.4) the nearest step.
 */
export function loadableLb(pounds: number, stepLb: number): number {
  const quarter = Math.round(pounds / 2.5) * 2.5;
  if (Math.abs(pounds - quarter) < 0.06) return quarter;
  return Math.round(pounds / stepLb) * stepLb;
}

/** Loads in the lifter's units: the steps suggestions move by and how they're written. */
function loadSteps(exercise: Exercise, units: UnitSystem) {
  if (units === "imperial") {
    const step = lbStepFor(exercise);
    const lb = (kg: number) => loadableLb(kgToLb(kg), step);
    const toKg = (pounds: number) => round2(lbToKg(Math.max(0, pounds)));
    return {
      /** A logged load as it was lifted, or the nearest step when it came from kg. */
      hold: (kg: number) => toKg(lb(kg)),
      up: (kg: number) => toKg(lb(kg) + step),
      down: (kg: number) => {
        const from = lb(kg);
        let next = Math.round((kgToLb(kg) * (1 - LOAD_REDUCTION_FRACTION)) / step) * step;
        if (next >= from) next = from - step;
        return toKg(next);
      },
      fmt: (kg: number) => `${Math.round(kgToLb(kg) * 10) / 10} lb`,
    };
  }
  const inc = exercise.loadIncrementKg;
  return {
    hold: (kg: number) => kg,
    up: (kg: number) => roundToIncrement(kg + inc, inc),
    down: (kg: number) => {
      let next = roundToIncrement(kg * (1 - LOAD_REDUCTION_FRACTION), inc);
      if (next >= kg) next = roundToIncrement(kg - inc, inc);
      return next;
    },
    fmt: fmtKg,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Completed, non-warm-up sets with reps logged. */
export function workingSets(sets: WorkoutSet[], exerciseId?: string): WorkoutSet[] {
  return sets.filter(
    (s) =>
      s.completed &&
      !s.isWarmup &&
      s.reps !== null &&
      s.reps > 0 &&
      (exerciseId === undefined || s.exerciseId === exerciseId),
  );
}

/**
 * Sum of weight × reps over completed working sets, in kg (rounded to 0.1).
 * A lift with a dumbbell in each hand counts both: its weight is logged per dumbbell.
 */
export function sessionVolumeKg(sets: WorkoutSet[]): number {
  let total = 0;
  for (const s of workingSets(sets)) {
    const exercise = EXERCISE_MAP[s.exerciseId];
    // Weight × reps only: a carry's metres or a hold's seconds aren't reps.
    if (s.weightKg !== null && s.weightKg > 0 && s.reps !== null && measureOf(exercise) === "reps")
      total += s.weightKg * s.reps * (exercise?.loadCount ?? 1);
  }
  return round1(total);
}

function isUnloaded(exercise: Exercise): boolean {
  return exercise.bodyweight === true || !(exercise.loadIncrementKg > 0);
}

function fmtKg(kg: number): string {
  return `${round2(kg)} kg`;
}

// ---------------------------------------------------------------------------
// Next-session suggestion
// ---------------------------------------------------------------------------

/** Fraction used when reducing load after a clearly too-heavy session (~7.5%). */
export const LOAD_REDUCTION_FRACTION = 0.075;

/**
 * Suggest the next session's load and rep target for one planned exercise.
 * `history` is most-recent-first; only the latest session that contains
 * working sets for this exercise is used.
 */
export function suggestNext(
  planned: PlannedExercise,
  history: SessionWithSets[],
  exercise: Exercise,
  units: UnitSystem = "metric",
): ProgressionSuggestion {
  const base = { exerciseId: exercise.id };
  const load = loadSteps(exercise, units);
  const { repMin, repMax, targetRir } = planned;
  // Holds, carries and timed work count seconds, metres or minutes, not reps.
  const word = measureInfo(exercise).word;
  const counted = word !== "reps";

  const last = history.map((h) => workingSets(h.sets, exercise.id)).find((sets) => sets.length > 0);

  if (!last) {
    const rirHint = targetRir + 1;
    return {
      ...base,
      action: "first_session",
      suggestedWeightKg: null,
      suggestedRepTarget: repMin,
      reason: isUnloaded(exercise)
        ? counted
          ? `First time logging this: aim for ${repMin}–${repMax} ${word}${perSideSuffix(exercise)} with clean form and a little left in the tank.`
          : `First time logging this: pick a variation where you can do ${repMin}–${repMax} clean reps with about ${rirHint} reps left in reserve.`
        : `First time logging this: choose a conservative load you could lift for ${repMin}–${repMax} reps with about ${rirHint} reps left in reserve. You will build from there.`,
    };
  }

  const weights = last.map((s) => s.weightKg ?? 0);
  const topWeight = Math.max(...weights);
  const loaded = topWeight > 0;
  // The weight to stay at: what was logged, or in pounds the nearest loadable weight.
  const currentWeight: number | null = loaded ? load.hold(topWeight) : null;
  // Judge performance on the sets done at the working (top) weight.
  const judged = loaded ? last.filter((s) => (s.weightKg ?? 0) === topWeight) : last;
  const reps = judged.map((s) => s.reps ?? 0);
  const lowest = Math.min(...reps);

  const allAtTop =
    last.length >= planned.sets &&
    judged.every((s) => (s.reps ?? 0) >= repMax && (s.rir === null || s.rir >= targetRir));

  if (allAtTop) {
    if (isUnloaded(exercise) || !loaded) {
      return {
        ...base,
        action: "increase_reps",
        suggestedWeightKg: currentWeight,
        suggestedRepTarget: Math.min(repMax + 1, measureInfo(exercise).planMax),
        reason: counted
          ? `You reached ${repMax} ${word} on every set. Go a little longer, or move to a harder variation and work back up the ${repMin}–${repMax} ${word} range.`
          : `You reached ${repMax} reps on every set. Add a rep, or move to a harder variation (slower tempo, a pause, or more leverage) and work back up the ${repMin}–${repMax} range.`,
      };
    }
    const next = load.up(topWeight);
    return {
      ...base,
      action: "increase_load",
      suggestedWeightKg: next,
      suggestedRepTarget: repMin,
      reason: `All sets hit ${repMax} reps at ${load.fmt(topWeight)} with reps to spare. Move up to ${load.fmt(next)} and aim for ${repMin}+ reps with the same clean technique.`,
    };
  }

  const belowMin = judged.filter((s) => (s.reps ?? 0) < repMin).length;
  const failedHard = judged.some((s) => s.rir === 0 && (s.reps ?? 0) < repMin);
  if (belowMin > judged.length / 2 || failedHard) {
    if (!loaded || isUnloaded(exercise)) {
      return {
        ...base,
        action: "reduce_load",
        suggestedWeightKg: currentWeight,
        suggestedRepTarget: repMin,
        reason: counted
          ? `Most sets fell short of ${repMin} ${word}. Use an easier variation so every set stays controlled, then build back up.`
          : `Most sets fell short of ${repMin} reps. Use an easier variation (or assistance) so every rep stays controlled, then build back up.`,
      };
    }
    const reduced = Math.max(0, load.down(topWeight));
    return {
      ...base,
      action: "reduce_load",
      suggestedWeightKg: reduced,
      suggestedRepTarget: repMin,
      reason: `Reps dropped below ${repMin} at ${load.fmt(topWeight)}. Drop to about ${load.fmt(reduced)} so you can own the full ${repMin}–${repMax} range with good form — technique first, load follows.`,
    };
  }

  const tooHard = judged.some((s) => s.rir !== null && s.rir < targetRir);
  if (tooHard) {
    return {
      ...base,
      action: "hold",
      suggestedWeightKg: currentWeight,
      suggestedRepTarget: Math.max(repMin, Math.min(repMax, lowest)),
      reason: `Those sets were harder than the target of ${targetRir} ${targetRir === 1 ? "rep" : "reps"} in reserve. Repeat this load and match your reps with a little more in the tank before adding more.`,
    };
  }

  if (lowest < repMax) {
    const target = Math.min(repMax, Math.max(repMin, lowest + (counted ? 5 : 1)));
    return {
      ...base,
      action: "increase_reps",
      suggestedWeightKg: currentWeight,
      suggestedRepTarget: target,
      reason: counted
        ? `Keep ${currentWeight !== null ? load.fmt(currentWeight) : "the same variation"} and go a little longer on your weakest set (${lowest} → ${target} ${word}).`
        : `Keep ${currentWeight !== null ? load.fmt(currentWeight) : "the same variation"} and aim for one more rep on your weakest set (${lowest} → ${target}).`,
    };
  }

  return {
    ...base,
    action: "hold",
    suggestedWeightKg: currentWeight,
    suggestedRepTarget: repMax,
    reason:
      last.length < planned.sets
        ? `Complete all ${planned.sets} planned sets at this load before moving up.`
        : "Repeat this session and keep every rep crisp.",
  };
}

// ---------------------------------------------------------------------------
// Plateaus & deloads
// ---------------------------------------------------------------------------

/** Heuristic plateau rules. */
export const PLATEAU_RULES = {
  /** Minimum exposures (sessions with this exercise) to judge. */
  minExposures: 3,
  /** Maximum exposures looked at. */
  maxExposures: 6,
  /** Minimum days between the oldest and newest exposure compared. */
  minSpanDays: 14,
  /** Improvement in best e1RM (fraction) that counts as progress. */
  minImprovement: 0.01,
} as const;

interface Exposure {
  date: number;
  metric: number;
}

function exposuresFor(history: SessionWithSets[], exercise: Exercise): { list: Exposure[]; byReps: boolean } {
  const all = history.map((h) => ({
    date: Date.parse(h.session.startedAt),
    sets: workingSets(h.sets, exercise.id),
  }));
  const valid = all.filter((x) => x.sets.length > 0 && Number.isFinite(x.date));
  const anyLoaded = valid.some((x) => x.sets.some((s) => (s.weightKg ?? 0) > 0));
  const byReps = !anyLoaded;
  const list = valid
    .map((x) => ({
      date: x.date,
      metric: byReps
        ? Math.max(...x.sets.map((s) => s.reps ?? 0))
        : Math.max(...x.sets.map((s) => estimate1RM(s.weightKg ?? 0, s.reps ?? 0))),
    }))
    .filter((x) => x.metric > 0)
    .sort((a, b) => b.date - a.date);
  return { list, byReps };
}

/**
 * Plateau when the best estimated 1RM (or best reps for unloaded exercises)
 * has not improved by more than 1% across the last 3+ exposures spanning at
 * least ~14 days, compared with the best result at the start of that window.
 * `history` may be in any order.
 */
export function detectPlateau(
  history: SessionWithSets[],
  exercise: Exercise,
): { plateau: boolean; sessionsCompared: number; reason: string } {
  const { list, byReps } = exposuresFor(history, exercise);
  const DAY = 86_400_000;
  if (list.length < PLATEAU_RULES.minExposures) {
    return {
      plateau: false,
      sessionsCompared: list.length,
      reason: `Not enough data yet — at least ${PLATEAU_RULES.minExposures} sessions are needed to judge progress.`,
    };
  }
  let window = list.slice(0, PLATEAU_RULES.minExposures);
  for (let n = PLATEAU_RULES.minExposures; n <= Math.min(list.length, PLATEAU_RULES.maxExposures); n++) {
    window = list.slice(0, n);
    if ((window[0].date - window[n - 1].date) / DAY >= PLATEAU_RULES.minSpanDays) break;
  }
  const spanDays = (window[0].date - window[window.length - 1].date) / DAY;
  if (spanDays < PLATEAU_RULES.minSpanDays) {
    return {
      plateau: false,
      sessionsCompared: window.length,
      reason: `Your recent sessions span only ${Math.round(spanDays)} days — give it at least ${PLATEAU_RULES.minSpanDays} days before judging a plateau.`,
    };
  }
  // Baseline = best result at or before the start of the window (within the
  // look-back limit), so one off-day at the window start is not mistaken for progress.
  const baseline = Math.max(
    ...list
      .slice(window.length - 1, Math.max(window.length, PLATEAU_RULES.maxExposures))
      .map((e) => e.metric),
  );
  const bestRecent = Math.max(...window.slice(0, -1).map((e) => e.metric));
  const improved = byReps
    ? bestRecent > baseline
    : bestRecent > baseline * (1 + PLATEAU_RULES.minImprovement);
  const word = measureInfo(exercise).word;
  const unit = byReps ? (word === "reps" ? "best reps" : `best ${word}`) : "estimated 1RM";
  if (improved) {
    return {
      plateau: false,
      sessionsCompared: window.length,
      reason: `Still progressing: ${unit} went from ${baseline} to ${bestRecent} over the last ${window.length} sessions.`,
    };
  }
  return {
    plateau: true,
    sessionsCompared: window.length,
    reason: `No meaningful change in ${unit} across ${window.length} sessions over ${Math.round(spanDays)} days. Consider a lighter week, a small rep-range change, or a close variation — and check sleep, food and stress.`,
  };
}

/** Heuristic deload thresholds (coaching rules of thumb, not science). */
export const DELOAD_RULES = {
  /** Share of tracked lifts that must be plateaued. */
  plateauShare: 0.4,
  /** Absolute minimum plateaued lifts for the plateau rule. */
  minPlateaued: 2,
  /** No plateau-based deload in the first weeks after a deload. */
  minWeeksForPlateauRule: 3,
  /** Hard-training weeks before low readiness justifies a deload. */
  readinessWeeks: 6,
  readinessThreshold: 55,
  /** Very low readiness justifies one sooner. */
  severeReadinessWeeks: 4,
  severeReadinessThreshold: 40,
  /** Minimum readiness scores to average. */
  minReadinessSamples: 3,
  /** Number of most recent readiness scores averaged. */
  readinessWindow: 7,
  /** Routine deload after this many weeks even if nothing else triggers. */
  routineWeeks: 10,
} as const;

export function deloadRecommendation(input: {
  plateauedExercises: number;
  trackedExercises: number;
  weeksSinceDeload: number;
  recentReadinessScores: number[];
}): { recommend: boolean; reason: string } {
  const R = DELOAD_RULES;
  const weeks = Math.max(0, input.weeksSinceDeload || 0);
  const scores = input.recentReadinessScores.filter((n) => Number.isFinite(n)).slice(-R.readinessWindow);
  const avg =
    scores.length >= R.minReadinessSamples ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const tracked = Math.max(0, input.trackedExercises);
  const plateaued = Math.max(0, Math.min(input.plateauedExercises, tracked));

  if (
    tracked > 0 &&
    plateaued >= R.minPlateaued &&
    plateaued / tracked >= R.plateauShare &&
    weeks >= R.minWeeksForPlateauRule
  ) {
    return {
      recommend: true,
      reason: `${plateaued} of ${tracked} tracked lifts have stalled. A lighter week (about half the sets, same technique) usually lets performance rebound.`,
    };
  }
  if (avg !== null && weeks >= R.severeReadinessWeeks && avg < R.severeReadinessThreshold) {
    return {
      recommend: true,
      reason: `Readiness has averaged ${Math.round(avg)} recently, which is low. Take a lighter week and prioritise sleep and food; if you feel unwell or have pain, check in with a professional.`,
    };
  }
  if (avg !== null && weeks >= R.readinessWeeks && avg < R.readinessThreshold) {
    return {
      recommend: true,
      reason: `After ${weeks} weeks of hard training, readiness is averaging ${Math.round(avg)}. A deload week should help you recover and come back stronger.`,
    };
  }
  if (weeks >= R.routineWeeks) {
    return {
      recommend: true,
      reason: `It has been ${weeks} weeks since your last lighter week. A planned deload now helps manage accumulated fatigue.`,
    };
  }
  return {
    recommend: false,
    reason:
      avg === null
        ? "No deload needed right now. Log a few recovery check-ins so readiness can factor in."
        : "No deload needed right now — performance and readiness look manageable.",
  };
}

// ---------------------------------------------------------------------------
// Personal records
// ---------------------------------------------------------------------------

/**
 * Personal records per exercise from completed working sets: best estimated
 * 1RM and heaviest weight for loaded sets, and most reps for unloaded sets.
 * Ties keep the earliest achievement.
 */
export function findPersonalRecords(sessions: SessionWithSets[]): PersonalRecord[] {
  const ordered = [...sessions].sort(
    (a, b) => Date.parse(a.session.startedAt) - Date.parse(b.session.startedAt),
  );
  const best = new Map<string, PersonalRecord>();
  const consider = (rec: PersonalRecord) => {
    const key = `${rec.exerciseId}|${rec.kind}`;
    const prev = best.get(key);
    if (!prev || rec.value > prev.value) best.set(key, rec);
  };
  for (const { session, sets } of ordered) {
    const achievedOn = localDateOf(session.startedAt);
    for (const s of workingSets(sets)) {
      if (!recordsApply(s.exerciseId)) continue;
      const reps = s.reps ?? 0;
      const weight = s.weightKg ?? 0;
      if (weight > 0) {
        if (e1rmApplies(s.exerciseId))
          consider({
            exerciseId: s.exerciseId,
            kind: "e1rm",
            value: estimate1RM(weight, reps),
            weightKg: weight,
            reps,
            achievedOn,
            sessionId: session.id,
          });
        consider({
          exerciseId: s.exerciseId,
          kind: "weight",
          value: weight,
          weightKg: weight,
          reps,
          achievedOn,
          sessionId: session.id,
        });
      } else {
        consider({
          exerciseId: s.exerciseId,
          kind: "reps_at_weight",
          value: reps,
          weightKg: null,
          reps,
          achievedOn,
          sessionId: session.id,
        });
      }
    }
  }
  const kindOrder: Record<PersonalRecord["kind"], number> = { e1rm: 0, weight: 1, reps_at_weight: 2 };
  return [...best.values()].sort(
    (a, b) => a.exerciseId.localeCompare(b.exerciseId) || kindOrder[a.kind] - kindOrder[b.kind],
  );
}
