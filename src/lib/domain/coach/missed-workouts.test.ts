/**
 * Missed workouts: do them later this week or skip them. Changes last for
 * one week and never touch the saved plan. Week of Mon Jan 4 – Sun Jan 10,
 * 2027; the plan trains Mon, Tue, Wed, Fri and Sat, with Thu and Sun off.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { nextTrainingDay, scheduledDayFor } from "@/lib/domain/training";
import type { PlanDay, Program, SessionWithSets, WeekChange } from "@/lib/types";

import type { CoachContextData } from "./context";
import {
  missedThisWeek,
  planCatchUp,
  planSkip,
  weekDays,
  weeklyReview,
  weekSnapshot,
  weekWindow,
  withoutWeekChange,
  withWeekChange,
} from "./week";

const day = (key: string, weekday: PlanDay["weekday"], kind: PlanDay["kind"] = "training"): PlanDay => ({
  key,
  weekday,
  kind,
  title: key[0].toUpperCase() + key.slice(1),
  focus: key,
  warmup: [],
  exercises:
    kind === "training"
      ? [
          {
            exerciseId: "barbell-bench-press",
            sets: 3,
            repMin: 6,
            repMax: 10,
            targetRir: 2,
            restSeconds: 120,
          },
        ]
      : [],
  estimatedMinutes: kind === "training" ? 50 : 0,
});

function program(weekChanges?: WeekChange[], createdAt = "2026-10-01T00:00:00.000Z"): Program {
  return {
    id: "prog-1",
    userId: "user-1",
    isActive: true,
    pausedAt: null,
    customized: false,
    createdAt,
    weekChanges,
    plan: {
      version: 1,
      name: "Test",
      splitName: "Five days",
      rationale: [],
      weeklyVolume: {},
      generatedAt: "2026-10-01T00:00:00.000Z",
      days: [
        day("push", 1),
        day("pull", 2),
        day("legs", 3),
        day("recovery", 4, "active_recovery"),
        day("upper", 5),
        day("lower", 6),
      ],
    },
  };
}

let seq = 0;
/** A completed session started at 6 PM local on `date`, from the plan day `dayKey`. */
function done(date: string, dayKey: string | null): SessionWithSets {
  const [y, m, d] = date.split("-").map(Number);
  const start = new Date(y, m - 1, d, 18);
  const id = `s-${++seq}`;
  return {
    session: {
      id,
      userId: "user-1",
      programId: "prog-1",
      dayKey,
      title: dayKey ?? "Extra",
      startedAt: start.toISOString(),
      completedAt: new Date(start.getTime() + 3_600_000).toISOString(),
      notes: null,
      exerciseNotes: {},
    },
    sets: [
      {
        id: `${id}-1`,
        sessionId: id,
        userId: "user-1",
        exerciseId: "barbell-bench-press",
        exerciseOrder: 0,
        setNumber: 1,
        weightKg: 60,
        reps: 8,
        rir: 2,
        completed: true,
        isWarmup: false,
        substitutedFrom: null,
        updatedAt: start.toISOString(),
      },
    ],
  };
}

const MON = "2027-01-04";
const TUE = "2027-01-05";
const WED = "2027-01-06";
const THU = "2027-01-07";
const FRI = "2027-01-08";
const SAT = "2027-01-09";
const SUN = "2027-01-10";

/** Saves a planned change the way the app does, and returns the updated program. */
function apply(p: Program, change: WeekChange): Program {
  return { ...p, weekChanges: withWeekChange(p.weekChanges, change) };
}

function statuses(p: Program, sessions: SessionWithSets[], today: string) {
  return weekDays({ program: p, sessions }, weekWindow(today)).map(
    (d) => `${d.status}:${d.plannedDayKey ?? "-"}`,
  );
}

