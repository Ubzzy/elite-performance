import { describe, expect, it } from "vitest";

import { getExercise, suggestNext } from "@/lib/domain/training";
import type { Exercise, PlannedExercise, SessionWithSets, WorkoutSession, WorkoutSet } from "@/lib/types";

import {
  appendSet,
  carryForward,
  weightStart,
  describeTarget,
  exerciseStats,
  formatClock,
  formatLoadVolume,
  formatMinutes,
  formatRest,
  formatSetResult,
  groupByExercise,
  historyExcluding,
  newPersonalRecords,
  prefillSets,
  prefillValues,
  missingLoad,
  previousForIndex,
  previousSets,
  renumber,
  summarizeSession,
  tracksEffort,
  weightStep,
  type SetContext,
  planForSlots,
  swapRemainingSets,
} from "./workout";

const bench = getExercise("barbell-bench-press") as Exercise;
const zone2 = getExercise("zone2-bike") as Exercise;
const mobility = getExercise("hip-90-90") as Exercise;

const planned: PlannedExercise = {
  exerciseId: "barbell-bench-press",
  sets: 3,
  repMin: 6,
  repMax: 10,
  targetRir: 2,
  restSeconds: 120,
};

function session(id: string, startedAt: string, patch: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id,
    userId: "u",
    programId: null,
    dayKey: null,
    title: "Upper",
    startedAt,
    completedAt: null,
    notes: null,
    exerciseNotes: {},
    ...patch,
  };
}

let counter = 0;
function set(patch: Partial<WorkoutSet>): WorkoutSet {
  counter += 1;
  return {
    id: `set-${counter}`,
    sessionId: "s",
    userId: "u",
    exerciseId: "barbell-bench-press",
    exerciseOrder: 0,
    setNumber: 1,
    weightKg: 80,
    reps: 8,
    rir: 2,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...patch,
  };
}

function ctx(): SetContext {
  let n = 0;
  return { sessionId: "now", userId: "u", nowIso: "2026-12-26T10:00:00.000Z", newId: () => `new-${++n}` };
}

describe("formatting", () => {
  it("formats rest, clocks and durations", () => {
    expect(formatRest(45)).toBe("45 s");
    expect(formatRest(90)).toBe("1:30");
    expect(formatRest(120)).toBe("2 min");
    expect(formatRest(0)).toBe("No rest");
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(-4)).toBe("0:00");
    expect(formatMinutes(42)).toBe("42 min");
    expect(formatMinutes(65)).toBe("1 h 5 min");
    expect(formatMinutes(120)).toBe("2 h");
  });

  it("formats volume and set results in the user's units", () => {
    expect(formatLoadVolume(12480, "metric")).toBe("12,480 kg");
    expect(formatLoadVolume(1000, "imperial")).toBe("2,205 lb");
    expect(formatSetResult({ weightKg: 80, reps: 8 }, "metric")).toBe("80 kg × 8");
    expect(formatSetResult({ weightKg: 80, reps: 8 }, "imperial")).toBe("176.4 lb × 8");
    // A dumbbell in each hand: the weight reads as per dumbbell.
    expect(formatSetResult({ weightKg: 20, reps: 10 }, "metric", { loadCount: 2 })).toBe("20 kg each × 10");
    expect(formatSetResult({ weightKg: 20, reps: 10 }, "metric", { loadCount: 1 })).toBe("20 kg × 10");
    expect(formatSetResult({ weightKg: null, reps: 12 }, "metric")).toBe("12 reps");
    expect(formatSetResult({ weightKg: null, reps: 25 }, "metric", { measure: "minutes" })).toBe("25 min");
    expect(formatSetResult({ weightKg: null, reps: 30 }, "metric", { measure: "seconds" })).toBe("30 s");
    expect(formatSetResult({ weightKg: 32, reps: 40 }, "metric", { measure: "metres" })).toBe("32 kg × 40 m");
    // A stretch logged as 8 reps before it became a hold still reads as reps.
    expect(
      formatSetResult({ weightKg: null, reps: 8 }, "metric", { measure: "seconds", legacyRepsBelow: 15 }),
    ).toBe("8 reps");
    expect(
      formatSetResult({ weightKg: null, reps: 30 }, "metric", { measure: "seconds", legacyRepsBelow: 15 }),
    ).toBe("30 s");
  });

  it("describes targets and hides RIR for mobility and conditioning", () => {
    expect(describeTarget(planned, bench)).toEqual({ volume: "3 × 6–10", effort: "2 RIR", rest: "2 min" });
    const cardio = { ...planned, exerciseId: zone2.id, sets: 1, repMin: 20, repMax: 30, restSeconds: 0 };
    expect(describeTarget(cardio, zone2)).toEqual({ volume: "1 × 20–30 min", effort: null, rest: "No rest" });
    expect(tracksEffort(mobility)).toBe(false);
    expect(tracksEffort(bench)).toBe(true);
  });

  it("picks plate-friendly weight steps", () => {
    expect(weightStep(bench, "metric")).toBe(2.5);
    expect(weightStep(getExercise("dumbbell-curl"), "metric")).toBe(2);
    expect(weightStep(undefined, "metric")).toBe(2.5);
    expect(weightStep(bench, "imperial")).toBe(5);
    expect(weightStep(getExercise("leg-press"), "imperial")).toBe(10);
  });
});

