/**
 * Creating a workout session from a plan day: fetch recent history for the
 * prefill suggestions (tolerating failures, e.g. offline), build every planned
 * set, queue the writes and prime the logger.
 */
import type { DataStore } from "@/lib/data/store";
import { getExercise, suggestNext } from "@/lib/domain/training";
import type { PlanDay, Program, SessionWithSets, WorkoutSession, WorkoutSet, UnitSystem } from "@/lib/types";

import { primeSession } from "./session-cache";
import { prefillSets, tracksEffort } from "./workout";

export async function createSessionFromDay(
  store: DataStore,
  program: Program | null,
  day: PlanDay,
  opts: { newId: () => string; now: Date; units?: UnitSystem },
): Promise<{ session: WorkoutSession; sets: WorkoutSet[]; histories: Record<string, SessionWithSets[]> }> {
  const ids = [...new Set(day.exercises.map((e) => e.exerciseId))];
  const results = await Promise.all(
    ids.map((id) =>
      store
        .listExerciseHistory(id, 20)
        .then((h) => [id, h] as const)
        .catch(() => [id, [] as SessionWithSets[]] as const),
    ),
  );
  const histories: Record<string, SessionWithSets[]> = Object.fromEntries(results);

  const nowIso = opts.now.toISOString();
  const session: WorkoutSession = {
    id: opts.newId(),
    userId: store.userId,
    programId: program?.id ?? null,
    dayKey: day.key,
    title: day.title,
    startedAt: nowIso,
    completedAt: null,
    notes: null,
    exerciseNotes: {},
  };
  const ctx = { sessionId: session.id, userId: store.userId, nowIso, newId: opts.newId };
  const sets = day.exercises.flatMap((pe, order) => {
    const exercise = getExercise(pe.exerciseId);
    const suggestion =
      exercise && tracksEffort(exercise)
        ? suggestNext(pe, histories[pe.exerciseId] ?? [], exercise, opts.units)
        : null;
    return prefillSets(pe, exercise, suggestion, order, ctx);
  });
  primeSession({ session, sets, histories });
  return { session, sets, histories };
}
