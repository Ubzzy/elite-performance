/**
 * Personal-record timeline and per-session muscle breakdowns for the
 * progress and workout-summary screens. Pure and framework-free.
 */
import { e1rmApplies, estimate1RM, recordsApply, volumeFromSets, workingSets } from "@/lib/domain/training";
import { localDateOf } from "@/lib/data/store";
import type { MuscleGroup, PersonalRecord, SessionWithSets, WorkoutSet } from "@/lib/types";

export type RecordKind = PersonalRecord["kind"];

export interface RecordValue {
  kind: RecordKind;
  /** kg for e1rm/weight, reps for reps_at_weight. */
  value: number;
  /** The best before this session, same unit as `value`. */
  previous: number;
}

/** One session in which an exercise set at least one record. */
export interface RecordEvent {
  /** Local date of the session (YYYY-MM-DD). */
  date: string;
  sessionId: string;
  exerciseId: string;
  /** The set that produced the headline record (best e1RM, else heaviest, else most reps). */
  weightKg: number | null;
  reps: number;
  records: RecordValue[];
}

interface Bests {
  e1rm?: { value: number; set: WorkoutSet };
  weight?: { value: number; set: WorkoutSet };
  reps_at_weight?: { value: number; set: WorkoutSet };
}

/** Best result of each record kind for one exercise within one session's sets. */
function sessionBests(sets: WorkoutSet[]): Bests {
  const out: Bests = {};
  for (const s of sets) {
    if (!recordsApply(s.exerciseId)) continue;
    const reps = s.reps ?? 0;
    const weight = s.weightKg ?? 0;
    if (weight > 0) {
      const e1 = estimate1RM(weight, reps);
      if (e1rmApplies(s.exerciseId) && (!out.e1rm || e1 > out.e1rm.value)) out.e1rm = { value: e1, set: s };
      if (!out.weight || weight > out.weight.value) out.weight = { value: weight, set: s };
    } else if (!out.reps_at_weight || reps > out.reps_at_weight.value) {
      out.reps_at_weight = { value: reps, set: s };
    }
  }
  return out;
}

const KINDS: RecordKind[] = ["e1rm", "weight", "reps_at_weight"];

/**
 * Every time a record was broken, oldest first. Sessions are walked in
 * chronological order with a running best per exercise and record kind; an
 * event is emitted when a session's best strictly beats the running best.
 * The first session with an exercise sets the baseline and is not an event
 * (there was nothing to beat), so nothing is called a record without a real
 * comparison. Only completed working sets count.
 *
 * `dateOf` maps a session to its local calendar date.
 */
export function recordTimeline(
  sessions: readonly SessionWithSets[],
  dateOf: (s: SessionWithSets) => string = (s) => localDateOf(s.session.startedAt),
): RecordEvent[] {
  const ordered = sessions
    .filter((s) => s.session.completedAt)
    .sort((a, b) => Date.parse(a.session.startedAt) - Date.parse(b.session.startedAt));
  const running = new Map<string, number>();
  const events: RecordEvent[] = [];
  for (const s of ordered) {
    const byExercise = new Map<string, WorkoutSet[]>();
    for (const set of workingSets(s.sets)) {
      const list = byExercise.get(set.exerciseId) ?? [];
      list.push(set);
      byExercise.set(set.exerciseId, list);
    }
    for (const [exerciseId, sets] of [...byExercise.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const bests = sessionBests(sets);
      const records: RecordValue[] = [];
      let headline: WorkoutSet | null = null;
      for (const kind of KINDS) {
        const best = bests[kind];
        if (!best) continue;
        const key = `${exerciseId}|${kind}`;
        const prev = running.get(key);
        if (prev !== undefined && best.value > prev) {
          records.push({ kind, value: best.value, previous: prev });
          headline ??= best.set;
        }
        if (prev === undefined || best.value > prev) running.set(key, best.value);
      }
      if (records.length > 0 && headline) {
        events.push({
          date: dateOf(s),
          sessionId: s.session.id,
          exerciseId,
          weightKg: headline.weightKg !== null && headline.weightKg > 0 ? headline.weightKg : null,
          reps: headline.reps ?? 0,
          records,
        });
      }
    }
  }
  return events;
}

export interface MuscleShare {
  muscle: MuscleGroup;
  /** Weighted working sets: primary muscles 1, secondary 0.5. */
  sets: number;
}

/**
 * Weighted working sets per muscle for one session (completed, non-warm-up
 * sets; primary muscles count 1, secondary 0.5), largest first.
 */
export function muscleBreakdown(sets: readonly WorkoutSet[]): MuscleShare[] {
  const volume = volumeFromSets([...sets]);
  return (Object.entries(volume) as [MuscleGroup, number][])
    .filter(([, n]) => n > 0)
    .map(([muscle, n]) => ({ muscle, sets: n }))
    .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle));
}