describe("previous performance", () => {
  const older = {
    session: session("old", "2026-12-01T10:00:00.000Z"),
    sets: [set({ setNumber: 1, weightKg: 75, reps: 8, sessionId: "old" })],
  };
  const recent = {
    session: session("recent", "2026-12-08T10:00:00.000Z"),
    sets: [
      set({ setNumber: 2, weightKg: 80, reps: 7, sessionId: "recent" }),
      set({ setNumber: 1, weightKg: 80, reps: 8, sessionId: "recent" }),
      set({ setNumber: 0, weightKg: 40, reps: 10, isWarmup: true, sessionId: "recent" }),
      set({ setNumber: 3, weightKg: 80, reps: 6, completed: false, sessionId: "recent" }),
    ],
  };
  const current = {
    session: session("now", "2026-12-26T10:00:00.000Z"),
    sets: [set({ setNumber: 1, weightKg: 82.5, reps: 8, sessionId: "now" })],
  };

  it("uses the latest other session's completed working sets in set order", () => {
    const prev = previousSets([older, current, recent], "barbell-bench-press", "now");
    expect(prev.map((s) => [s.setNumber, s.reps])).toEqual([
      [1, 8],
      [2, 7],
    ]);
    expect(previousForIndex(prev, 0)?.reps).toBe(8);
    expect(previousForIndex(prev, 5)?.reps).toBe(7);
    expect(previousForIndex([], 0)).toBeNull();
  });

  it("excludes the current session and later sessions", () => {
    expect(historyExcluding([older, recent, current], "now").map((h) => h.session.id)).toEqual([
      "old",
      "recent",
    ]);
    expect(
      historyExcluding([older, recent, current], "recent", recent.session.startedAt).map((h) => h.session.id),
    ).toEqual(["old"]);
  });

  it("summarises best e1RM and last performance", () => {
    const stats = exerciseStats([older, recent], "barbell-bench-press");
    expect(stats.bestE1rm?.weightKg).toBe(80);
    expect(stats.bestE1rm?.reps).toBe(8);
    expect(stats.last?.session.id).toBe("recent");
    expect(stats.last?.sets).toHaveLength(2);
  });
});

