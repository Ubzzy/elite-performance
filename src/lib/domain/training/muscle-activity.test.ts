import { describe, expect, it } from "vitest";

import { MUSCLE_GROUPS } from "@/lib/types";
import type { SessionWithSets, WorkoutSet } from "@/lib/types";

import {
  activityLevel,
  computeMuscleActivity,
  emptyActivityMap,
  exercisesForMuscle,
  formatSets,
  intensityToLevel,
  LEVEL_INTENSITY,
  muscleHistory,
  muscleRecommendation,
  rangeFor,
  sessionDate,
  toIntensities,
  undertrained,
  weeklySets,
} from "./muscle-activity";
import { getExercise } from "./exercises";
import { volumeTargetFor } from "./volume";

/** Local wall-clock time -> ISO string, so tests behave the same in every time zone. */
function at(y: number, month: number, d: number, h = 18, min = 0): string {
  return new Date(y, month - 1, d, h, min).toISOString();
}

let setCounter = 0;

function sets(exerciseId: string, count: number, extra: Partial<WorkoutSet> = {}): WorkoutSet[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `set-${++setCounter}`,
    sessionId: "x",
    userId: "u1",
    exerciseId,
    exerciseOrder: 0,
    setNumber: i + 1,
    weightKg: 50,
    reps: 8,
    rir: 2,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...extra,
  }));
}

function session(
  id: string,
  startedAt: string,
  workSets: WorkoutSet[],
  opts: { title?: string; completed?: boolean } = {},
): SessionWithSets {
  return {
    session: {
      id,
      userId: "u1",
      programId: null,
      dayKey: null,
      title: opts.title ?? `Session ${id}`,
      startedAt,
      completedAt: opts.completed === false ? null : startedAt,
      notes: null,
      exerciseNotes: {},
    },
    sets: workSets.map((s) => ({ ...s, sessionId: id })),
  };
}

const WEEK = { from: "2026-12-21", to: "2026-12-27" };

describe("rangeFor", () => {
  it("starts this week on Monday", () => {
    // Saturday 26 Dec 2026.
    const r = rangeFor("this_week", new Date(2026, 11, 26, 9));
    expect(r).toEqual({ from: "2026-12-21", to: "2026-12-26", days: 6, weeks: 6 / 7 });
  });

  it("treats Monday as a one-day week and Sunday as the seventh day", () => {
    expect(rangeFor("this_week", new Date(2026, 11, 21, 7))).toMatchObject({
      from: "2026-12-21",
      to: "2026-12-21",
      days: 1,
    });
    expect(rangeFor("this_week", new Date(2026, 11, 27, 23))).toMatchObject({
      from: "2026-12-21",
      to: "2026-12-27",
      days: 7,
      weeks: 1,
    });
  });

  it("covers the last 7 and 30 days inclusive of today, across month and year ends", () => {
    expect(rangeFor("last_7", new Date(2026, 11, 26))).toEqual({
      from: "2026-12-20",
      to: "2026-12-26",
      days: 7,
      weeks: 1,
    });
    expect(rangeFor("last_30", new Date(2027, 0, 3))).toEqual({
      from: "2026-12-05",
      to: "2027-01-03",
      days: 30,
      weeks: 30 / 7,
    });
  });
});

