/**
 * Live personal-record detection for the workout logger.
 *
 * While a workout is in progress, each completed working set is compared with
 * the best the user had logged for that exercise before this session started
 * (the history the logger loaded up front), and with the sets already
 * completed earlier in this session. A set only counts as a "new best" when a
 * real earlier result exists to beat: a first-ever exposure is never called a
 * record, matching newPersonalRecords and recentPersonalRecords.
 *
 * Pure and framework-free.
 */
import {
  e1rmApplies,
  estimate1RM,
  recordsApply,
  findPersonalRecords,
  workingSets,
} from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import type { SessionWithSets, UnitSystem, WorkoutSet } from "@/lib/types";

export type LivePrKind = "e1rm" | "weight" | "reps";

export interface ExerciseBests {
  /** Best Epley estimate (kg) from loaded working sets, or null when none. */
  e1rmKg: number | null;
  /** Heaviest load (kg) in a working set, or null when none. */
  weightKg: number | null;
  /** Most reps in an unloaded working set, or null when none. */
  reps: number | null;
}

export interface LivePr {
  setId: string;
  exerciseId: string;
  kinds: LivePrKind[];
  /** The values that were beaten (kg for e1rm/weight, reps for reps). */
  previous: Partial<Record<LivePrKind, number>>;
  /** The new values (same units as `previous`). */
  value: Partial<Record<LivePrKind, number>>;
}

const EMPTY: ExerciseBests = { e1rmKg: null, weightKg: null, reps: null };

/** Bests for one exercise from earlier sessions (completed working sets only). */
export function bestsFromHistory(history: readonly SessionWithSets[], exerciseId: string): ExerciseBests {
  const relevant = history
    .map((h) => ({ session: h.session, sets: workingSets(h.sets, exerciseId) }))
    .filter((h) => h.sets.length > 0);
  if (relevant.length === 0) return { ...EMPTY };
  const records = findPersonalRecords(relevant).filter((r) => r.exerciseId === exerciseId);
  const of = (kind: "e1rm" | "weight" | "reps_at_weight") =>
    records.find((r) => r.kind === kind)?.value ?? null;
  return { e1rmKg: of("e1rm"), weightKg: of("weight"), reps: of("reps_at_weight") };
}

function isLoaded(set: Pick<WorkoutSet, "weightKg">): boolean {
  return set.weightKg !== null && set.weightKg > 0;
}

/**
 * Compares one completed working set with the bests so far. Returns the
 * record kinds it beats (empty when none). Values must strictly exceed an
 * existing best; a missing best means there is nothing to beat.
 */
export function beatsBests(
  set: Pick<WorkoutSet, "weightKg" | "reps" | "completed" | "isWarmup">,
  bests: ExerciseBests,
): LivePrKind[] {
  if (!set.completed || set.isWarmup || set.reps === null || !(set.reps > 0)) return [];
  const kinds: LivePrKind[] = [];
  if (isLoaded(set)) {
    const weight = set.weightKg as number;
    const e1rm = estimate1RM(weight, set.reps);
    if (bests.e1rmKg !== null && e1rm > bests.e1rmKg) kinds.push("e1rm");
    if (bests.weightKg !== null && weight > bests.weightKg) kinds.push("weight");
  } else if (bests.reps !== null && set.reps > bests.reps) {
    kinds.push("reps");
  }
  return kinds;
}

/** Bests after folding in one more completed working set. */
function fold(bests: ExerciseBests, set: Pick<WorkoutSet, "weightKg" | "reps">): ExerciseBests {
  const reps = set.reps ?? 0;
  if (!(reps > 0)) return bests;
  if (isLoaded(set)) {
    const weight = set.weightKg as number;
    const e1rm = estimate1RM(weight, reps);
    return {
      ...bests,
      e1rmKg: bests.e1rmKg === null ? e1rm : Math.max(bests.e1rmKg, e1rm),
      weightKg: bests.weightKg === null ? weight : Math.max(bests.weightKg, weight),
    };
  }
  return { ...bests, reps: bests.reps === null ? reps : Math.max(bests.reps, reps) };
}

/**
 * Live records for every completed working set in the current session.
 *
 * `histories` maps exercise id → earlier sessions (loaded before this
 * session; the current session must not be included). Exercises whose
 * history hasn't loaded yet (undefined) are skipped, so nothing is called a
 * record before the comparison is known. Within the session, sets are taken
 * in workout order, and a set must also beat the earlier sets of this
 * session, so a repeat of the same weight × reps isn't badged twice.
 */
export function liveRecords(
  sets: readonly WorkoutSet[],
  histories: Readonly<Record<string, readonly SessionWithSets[] | undefined>>,
): Map<string, LivePr> {
  const out = new Map<string, LivePr>();
  const ordered = [...sets].sort((a, b) => a.exerciseOrder - b.exerciseOrder || a.setNumber - b.setNumber);
  const running = new Map<string, { pre: ExerciseBests; now: ExerciseBests }>();
  for (const set of ordered) {
    if (!set.completed || set.isWarmup || set.reps === null || !(set.reps > 0)) continue;
    const history = histories[set.exerciseId];
    if (history === undefined || !recordsApply(set.exerciseId)) continue;
    let state = running.get(set.exerciseId);
    if (!state) {
      const pre = bestsFromHistory(history, set.exerciseId);
      state = { pre, now: pre };
      running.set(set.exerciseId, state);
    }
    const kinds = beatsBests(set, state.now).filter((k) => k !== "e1rm" || e1rmApplies(set.exerciseId));
    if (kinds.length > 0) {
      const previous: LivePr["previous"] = {};
      const value: LivePr["value"] = {};
      for (const k of kinds) {
        if (k === "e1rm") {
          previous.e1rm = state.pre.e1rmKg ?? undefined;
          value.e1rm = estimate1RM(set.weightKg as number, set.reps);
        } else if (k === "weight") {
          previous.weight = state.pre.weightKg ?? undefined;
          value.weight = set.weightKg as number;
        } else {
          previous.reps = state.pre.reps ?? undefined;
          value.reps = set.reps;
        }
      }
      out.set(set.id, { setId: set.id, exerciseId: set.exerciseId, kinds, previous, value });
    }
    state.now = fold(state.now, set);
  }
  return out;
}

/**
 * One line for the logger showing the standing record before this session,
 * e.g. "Heaviest 100 kg · est. 1RM 116.7 kg". Null when there is no record yet.
 */
export function bestsSummary(bests: ExerciseBests, units: UnitSystem): string | null {
  const parts: string[] = [];
  if (bests.weightKg !== null) parts.push(`Heaviest ${formatWeight(bests.weightKg, units)}`);
  if (bests.e1rmKg !== null) parts.push(`est. 1RM ${formatWeight(Math.round(bests.e1rmKg * 2) / 2, units)}`);
  if (bests.reps !== null) parts.push(`${bests.reps} ${bests.reps === 1 ? "rep" : "reps"} without load`);
  return parts.length > 0 ? parts.join(" · ") : null;
}