describe("prefill", () => {
  it("prefills planned sets with the suggested load and rep target", () => {
    const history: SessionWithSets[] = [
      {
        session: session("h", "2026-12-20T10:00:00.000Z"),
        sets: [1, 2, 3].map((n) => set({ setNumber: n, weightKg: 80, reps: 10, rir: 2, sessionId: "h" })),
      },
    ];
    const suggestion = suggestNext(planned, history, bench);
    expect(suggestion.action).toBe("increase_load");
    const sets = prefillSets(planned, bench, suggestion, 2, ctx());
    expect(sets).toHaveLength(3);
    expect(sets.map((s) => s.setNumber)).toEqual([1, 2, 3]);
    expect(sets[0]).toMatchObject({
      sessionId: "now",
      exerciseId: "barbell-bench-press",
      exerciseOrder: 2,
      weightKg: 82.5,
      reps: 6,
      completed: false,
      isWarmup: false,
      rir: planned.targetRir,
    });
    expect(new Set(sets.map((s) => s.id)).size).toBe(3);
  });

  it("leaves load empty on a first session and for unloaded work", () => {
    const first = suggestNext(planned, [], bench);
    expect(prefillValues(planned, bench, first)).toEqual({ weightKg: null, reps: 6, rir: planned.targetRir });
    const cardio = { ...planned, exerciseId: zone2.id, sets: 1, repMin: 20, repMax: 30 };
    expect(prefillValues(cardio, zone2, null)).toEqual({ weightKg: null, reps: 20, rir: null });
  });

  it("appends a set copying the last one", () => {
    const existing = [
      set({ setNumber: 1, weightKg: 60, reps: 10 }),
      set({ setNumber: 2, weightKg: 62.5, reps: 9 }),
    ];
    const added = appendSet(existing, { ...existing[0] }, ctx());
    expect(added).toMatchObject({ setNumber: 3, weightKg: 62.5, reps: 9, completed: false, rir: 2 });
  });

  it("carries a changed load forward to untouched later sets only", () => {
    const a = set({ setNumber: 1, weightKg: 82.5, completed: true });
    const b = set({ setNumber: 2, weightKg: 80, completed: false });
    const c = set({ setNumber: 3, weightKg: 80, completed: false });
    const d = set({ setNumber: 4, weightKg: 80, completed: false, exerciseOrder: 1 });
    const changed = carryForward([a, b, c, d], a, new Set([c.id]));
    expect(changed.map((s) => [s.id, s.weightKg])).toEqual([[b.id, 82.5]]);
    expect(carryForward([a, b], { ...a, isWarmup: true }, new Set())).toEqual([]);
  });

  it("carries the reps just done forward too, so the next set repeats it", () => {
    const a = set({ setNumber: 1, weightKg: 80, reps: 7, completed: true });
    const b = set({ setNumber: 2, weightKg: 80, reps: 8, completed: false });
    expect(carryForward([a, b], a, new Set()).map((s) => [s.weightKg, s.reps])).toEqual([[80, 7]]);
    // Nothing to change when the next set already matches.
    expect(carryForward([a, { ...b, reps: 7 }], a, new Set())).toEqual([]);
  });

  it("starts an empty weight at the bar for barbell lifts, otherwise four steps in", () => {
    const bar = { loadIncrementKg: 2.5, equipment: ["barbell", "bench"] } as never;
    const db = { loadIncrementKg: 2, equipment: ["dumbbell"] } as never;
    expect(weightStart(bar, "metric")).toBe(20);
    expect(weightStart(bar, "imperial")).toBe(45);
    expect(weightStart(db, "metric")).toBe(8);
    expect(weightStart(undefined, "metric")).toBe(10);
  });

  it("renumbers sets after a removal", () => {
    const sets = renumber([set({ setNumber: 3 }), set({ setNumber: 1 })]);
    expect(sets.map((s) => s.setNumber)).toEqual([1, 2]);
  });
});

describe("summaries and records", () => {
  it("groups sets by exercise slot", () => {
    const groups = groupByExercise([
      set({ exerciseOrder: 1, setNumber: 2, exerciseId: "lat-pulldown" }),
      set({ exerciseOrder: 0, setNumber: 1 }),
      set({ exerciseOrder: 1, setNumber: 1, exerciseId: "lat-pulldown", substitutedFrom: "pull-up" }),
    ]);
    expect(groups.map((g) => [g.order, g.exerciseId, g.sets.length, g.substitutedFrom])).toEqual([
      [0, "barbell-bench-press", 1, null],
      [1, "lat-pulldown", 2, "pull-up"],
    ]);
  });

  it("summarises duration, sets and volume (warm-ups and open sets excluded from volume)", () => {
    const s = session("x", "2026-12-26T10:00:00.000Z", { completedAt: "2026-12-26T10:52:30.000Z" });
    const summary = summarizeSession(s, [
      set({ weightKg: 100, reps: 5 }),
      set({ weightKg: 100, reps: 5 }),
      set({ weightKg: 50, reps: 5, isWarmup: true }),
      set({ weightKg: 100, reps: 5, completed: false }),
    ]);
    expect(summary).toEqual({
      durationMinutes: 53,
      completedSets: 3,
      workingSets: 2,
      volumeKg: 1000,
      exercises: 1,
    });
    expect(summarizeSession(session("y", "2026-12-26T10:00:00.000Z"), []).durationMinutes).toBeNull();
  });

  it("reports only records that beat earlier sessions", () => {
    const before = [
      {
        session: session("a", "2026-12-01T10:00:00.000Z"),
        sets: [set({ sessionId: "a", weightKg: 80, reps: 8 })],
      },
    ];
    const current = {
      session: session("b", "2026-12-26T10:00:00.000Z"),
      sets: [
        set({ sessionId: "b", weightKg: 85, reps: 6 }),
        set({ sessionId: "b", exerciseId: "lat-pulldown", weightKg: 60, reps: 10 }),
      ],
    };
    const prs = newPersonalRecords(before, current);
    // 85 × 6 → e1RM 102 beats 80 × 8 → 101.3; heavier weight too. Lat pulldown has no history: not a PR.
    expect(prs.map((r) => [r.exerciseId, r.kind])).toEqual([
      ["barbell-bench-press", "e1rm"],
      ["barbell-bench-press", "weight"],
    ]);
    expect(
      newPersonalRecords(before, { ...current, sets: [set({ sessionId: "b", weightKg: 70, reps: 8 })] }),
    ).toEqual([]);
  });
});

