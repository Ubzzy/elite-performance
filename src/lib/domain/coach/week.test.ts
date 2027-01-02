import { describe, expect, it } from "vitest";

import type {
  FoodEntry,
  PlanDay,
  PlannedExercise,
  Profile,
  Program,
  SessionWithSets,
  WorkoutSet,
} from "@/lib/types";

import type { CoachContextData } from "./context";
import { notableRecords, NOTABLE_RECORD_RULES } from "./insights";
import {
  addSetsChanges,
  applyPlanChanges,
  mondayOf,
  sameDaysLastWeek,
  weekDays,
  weeklyReview,
  weekSnapshot,
  weekWindow,
} from "./week";

/** Wednesday. */
const WED = "2026-12-16";

const PROFILE = {
  id: "user-1",
  experience: "intermediate",
  units: "metric",
  nutritionEnabled: true,
} as unknown as Profile;

const pe = (exerciseId: string, sets: number): PlannedExercise => ({
  exerciseId,
  sets,
  repMin: 6,
  repMax: 10,
  targetRir: 2,
  restSeconds: 120,
});

const day = (key: string, weekday: PlanDay["weekday"], exercises: PlannedExercise[]): PlanDay => ({
  key,
  weekday,
  kind: "training",
  title: key,
  focus: key,
  warmup: [],
  exercises,
  estimatedMinutes: 50,
});

const UPPER = [pe("barbell-bench-press", 3), pe("lat-pulldown", 3), pe("dumbbell-reverse-fly", 3)];
const LOWER = [pe("barbell-back-squat", 3), pe("romanian-deadlift", 3), pe("standing-calf-raise", 4)];

function program(days: PlanDay[]): Program {
  return {
    id: "prog-1",
    userId: "user-1",
    isActive: true,
    pausedAt: null,
    customized: false,
    createdAt: "2026-10-01T00:00:00.000Z",
    plan: {
      version: 1,
      name: "Test",
      splitName: "Upper / lower",
      rationale: [],
      weeklyVolume: {},
      generatedAt: "2026-10-01T00:00:00.000Z",
      days,
    },
  } as Program;
}

const PROGRAM = program([day("upper-a", 1, UPPER), day("lower", 3, LOWER), day("upper-b", 5, UPPER)]);

let seq = 0;
const nextId = (p: string) => `${p}-${++seq}`;

/** A completed session with `sets` working sets per exercise at the given load. */
function session(date: string, exercises: PlannedExercise[], weightKg = 60, reps = 8): SessionWithSets {
  const [y, m, d] = date.split("-").map(Number);
  const start = new Date(y, m - 1, d, 18);
  const sessionId = nextId("s");
  const sets: WorkoutSet[] = [];
  exercises.forEach((ex, order) => {
    for (let i = 1; i <= ex.sets; i++) {
      sets.push({
        id: nextId("set"),
        sessionId,
        userId: "user-1",
        exerciseId: ex.exerciseId,
        exerciseOrder: order,
        setNumber: i,
        weightKg,
        reps,
        rir: 2,
        completed: true,
        isWarmup: false,
        substitutedFrom: null,
        updatedAt: start.toISOString(),
      } as WorkoutSet);
    }
  });
  return {
    session: {
      id: sessionId,
      userId: "user-1",
      programId: "prog-1",
      dayKey: null,
      title: `Session ${date}`,
      startedAt: start.toISOString(),
      completedAt: new Date(start.getTime() + 3_600_000).toISOString(),
      notes: null,
      exerciseNotes: {},
    },
    sets,
  } as SessionWithSets;
}

function food(date: string, proteinG: number): FoodEntry {
  return { id: nextId("f"), eatenOn: date, calories: 2400, proteinG } as unknown as FoodEntry;
}

function ctx(over: Partial<CoachContextData> = {}): CoachContextData {
  return {
    profile: PROFILE,
    program: PROGRAM,
    sessions: [],
    checkins: [],
    bodyMetrics: [],
    foodEntries: [],
    dailyLogs: [],
    targets: { calories: 2600, proteinG: 160 } as CoachContextData["targets"],
    today: WED,
    ...over,
  };
}