describe("one missed workout", () => {
  const p = program();

  it("is found on the next day", () => {
    expect(missedThisWeek({ program: p, sessions: [] }, TUE)).toEqual([
      { key: "push", title: "Push", date: MON, weekday: 1 },
    ]);
  });

  it("do it today: it moves to today and the rest of the week moves back one day, into the free Thursday", () => {
    const catchUp = planCatchUp({ program: p, sessions: [] }, TUE, ["push"])!;
    expect(catchUp.placed).toEqual([
      { key: "push", date: TUE },
      { key: "pull", date: WED },
      { key: "legs", date: THU },
      { key: "upper", date: FRI },
      { key: "lower", date: SAT },
    ]);
    expect(catchUp.change.moved).toEqual({ push: TUE, pull: WED, legs: THU });
    expect(catchUp.overflow).toEqual([]);

    const moved = apply(p, catchUp.change);
    expect(statuses(moved, [], TUE)).toEqual([
      "moved:push",
      "today:push",
      "upcoming:pull",
      "upcoming:legs",
      "upcoming:upper",
      "upcoming:lower",
      "rest:-",
    ]);
    const days = weekDays({ program: moved, sessions: [] }, weekWindow(TUE));
    expect(days[0].movedTo).toBe(TUE);
    expect(days[1].movedFrom).toBe(MON);
    expect(missedThisWeek({ program: moved, sessions: [] }, TUE)).toEqual([]);
    expect(weekSnapshot({ program: moved, sessions: [], today: TUE }).tally).toMatchObject({
      missed: 0,
      skipped: 0,
      remaining: 5,
    });
  });

  it("today's screens agree: today is the moved workout, and the next one follows the new order", () => {
    const moved = apply(p, planCatchUp({ program: p, sessions: [] }, TUE, ["push"])!.change);
    expect(scheduledDayFor(moved.plan, TUE, moved.weekChanges)?.key).toBe("push");
    expect(scheduledDayFor(moved.plan, THU, moved.weekChanges)?.key).toBe("legs");
    // Monday's own slot is empty now, and Thursday's active recovery gave way to legs.
    expect(scheduledDayFor(moved.plan, MON, moved.weekChanges)).toBeNull();
    const [y, m, d] = WED.split("-").map(Number);
    expect(nextTrainingDay(moved.plan, new Date(y, m - 1, d, 9), moved.weekChanges)?.day.key).toBe("pull");
    // The saved plan itself is untouched.
    expect(moved.plan).toBe(p.plan);
  });

  it("the make-up counts as done once logged, and Monday isn't called missed", () => {
    const moved = apply(p, planCatchUp({ program: p, sessions: [] }, TUE, ["push"])!.change);
    const sessions = [done(TUE, "push")];
    expect(statuses(moved, sessions, WED)).toEqual([
      "moved:push",
      "done:push",
      "today:pull",
      "upcoming:legs",
      "upcoming:upper",
      "upcoming:lower",
      "rest:-",
    ]);
  });

  it("skip it: the rest of the week stays as planned and it isn't counted as missed", () => {
    const skipped = apply(p, planSkip({ program: p }, TUE, ["push"]));
    expect(statuses(skipped, [], TUE)).toEqual([
      "skipped:push",
      "today:pull",
      "upcoming:legs",
      "rest:-",
      "upcoming:upper",
      "upcoming:lower",
      "rest:-",
    ]);
    const snap = weekSnapshot({ program: skipped, sessions: [], today: TUE });
    expect(snap.tally).toMatchObject({ missed: 0, skipped: 1 });
    expect(missedThisWeek({ program: skipped, sessions: [] }, TUE)).toEqual([]);
  });

  it("undo puts the week back exactly as it was", () => {
    const before = p.weekChanges;
    const moved = apply(p, planCatchUp({ program: p, sessions: [] }, TUE, ["push"])!.change);
    const undone = { ...moved, weekChanges: before ?? [] };
    expect(statuses(undone, [], TUE)).toEqual(statuses(p, [], TUE));
    expect(withoutWeekChange(moved.weekChanges, TUE)).toEqual([]);
  });

  it("starting the missed workout from its own card counts it as made up, even before any change is saved", () => {
    // Done on Wednesday from Monday's card (e.g. the change couldn't be saved).
    const sessions = [done(TUE, "pull"), done(WED, "push")];
    const days = weekDays({ program: p, sessions }, weekWindow(THU));
    expect(days[0]).toMatchObject({ status: "made_up", doneOn: WED });
    expect(missedThisWeek({ program: p, sessions }, THU).map((m) => m.key)).not.toContain("push");
  });

  it("a day already trained on keeps its workout; the make-up starts the next day", () => {
    const sessions = [done(TUE, "pull")];
    const catchUp = planCatchUp({ program: p, sessions }, TUE, ["push"])!;
    expect(catchUp.placed[0]).toEqual({ key: "push", date: WED });
    expect(catchUp.change.moved).toEqual({ push: WED, legs: THU });
  });
});