describe("missingLoad", () => {
  const base = { completed: true, isWarmup: false, weightKg: null };
  it("flags a completed working set of a loaded exercise with no weight", () => {
    expect(missingLoad(base, true)).toBe(true);
  });
  it("ignores sets with a weight, unfinished sets, warm-ups and unloaded exercises", () => {
    expect(missingLoad({ ...base, weightKg: 90 }, true)).toBe(false);
    expect(missingLoad({ ...base, weightKg: 0 }, true)).toBe(false);
    expect(missingLoad({ ...base, completed: false }, true)).toBe(false);
    expect(missingLoad({ ...base, isWarmup: true }, true)).toBe(false);
    expect(missingLoad(base, false)).toBe(false);
  });
});

describe("swapping the sets left in an exercise", () => {
  const base = (
    id: string,
    order: number,
    setNumber: number,
    patch: Partial<WorkoutSet> = {},
  ): WorkoutSet => ({
    id,
    sessionId: "s1",
    userId: "u",
    exerciseId: order === 0 ? "barbell-bench-press" : order === 1 ? "barbell-row" : "plank",
    exerciseOrder: order,
    setNumber,
    weightKg: 80,
    reps: 8,
    rir: 2,
    completed: false,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-12-27T10:00:00.000Z",
    ...patch,
  });
  const values = { weightKg: 30, reps: 10, rir: 2 };
  const stamp = "2026-12-27T10:30:00.000Z";

  it("swaps in place when nothing is logged yet", () => {
    const sets = [base("a", 0, 1), base("b", 0, 2), base("c", 1, 1)];
    const changed = swapRemainingSets(sets, 0, "dumbbell-bench-press", "barbell-bench-press", values, stamp);
    expect(changed.map((s) => [s.id, s.exerciseOrder, s.exerciseId, s.substitutedFrom])).toEqual([
      ["a", 0, "dumbbell-bench-press", "barbell-bench-press"],
      ["b", 0, "dumbbell-bench-press", "barbell-bench-press"],
    ]);
  });

  it("keeps logged sets on their exercise and moves the rest to a new slot right after it", () => {
    const sets = [
      base("a", 0, 1, { completed: true }),
      base("b", 0, 2),
      base("c", 0, 3),
      base("d", 1, 1),
      base("e", 2, 1),
    ];
    const changed = swapRemainingSets(sets, 0, "dumbbell-bench-press", "barbell-bench-press", values, stamp);
    const byId = new Map(changed.map((s) => [s.id, s]));
    expect(byId.has("a")).toBe(false); // the logged set is untouched
    expect(byId.get("b")).toMatchObject({
      exerciseOrder: 1,
      setNumber: 1,
      exerciseId: "dumbbell-bench-press",
      weightKg: 30,
    });
    expect(byId.get("c")).toMatchObject({
      exerciseOrder: 1,
      setNumber: 2,
      substitutedFrom: "barbell-bench-press",
    });
    expect(byId.get("d")).toMatchObject({ exerciseOrder: 2, exerciseId: "barbell-row" });
    expect(byId.get("e")).toMatchObject({ exerciseOrder: 3, exerciseId: "plank" });
    // Same ids: the queue sends them as plain upserts, so the swap works offline.
    expect(changed.every((s) => s.updatedAt === stamp)).toBe(true);
  });

  it("does nothing when every set is logged", () => {
    const sets = [base("a", 0, 1, { completed: true })];
    expect(swapRemainingSets(sets, 0, "dumbbell-bench-press", "barbell-bench-press", values, stamp)).toEqual(
      [],
    );
  });

  it("keeps the link to the planned exercise when a continuation slot is swapped back", () => {
    const sets = [
      base("b", 1, 1, { exerciseId: "dumbbell-bench-press", substitutedFrom: "barbell-bench-press" }),
    ];
    const [b] = swapRemainingSets(sets, 1, "barbell-bench-press", "barbell-bench-press", values, stamp, true);
    expect(b!.substitutedFrom).toBe("barbell-bench-press");
  });

  it("lines later slots up with the plan after a split", () => {
    const planned = [
      { exerciseId: "barbell-bench-press" },
      { exerciseId: "barbell-row" },
      { exerciseId: "plank" },
    ];
    const slots = [
      { order: 0, substitutedFrom: null },
      { order: 1, substitutedFrom: "barbell-bench-press" }, // rest of the bench, swapped
      { order: 2, substitutedFrom: null },
      { order: 3, substitutedFrom: null },
    ];
    const plan = planForSlots(slots, planned, (p) => p.exerciseId);
    expect([0, 1, 2, 3].map((o) => plan.get(o)?.exerciseId)).toEqual([
      "barbell-bench-press",
      "barbell-bench-press",
      "barbell-row",
      "plank",
    ]);
  });
});