/** A full week of the plan, Monday to Friday, starting on `monday`. */
function fullWeek(monday: string): SessionWithSets[] {
  const [y, m, d] = monday.split("-").map(Number);
  const at = (n: number) => {
    const dt = new Date(y, m - 1, d + n);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  };
  return [session(at(0), UPPER), session(at(2), LOWER), session(at(4), UPPER)];
}

describe("week window", () => {
  it("runs Monday to Sunday, also when today is Sunday", () => {
    expect(mondayOf("2026-12-16")).toBe("2026-12-14");
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    const w = weekWindow(WED);
    expect(w).toMatchObject({
      start: "2026-12-14",
      end: "2026-12-20",
      through: WED,
      isCurrent: true,
      daysElapsed: 3,
    });
    expect(weekWindow(WED, 1)).toMatchObject({
      start: "2026-12-07",
      end: "2026-12-13",
      through: "2026-12-13",
      isCurrent: false,
      daysElapsed: 7,
    });
  });
});

describe("week days", () => {
  it("marks done, extra, missed, today, upcoming and rest days", () => {
    const sessions = [session("2026-12-15", UPPER)]; // Tuesday, not a planned day
    const days = weekDays(ctx({ sessions }), weekWindow(WED));
    expect(days.map((d) => d.status)).toEqual([
      "missed",
      "extra",
      "today",
      "rest",
      "upcoming",
      "rest",
      "rest",
    ]);
    const trained = weekDays(
      ctx({ sessions: [session("2026-12-14", UPPER), session(WED, LOWER)] }),
      weekWindow(WED),
    );
    expect(trained.map((d) => d.status).slice(0, 3)).toEqual(["done", "rest", "done"]);
    expect(trained[0].sets).toBe(9);
  });

  it("calls a week complete once nothing planned is left", () => {
    expect(weekSnapshot(ctx(), 1).complete).toBe(true);
    expect(weekSnapshot(ctx()).complete).toBe(false);
    // Sunday with every planned day in the past counts as finished.
    expect(weekSnapshot(ctx({ today: "2026-12-20" })).complete).toBe(true);
  });

  it("compares with the same days of last week, not the whole week", () => {
    const sessions = [...fullWeek("2026-12-07"), session("2026-12-14", UPPER)];
    const prev = sameDaysLastWeek(ctx({ sessions }), weekWindow(WED));
    // Mon–Wed of last week: upper (9 sets) and lower (10 sets); Friday is left out.
    expect(prev).toMatchObject({ sets: 19, sessions: 2, hasData: true });
    expect(sameDaysLastWeek(ctx({ sessions: [session("2026-12-14", UPPER)] }), weekWindow(WED)).hasData).toBe(
      false,
    );
  });
});

describe("unfinished workouts", () => {
  it("shows a started, unfinished workout as unfinished, never missed", () => {
    const open = session(
      "2026-12-14",
      UPPER.map((e) => ({ ...e, sets: 1 })),
    );
    open.session.completedAt = null;
    const r = weeklyReview(ctx({ sessions: [open] }));
    expect(r.snapshot.days[0].status).toBe("unfinished");
    expect(r.snapshot.tally).toMatchObject({ missed: 0, unfinished: 1, completed: 0, sets: 3 });
    expect(r.attention.map((a) => a.id)).toEqual(expect.arrayContaining(["unfinished"]));
    expect(r.attention.map((a) => a.id)).not.toContain("missed");
    expect(r.summary[0]).not.toMatch(/missing/);
    // Its ticked-off sets still count toward muscle coverage.
    expect(r.coverage.find((c) => c.group === "chest")?.sets).toBe(1);
    // On its own day an unfinished workout still reads as today.
    expect(weekDays(ctx({ sessions: [open], today: "2026-12-14" }), weekWindow("2026-12-14"))[0].status).toBe(
      "today",
    );
  });

  it("gives no missed-session advice for an unfinished workout in a past week", () => {
    const sessions = fullWeek("2026-12-07");
    sessions[0].session.completedAt = null;
    const r = weeklyReview(ctx({ sessions }), 1);
    expect(r.snapshot.tally.missed).toBe(0);
    expect(r.recommendations.some((x) => x.id === "coverage-missed" || x.id.startsWith("move-"))).toBe(false);
  });
});

