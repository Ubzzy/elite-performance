import { describe, expect, it } from "vitest";

import type { DataStore } from "@/lib/data/store";
import type { PlanDay, Program, SessionWithSets } from "@/lib/types";

import { takePrimedSession } from "./session-cache";
import { createSessionFromDay } from "./start";

const day: PlanDay = {
  key: "upper-a",
  weekday: 1,
  kind: "training",
  title: "Upper A",
  focus: "Push and pull",
  warmup: [],
  estimatedMinutes: 55,
  exercises: [
    { exerciseId: "barbell-bench-press", sets: 3, repMin: 6, repMax: 10, targetRir: 2, restSeconds: 120 },
    { exerciseId: "lat-pulldown", sets: 2, repMin: 8, repMax: 12, targetRir: 2, restSeconds: 90 },
    {
      exerciseId: "zone2-bike",
      sets: 1,
      repMin: 20,
      repMax: 30,
      targetRir: 4,
      restSeconds: 0,
      note: "Reps are minutes.",
    },
  ],
};

const program = { id: "prog-1", userId: "u1", isActive: true, createdAt: "", plan: {} } as unknown as Program;

const benchHistory: SessionWithSets[] = [
  {
    session: {
      id: "old",
      userId: "u1",
      programId: "prog-1",
      dayKey: "upper-a",
      title: "Upper A",
      startedAt: "2026-12-20T10:00:00.000Z",
      completedAt: "2026-12-20T11:00:00.000Z",
      notes: null,
      exerciseNotes: {},
    },
    sets: [1, 2, 3].map((n) => ({
      id: `b${n}`,
      sessionId: "old",
      userId: "u1",
      exerciseId: "barbell-bench-press",
      exerciseOrder: 0,
      setNumber: n,
      weightKg: 80,
      reps: 10,
      rir: 2,
      completed: true,
      isWarmup: false,
      substitutedFrom: null,
      updatedAt: "",
    })),
  },
];

function fakeStore(): DataStore {
  return {
    userId: "u1",
    listExerciseHistory: async (id: string) => {
      if (id === "lat-pulldown") throw new Error("offline");
      return id === "barbell-bench-press" ? benchHistory : [];
    },
  } as unknown as DataStore;
}

describe("createSessionFromDay", () => {
  it("builds a session with every planned set, prefilled from progression, and primes the logger", async () => {
    let n = 0;
    const now = new Date("2026-12-27T09:30:00.000Z");
    const result = await createSessionFromDay(fakeStore(), program, day, { newId: () => `id-${++n}`, now });

    expect(result.session).toMatchObject({
      userId: "u1",
      programId: "prog-1",
      dayKey: "upper-a",
      title: "Upper A",
      startedAt: now.toISOString(),
      completedAt: null,
    });
    expect(result.sets).toHaveLength(6);
    expect(new Set(result.sets.map((s) => s.id)).size).toBe(6);
    expect(result.sets.every((s) => s.sessionId === result.session.id && !s.completed)).toBe(true);

    const bench = result.sets.filter((s) => s.exerciseOrder === 0);
    // Every set hit 10 reps at 80 kg with 2 RIR → progress to 82.5 kg, back to the bottom of the range.
    expect(bench.map((s) => [s.weightKg, s.reps])).toEqual([
      [82.5, 6],
      [82.5, 6],
      [82.5, 6],
    ]);
    // History failed (offline): treated as a first session, no load guessed.
    const pulldown = result.sets.filter((s) => s.exerciseOrder === 1);
    expect(pulldown.map((s) => [s.weightKg, s.reps])).toEqual([
      [null, 8],
      [null, 8],
    ]);
    // Conditioning logs minutes; no load.
    expect(result.sets.filter((s) => s.exerciseOrder === 2).map((s) => [s.weightKg, s.reps])).toEqual([
      [null, 20],
    ]);

    const primed = takePrimedSession(result.session.id);
    expect(primed?.sets).toHaveLength(6);
    expect(primed?.histories["lat-pulldown"]).toEqual([]);
    expect(takePrimedSession(result.session.id)).toBeNull();
  });
});