describe("two missed workouts", () => {
  const p = program();

  it("are spread one a day, never crammed into one", () => {
    const missed = missedThisWeek({ program: p, sessions: [] }, WED);
    expect(missed.map((m) => m.key)).toEqual(["push", "pull"]);
    const catchUp = planCatchUp({ program: p, sessions: [] }, WED, ["push", "pull"])!;
    expect(catchUp.placed).toEqual([
      { key: "push", date: WED },
      { key: "pull", date: THU },
      { key: "legs", date: FRI },
      { key: "upper", date: SAT },
      { key: "lower", date: SUN },
    ]);
    const dates = catchUp.placed.map((x) => x.date);
    expect(new Set(dates).size).toBe(dates.length);
    expect(catchUp.overflow).toEqual([]);
  });

  it("can both be skipped", () => {
    const skipped = apply(p, planSkip({ program: p }, WED, ["push", "pull"]));
    expect(weekSnapshot({ program: skipped, sessions: [], today: WED }).tally).toMatchObject({
      missed: 0,
      skipped: 2,
    });
  });
});

describe("a week that runs out of days", () => {
  const p = program();
  const sessions = [done(MON, "push"), done(TUE, "pull"), done(WED, "legs")];

  it("skips what no longer fits by Sunday, and says so", () => {
    // Friday and Saturday both missed; it's Sunday.
    const catchUp = planCatchUp({ program: p, sessions }, SUN, ["upper", "lower"])!;
    expect(catchUp.placed).toEqual([{ key: "upper", date: SUN }]);
    expect(catchUp.overflow).toEqual(["lower"]);
    const after = apply(p, catchUp.change);
    const days = weekDays({ program: after, sessions }, weekWindow(SUN));
    expect(days[4]).toMatchObject({ status: "moved", movedTo: SUN });
    expect(days[5]).toMatchObject({ status: "skipped" });
    expect(days[6]).toMatchObject({ status: "today", plannedDayKey: "upper" });
  });

  it("leaves nothing to place when Sunday is already trained", () => {
    const trained = [...sessions, done(SUN, null)];
    const catchUp = planCatchUp({ program: p, sessions: trained }, SUN, ["upper"])!;
    expect(catchUp.placed).toEqual([]);
    expect(catchUp.overflow).toEqual(["upper"]);
  });

  it("starts fresh the next week, with the plan as saved", () => {
    const after = apply(p, planSkip({ program: p }, SUN, ["upper", "lower"]));
    const nextMon = "2027-01-11";
    expect(scheduledDayFor(after.plan, nextMon, after.weekChanges)?.key).toBe("push");
    expect(statuses(after, sessions, nextMon)[0]).toBe("today:push");
  });
});

describe("week changes over time", () => {
  it("keeps six weeks of changes for the weekly review and drops older ones", () => {
    let changes: WeekChange[] = [];
    for (let w = 0; w < 9; w++) {
      const monday = new Date(2026, 10, 2 + 7 * w);
      const iso = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
      changes = withWeekChange(changes, { week: iso, moved: {}, skipped: ["push"], updatedAt: "" });
    }
    expect(changes).toHaveLength(6);
    expect(changes[0].week).toBe("2026-11-23");
  });

  it("a change that empties a week removes it", () => {
    const changes = withWeekChange([], { week: MON, moved: { push: TUE }, skipped: [], updatedAt: "" });
    expect(withWeekChange(changes, { week: MON, moved: {}, skipped: [], updatedAt: "" })).toEqual([]);
  });

  it("the weekly review treats a skipped workout as a choice, not a miss", () => {
    const p = apply(program(), planSkip({ program: program() }, TUE, ["push"]));
    const sessions = [done(TUE, "pull"), done(WED, "legs"), done(FRI, "upper"), done(SAT, "lower")];
    const ctx = {
      profile: { experience: "intermediate", nutritionEnabled: false } as CoachContextData["profile"],
      program: p,
      sessions,
      checkins: [],
      bodyMetrics: [],
      foodEntries: [],
      dailyLogs: [],
      targets: null,
      today: "2027-01-11",
    } as CoachContextData;
    const review = weeklyReview(ctx, 1);
    expect(review.attention.some((a) => a.id === "missed")).toBe(false);
  });
});