describe("computeMuscleActivity", () => {
  it("returns zeros for every muscle with no data", () => {
    const a = computeMuscleActivity([], WEEK);
    expect(Object.keys(a).sort()).toEqual([...MUSCLE_GROUPS].sort());
    for (const m of MUSCLE_GROUPS) {
      expect(a[m]).toEqual({ sets: 0, directSets: 0, sessions: 0, lastTrained: null, exercises: [] });
    }
  });

  it("weights primary muscles 1 set and secondary muscles 0.5", () => {
    // Bench: primary chest; secondary upper chest, front delts, triceps.
    const a = computeMuscleActivity([session("a", at(2026, 12, 22), sets("barbell-bench-press", 4))], WEEK);
    expect(a.chest).toMatchObject({ sets: 4, directSets: 4, sessions: 1, lastTrained: "2026-12-22" });
    expect(a.triceps).toMatchObject({ sets: 2, directSets: 0, sessions: 1 });
    expect(a.upper_chest.sets).toBe(2);
    expect(a.front_delts.sets).toBe(2);
    expect(a.quads.sets).toBe(0);
    expect(a.triceps.exercises).toEqual([{ exerciseId: "barbell-bench-press", sets: 4, role: "secondary" }]);
  });

  it("excludes warm-ups, incomplete sets, unknown exercises, conditioning and mobility", () => {
    const a = computeMuscleActivity(
      [
        session("a", at(2026, 12, 22), [
          ...sets("barbell-bench-press", 2, { isWarmup: true }),
          ...sets("barbell-bench-press", 1, { completed: false }),
          ...sets("mystery-lift", 3),
          ...sets("zone2-bike", 1),
          ...sets("hip-90-90", 2),
          ...sets("seated-leg-curl", 3),
        ]),
      ],
      WEEK,
    );
    expect(a.chest.sets).toBe(0);
    expect(a.chest.sessions).toBe(0);
    expect(a.hamstrings).toMatchObject({ sets: 3, directSets: 3, sessions: 1 });
    const trained = MUSCLE_GROUPS.filter((m) => a[m].sets > 0);
    expect(trained).toEqual(["hamstrings"]);
  });

  it("ignores unfinished sessions", () => {
    const a = computeMuscleActivity(
      [session("a", at(2026, 12, 22), sets("seated-leg-curl", 3), { completed: false })],
      WEEK,
    );
    expect(a.hamstrings.sets).toBe(0);
  });

  it("includes both range boundaries and excludes the days just outside", () => {
    const a = computeMuscleActivity(
      [
        session("before", at(2026, 12, 20, 23, 59), sets("seated-leg-curl", 5)),
        session("first", at(2026, 12, 21, 0, 1), sets("seated-leg-curl", 1)),
        session("last", at(2026, 12, 27, 23, 30), sets("seated-leg-curl", 2)),
        session("after", at(2026, 12, 28, 0, 1), sets("seated-leg-curl", 7)),
      ],
      WEEK,
    );
    expect(a.hamstrings).toMatchObject({ sets: 3, sessions: 2, lastTrained: "2026-12-27" });
  });

  it("counts sessions once per muscle and sorts exercises by sets", () => {
    const a = computeMuscleActivity(
      [
        session("a", at(2026, 12, 21), [...sets("lat-pulldown", 3), ...sets("barbell-bench-press", 2)]),
        session("b", at(2026, 12, 24), [...sets("lat-pulldown", 1), ...sets("dumbbell-curl", 4)]),
      ],
      WEEK,
    );
    // Biceps: pulldown secondary (4 sets -> 2) + curls primary (4).
    expect(a.biceps).toMatchObject({ sets: 6, directSets: 4, sessions: 2, lastTrained: "2026-12-24" });
    expect(a.biceps.exercises.map((e) => [e.exerciseId, e.sets, e.role])).toEqual([
      ["dumbbell-curl", 4, "primary"],
      ["lat-pulldown", 4, "secondary"],
    ]);
    expect(a.lats).toMatchObject({ sets: 4, sessions: 2 });
    expect(a.chest).toMatchObject({ sets: 2, sessions: 1, lastTrained: "2026-12-21" });
  });

  it("uses the local date of the session start", () => {
    const s = session("late", at(2026, 12, 21, 23, 45), sets("seated-leg-curl", 1));
    expect(sessionDate(s)).toBe("2026-12-21");
  });
});

describe("muscleHistory", () => {
  it("lists the latest finished sessions that trained the muscle, newest first", () => {
    const all = [
      session("a", at(2026, 12, 1), sets("barbell-bench-press", 3), { title: "Upper A" }),
      session("b", at(2026, 12, 3), sets("seated-leg-curl", 3), { title: "Lower A" }),
      session("c", at(2026, 12, 5), sets("barbell-bench-press", 2), { title: "Upper B" }),
      session("d", at(2026, 12, 6), sets("barbell-bench-press", 4), { completed: false }),
    ];
    expect(muscleHistory(all, "triceps")).toEqual([
      { sessionId: "c", date: "2026-12-05", title: "Upper B", sets: 1 },
      { sessionId: "a", date: "2026-12-01", title: "Upper A", sets: 1.5 },
    ]);
    expect(muscleHistory(all, "chest", 1)).toHaveLength(1);
    expect(muscleHistory([], "chest")).toEqual([]);
  });
});