describe("notable records", () => {
  it("needs history and a clear gain", () => {
    const early = ["2026-11-23", "2026-11-30", "2026-12-07"].map((d) =>
      session(d, [pe("barbell-back-squat", 3)], 100, 5),
    );
    const small = session("2026-12-14", [pe("barbell-back-squat", 3)], 101, 5);
    const big = session("2026-12-14", [pe("barbell-back-squat", 3)], 105, 5);
    expect(notableRecords([...early, small], "2026-12-14", WED)).toHaveLength(0);
    expect(notableRecords([...early, big], "2026-12-14", WED)).toHaveLength(1);
    // Two earlier sessions are not enough history.
    expect(notableRecords([...early.slice(1), big], "2026-12-14", WED)).toHaveLength(0);
    expect(NOTABLE_RECORD_RULES.minEarlierSessions).toBe(3);
  });
});

describe("weekly review", () => {
  it("never changes the plan from a half-finished week", () => {
    const r = weeklyReview(ctx({ sessions: [session("2026-12-14", UPPER)] }));
    expect(r.snapshot.complete).toBe(false);
    expect(r.recommendations.every((x) => x.changes.length === 0)).toBe(true);
    expect(r.planChangeNote).toMatch(/once nothing planned is left/);
    // Coverage compares with what was due so far, not the weekly range.
    const chest = r.coverage.find((c) => c.group === "chest");
    expect(chest).toMatchObject({ sets: 3, plannedDue: 3, status: "on_track" });
    const quads = r.coverage.find((c) => c.group === "quads");
    expect(quads?.status).toBe("not_due");
  });

  it("flags work that fell behind the plan in a partial week", () => {
    const r = weeklyReview(ctx({ today: "2026-12-17", sessions: [session(WED, LOWER)] }));
    expect(r.snapshot.days[0].status).toBe("missed");
    expect(r.coverage.find((c) => c.group === "chest")?.status).toBe("behind");
    expect(r.attention.map((a) => a.id)).toContain("missed");
  });

  it("keeps every notable record, not a capped list", () => {
    const lifts = ["barbell-back-squat", "barbell-bench-press", "lat-pulldown", "romanian-deadlift"];
    const early = ["2026-11-16", "2026-11-23", "2026-11-30"].flatMap((d) =>
      lifts.map((id) => session(d, [pe(id, 3)], 100, 5)),
    );
    const week = lifts.map((id) => session("2026-12-08", [pe(id, 3)], 110, 5));
    const r = weeklyReview(ctx({ sessions: [...early, ...week] }), 1);
    expect(r.records).toHaveLength(4);
  });

  it("suggests adding sets when the plan itself is short and every session was done", () => {
    const r = weeklyReview(ctx({ sessions: fullWeek("2026-12-07") }), 1);
    expect(r.snapshot.complete).toBe(true);
    expect(r.snapshot.tally).toMatchObject({ completed: 3, planned: 3, missed: 0 });
    const add = r.recommendations.find((x) => x.changes.length > 0);
    expect(add).toBeDefined();
    expect(add!.reason).toMatch(/typical 10–18/);
    expect(add!.changes.length).toBeLessThanOrEqual(2);
    for (const c of add!.changes) expect(c.to).toBe(c.from + 1);
    expect(r.recommendations.length).toBeLessThanOrEqual(3);
  });

  it("keeps the plan when sets fell short only because of a missed session", () => {
    const big = program([
      day(
        "upper-a",
        1,
        UPPER.map((e) => ({ ...e, sets: 5 })),
      ),
      day("lower", 3, [pe("barbell-back-squat", 5), pe("romanian-deadlift", 5), pe("leg-curl", 5)]),
      day("lower-b", 4, [pe("leg-press", 5), pe("romanian-deadlift", 5), pe("leg-curl", 5)]),
      day(
        "upper-b",
        5,
        UPPER.map((e) => ({ ...e, sets: 5 })),
      ),
    ]);
    const sessions = [
      session("2026-12-07", big.plan.days[0].exercises),
      session("2026-12-11", big.plan.days[3].exercises),
    ];
    const r = weeklyReview(ctx({ program: big, sessions }), 1);
    expect(r.attention.map((a) => a.id)).toContain("missed");
    const keep = r.recommendations.find((x) => x.id === "coverage-missed");
    expect(keep?.changes).toEqual([]);
    expect(r.recommendations.some((x) => x.changes.length > 0)).toBe(false);
  });

  it("draws no nutrition conclusions from too few logged days", () => {
    const few = weeklyReview(
      ctx({ sessions: fullWeek("2026-12-07"), foodEntries: [food("2026-12-08", 80)] }),
      1,
    );
    expect(few.nutrition).toMatchObject({ daysLogged: 1, sufficient: false });
    expect(few.attention.map((a) => a.id)).not.toContain("protein-low");
    const low = weeklyReview(
      ctx({
        sessions: fullWeek("2026-12-07"),
        foodEntries: ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"].map((d) => food(d, 100)),
      }),
      1,
    );
    expect(low.nutrition).toMatchObject({ daysLogged: 4, avgProtein: 100, sufficient: true });
    expect(low.attention.map((a) => a.id)).toContain("protein-low");
  });

  it("says nothing was logged rather than inventing a summary", () => {
    const r = weeklyReview(ctx(), 1);
    expect(r.summary[0]).toMatch(/completed 0 of 3/);
    expect(r.recommendations.some((x) => x.changes.length > 0)).toBe(false);
    expect(r.planChangeNote).toMatch(/No workouts were logged/);
    expect(r.nutrition.sufficient).toBe(false);
    expect(r.recovery.sufficient).toBe(false);
    // The plan existed, so empty weeks count as empty rather than being hidden.
    expect(r.consistency?.every((w) => w.completed === 0)).toBe(true);
    expect(
      weeklyReview(ctx({ program: { ...PROGRAM, createdAt: "2026-12-14T09:00:00.000Z" } })).consistency,
    ).toBeNull();
  });

  it("works without a plan", () => {
    const r = weeklyReview(ctx({ program: null, sessions: [session("2026-12-14", UPPER)] }));
    expect(r.snapshot.tally.planned).toBe(0);
    expect(r.summary[0]).toMatch(/1 session/);
    expect(r.planChangeNote).toMatch(/need a training plan/);
  });
});

describe("plan changes", () => {
  it("adds one set to the most direct exercises, fewest sets first", () => {
    const changes = addSetsChanges(PROGRAM.plan, "chest", 2);
    expect(changes.map((c) => [c.dayKey, c.exerciseId, c.from, c.to])).toEqual([
      ["upper-a", "barbell-bench-press", 3, 4],
      ["upper-b", "barbell-bench-press", 3, 4],
    ]);
    const after = applyPlanChanges(PROGRAM.plan, changes);
    expect(after.days[0].exercises[0].sets).toBe(4);
    expect(after.days[2].exercises[0].sets).toBe(4);
    expect(after.days[1]).toBe(PROGRAM.plan.days[1]);
  });

  it("skips a change when the plan no longer matches it", () => {
    const changes = addSetsChanges(PROGRAM.plan, "chest", 1);
    const edited = applyPlanChanges(PROGRAM.plan, changes);
    // Applying the same change again does nothing: the "from" value no longer matches.
    expect(applyPlanChanges(edited, changes)).toEqual(edited);
  });
});