describe("a plan started mid-week", () => {
  const local = (y: number, m: number, d: number, h: number) => new Date(y, m - 1, d, h).toISOString();

  it("never asks about training days before the plan existed", () => {
    const p = program(undefined, local(2027, 1, 7, 10)); // made on Thursday morning
    expect(missedThisWeek({ program: p, sessions: [] }, FRI)).toEqual([]);
    const days = weekDays({ program: p, sessions: [] }, weekWindow(FRI));
    expect(days.slice(0, 3).map((d) => [d.status, d.beforePlan, d.plannedTitle])).toEqual([
      ["rest", true, null],
      ["rest", true, null],
      ["rest", true, null],
    ]);
    expect(days[4]).toMatchObject({ status: "today", beforePlan: false });
  });

  it("counts only the days left in its first week as planned", () => {
    const p = program(undefined, local(2027, 1, 7, 10));
    const snap = weekSnapshot({ program: p, sessions: [], today: FRI });
    expect(snap.tally).toMatchObject({ planned: 2, missed: 0, remaining: 2 });
    // The next week is a whole week again.
    expect(weekSnapshot({ program: p, sessions: [], today: "2027-01-12" }).tally.planned).toBe(5);
  });

  it("the weekly review of that first week counts only what was due", () => {
    const p = program(undefined, local(2027, 1, 7, 10));
    const ctx = {
      profile: { experience: "intermediate", nutritionEnabled: false } as CoachContextData["profile"],
      program: p,
      sessions: [done(FRI, "upper"), done(SAT, "lower")],
      checkins: [],
      bodyMetrics: [],
      foodEntries: [],
      dailyLogs: [],
      targets: null,
      today: "2027-01-11",
    } as CoachContextData;
    const review = weeklyReview(ctx, 1);
    expect(review.attention.some((a) => a.id === "missed")).toBe(false);
    expect(review.achievements.map((a) => a.id)).toContain("all-sessions");
  });

  it("keeps workouts done under the old plan that week (a regenerated plan)", () => {
    const p = program(undefined, local(2027, 1, 7, 10));
    const sessions = [done(MON, "push"), done(TUE, "pull"), done(WED, "legs")];
    const days = weekDays({ program: p, sessions }, weekWindow(FRI));
    expect(days[0].status).toBe("done");
    // Those workouts count toward the week, so it never reads "3 of 2 planned".
    const tally = weekSnapshot({ program: p, sessions, today: FRI }).tally;
    expect(tally).toMatchObject({ completed: 3, planned: 5, missed: 0 });
  });

  describe("made in the evening in Toronto", () => {
    let before: string | undefined;
    beforeEach(() => {
      before = process.env.TZ;
      process.env.TZ = "America/Toronto";
    });
    afterEach(() => {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    });

    it("starts on that local day, not the next UTC day", () => {
      // Wednesday Jan 6, 8:30 PM in Toronto is already Thursday in UTC.
      const p = program(undefined, "2027-01-07T01:30:00.000Z");
      const missed = missedThisWeek({ program: p, sessions: [] }, THU).map((m) => m.key);
      expect(missed).toEqual(["legs"]);
      const days = weekDays({ program: p, sessions: [] }, weekWindow(THU));
      expect(days.map((d) => d.beforePlan)).toEqual([true, true, false, false, false, false, false]);
    });
  });
});