describe("levels and intensities", () => {
  it("maps weekly sets to levels using the experience landmarks", () => {
    // Intermediate major muscle: 10–18.
    expect(activityLevel(0, "chest", "intermediate")).toBe(0);
    expect(activityLevel(4.5, "chest", "intermediate")).toBe(1);
    expect(activityLevel(5, "chest", "intermediate")).toBe(2);
    expect(activityLevel(9.5, "chest", "intermediate")).toBe(2);
    expect(activityLevel(10, "chest", "intermediate")).toBe(3);
    expect(activityLevel(18, "chest", "intermediate")).toBe(3);
    expect(activityLevel(18.5, "chest", "intermediate")).toBe(4);
    // Small muscles have a lower minimum (intermediate: 4).
    expect(activityLevel(4, "calves", "intermediate")).toBe(3);
    expect(activityLevel(1.5, "calves", "intermediate")).toBe(1);
    // Beginners: 6–12.
    expect(activityLevel(6, "chest", "beginner")).toBe(3);
    expect(activityLevel(13, "chest", "beginner")).toBe(4);
  });

  it("does not project a partial week: weekly sets never divide by less than a week", () => {
    expect(weeklySets(6, 1 / 7)).toBe(6);
    expect(weeklySets(30, 30 / 7)).toBeCloseTo(7);
  });

  it("produces an intensity for every muscle, 0 for untrained", () => {
    const activity = computeMuscleActivity(
      [session("a", at(2026, 12, 22), sets("barbell-bench-press", 12))],
      WEEK,
    );
    const i = toIntensities(activity, 1, "intermediate");
    expect(Object.keys(i)).toHaveLength(MUSCLE_GROUPS.length);
    expect(i.chest).toBe(0.8); // 12 sets: within range
    expect(i.triceps).toBe(0.5); // 6 sets: below min
    expect(i.quads).toBe(0);
  });

  it("averages a 30-day range per week", () => {
    const activity = emptyActivityMap();
    activity.chest.sets = 60; // 14 / week
    expect(toIntensities(activity, 30 / 7, "intermediate").chest).toBe(LEVEL_INTENSITY[3]);
  });

  it("round-trips intensities to levels", () => {
    LEVEL_INTENSITY.forEach((v, level) => expect(intensityToLevel(v)).toBe(level));
    expect(intensityToLevel(undefined)).toBe(0);
  });
});

describe("undertrained", () => {
  it("compares major muscles with the typical minimum when there is no plan", () => {
    const activity = emptyActivityMap();
    activity.chest.sets = 12;
    activity.lats.sets = 8;
    activity.biceps.sets = 2;
    const rows = undertrained(activity, 1, "intermediate");
    const muscles = rows.map((r) => r.muscle);
    expect(muscles).not.toContain("chest");
    expect(muscles).toContain("lats");
    // Not a major muscle: never flagged without a plan.
    expect(muscles).not.toContain("adductors");
    // Biggest shortfall first: untrained muscles before lats (8 of 10).
    expect(muscles.indexOf("biceps")).toBeLessThan(muscles.indexOf("lats"));
    expect(rows.find((r) => r.muscle === "lats")).toEqual({
      muscle: "lats",
      weekly: 8,
      target: 10,
      basis: "typical",
    });
  });

  it("prefers the plan's volume and skips muscles the plan doesn't train", () => {
    const activity = emptyActivityMap();
    activity.chest.sets = 7;
    activity.quads.sets = 5;
    const rows = undertrained(activity, 1, "intermediate", { chest: 8, quads: 12, abductors: 4, calves: 0 });
    expect(rows.map((r) => r.muscle)).toEqual(["abductors", "quads"]);
    expect(rows[1]).toMatchObject({ weekly: 5, target: 12, basis: "plan" });
  });
});

describe("exercisesForMuscle", () => {
  it("returns direct exercises that fit equipment and limitations", () => {
    const list = exercisesForMuscle("side_delts", { equipment: ["dumbbell"], limitations: [] }, 10);
    expect(list.length).toBeGreaterThan(0);
    for (const e of list) {
      expect(e.primaryMuscles).toContain("side_delts");
      expect(e.equipment.every((q) => q === "bodyweight" || q === "dumbbell")).toBe(true);
    }
    expect(list[0].primaryMuscles[0]).toBe("side_delts");
  });

  it("drops exercises that conflict with a limitation", () => {
    const list = exercisesForMuscle(
      "quads",
      { equipment: ["barbell", "dumbbell", "machine", "bench"], limitations: ["avoid_deep_knee_flexion"] },
      20,
    );
    for (const e of list) expect(e.avoidWith).not.toContain("avoid_deep_knee_flexion");
  });

  it("respects the limit", () => {
    expect(
      exercisesForMuscle("chest", { equipment: ["barbell", "dumbbell", "bench"], limitations: [] }, 2),
    ).toHaveLength(2);
    expect(exercisesForMuscle("chest", { equipment: [], limitations: [] }, 0)).toEqual([]);
  });
});

describe("muscleRecommendation", () => {
  const opts = { equipment: ["dumbbell", "cable"] as const, limitations: [] };
  const filter = { equipment: [...opts.equipment], limitations: [] };

  it("grounds an under-trained muscle in the numbers and suggests an allowed exercise", () => {
    const activity = computeMuscleActivity(
      [session("a", at(2026, 12, 22), sets("cable-lateral-raise", 4))],
      WEEK,
    );
    const text = muscleRecommendation("side_delts", activity, 1, "intermediate", filter);
    const { min, max } = volumeTargetFor("side_delts", "intermediate");
    expect(text).toContain(`4 sets this period, against a typical ${min}–${max}.`);
    // Familiar exercise preferred; gap capped at 4 sets.
    expect(text).toContain("Add 4 sets of cable lateral raise");
  });

  it("talks about progress so far during a partial week", () => {
    const activity = emptyActivityMap();
    activity.chest.sets = 3;
    const text = muscleRecommendation("chest", activity, 3 / 7, "intermediate", filter);
    expect(text).toMatch(/^3 sets so far this week, against a typical 10–18\./);
    expect(text).toContain("before Sunday");
  });

  it("suggests a starting point when a muscle has no sets", () => {
    const text = muscleRecommendation("hamstrings", emptyActivityMap(), 1, "beginner", {
      equipment: ["dumbbell"],
      limitations: [],
    });
    expect(text).toMatch(/^No working sets for your hamstrings in this period; a typical week is 6–12\./);
    const suggested = exercisesForMuscle("hamstrings", { equipment: ["dumbbell"], limitations: [] }, 1)[0];
    if (suggested) expect(text).toContain(suggested.name.toLowerCase());
  });

  it("acknowledges a productive range and a high range without medical language", () => {
    const activity = emptyActivityMap();
    activity.chest.sets = 56; // 30 days -> ~13 a week
    expect(muscleRecommendation("chest", activity, 30 / 7, "intermediate", filter)).toMatch(
      /^About 13 sets a week, inside the typical 10–18 range\./,
    );
    activity.chest.sets = 22;
    const high = muscleRecommendation("chest", activity, 1, "intermediate", filter);
    expect(high).toContain("above the typical 10–18");
    expect(high).not.toMatch(/injur|pain|diagnos/i);
  });

  it("never suggests an exercise the user can't do", () => {
    const activity = emptyActivityMap();
    const text = muscleRecommendation("side_delts", activity, 1, "intermediate", {
      equipment: ["bands"],
      limitations: [],
    });
    const allowed = exercisesForMuscle("side_delts", { equipment: ["bands"], limitations: [] }, 50).map((e) =>
      e.name.toLowerCase(),
    );
    const mentioned = ["dumbbell lateral raise", "cable lateral raise"].filter((n) => text.includes(n));
    for (const n of mentioned) expect(allowed).toContain(n);
    expect(getExercise("band-lateral-raise")).toBeDefined();
  });
});

describe("formatSets", () => {
  it("shows at most one decimal", () => {
    expect(formatSets(12)).toBe("12");
    expect(formatSets(7.5)).toBe("7.5");
    expect(formatSets(30 / 7)).toBe("4.3");
  });
});
