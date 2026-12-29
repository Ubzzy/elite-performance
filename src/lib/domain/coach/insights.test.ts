import { describe, expect, it } from "vitest";

import type {
  BodyMetric,
  FoodEntry,
  NutritionTargets,
  PlanDay,
  PlannedExercise,
  Profile,
  Program,
  RecoveryCheckin,
  SessionWithSets,
  WorkoutSet,
} from "@/lib/types";

import { addDaysIso, daysBetweenIso, localIsoDate, type CoachContextData } from "./context";
import { generateInsights, recentPersonalRecords, weeklySummary, weeksInCurrentBlock } from "./insights";

// ---------------------------------------------------------------------------
// Fixtures (fully deterministic; local-time dates so results don't depend on TZ)
// ---------------------------------------------------------------------------

/** Wednesday. */
const TODAY = "2026-12-16";

const PROFILE: Profile = {
  id: "user-1",
  displayName: "Test Athlete",
  age: 30,
  sex: "male",
  heightCm: 180,
  weightKg: 80,
  bodyFatPct: null,
  experience: "intermediate",
  goal: "recomposition",
  trainingDays: [1, 3, 5],
  sessionMinutes: 60,
  equipment: ["barbell", "dumbbell", "cable", "machine", "bench", "pullup_bar", "bodyweight"],
  limitations: [],
  limitationNotes: null,
  dietPreferences: ["omnivore"],
  allergies: [],
  activityLevel: "moderate",
  typicalSleepHours: 7.5,
  units: "metric",
  nutritionEnabled: true,
  nutritionOverrides: {},
  priorityMuscles: [],
  hiddenModules: [],
  dashboardOrder: [],
  aiConsent: false,
  onboardingComplete: true,
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-01T00:00:00.000Z",
};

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

const PROGRAM: Program = {
  id: "prog-1",
  userId: "user-1",
  isActive: true,
  pausedAt: null,
  customized: false,
  createdAt: "2026-10-01T00:00:00.000Z",
  plan: {
    version: 1,
    name: "Test plan",
    splitName: "Upper / lower",
    rationale: [],
    weeklyVolume: {},
    generatedAt: "2026-10-01T00:00:00.000Z",
    days: [
      day("upper-a", 1, [pe("barbell-bench-press", 3), pe("lat-pulldown", 3), pe("dumbbell-reverse-fly", 3)]),
      day("lower", 3, [
        pe("barbell-back-squat", 3),
        pe("romanian-deadlift", 3),
        pe("standing-calf-raise", 4),
      ]),
      day("upper-b", 5, [pe("barbell-bench-press", 3), pe("lat-pulldown", 3), pe("dumbbell-reverse-fly", 3)]),
    ],
  },
};

const TARGETS: NutritionTargets = {
  calories: 2600,
  proteinG: 160,
  carbsG: 300,
  fatG: 75,
  fiberG: 36,
  waterMl: 2750,
  basis: { bmr: 1800, tdee: 2700, method: "mifflin_st_jeor", adjustmentPct: -5 },
};

let seq = 0;
const id = (p: string) => `${p}-${++seq}`;

type Lift = [exerciseId: string, weightKg: number | null, reps: number, sets?: number];

function session(
  date: string,
  lifts: Lift[],
  opts: { completed?: boolean; hour?: number } = {},
): SessionWithSets {
  const [y, m, d] = date.split("-").map(Number);
  const start = new Date(y, m - 1, d, opts.hour ?? 18);
  const sessionId = id("s");
  const sets: WorkoutSet[] = [];
  lifts.forEach(([exerciseId, weightKg, reps, n = 3], order) => {
    for (let i = 1; i <= n; i++) {
      sets.push({
        id: id("set"),
        sessionId,
        userId: "user-1",
        exerciseId,
        exerciseOrder: order,
        setNumber: i,
        weightKg,
        reps,
        rir: 2,
        completed: true,
        isWarmup: false,
        substitutedFrom: null,
        updatedAt: start.toISOString(),
      });
    }
  });
  return {
    session: {
      id: sessionId,
      userId: "user-1",
      programId: "prog-1",
      dayKey: null,
      title: "Session",
      startedAt: start.toISOString(),
      completedAt: opts.completed === false ? null : new Date(start.getTime() + 3_600_000).toISOString(),
      notes: null,
      exerciseNotes: {},
    },
    sets,
  };
}

function checkin(
  date: string,
  level: "good" | "poor",
  extra: Partial<RecoveryCheckin> = {},
): RecoveryCheckin {
  const good = level === "good";
  return {
    id: id("c"),
    userId: "user-1",
    checkinDate: date,
    sleepHours: good ? 8 : 5,
    sleepQuality: good ? 5 : 2,
    energy: good ? 5 : 2,
    soreness: good ? 1 : 4,
    stress: good ? 1 : 4,
    painFlag: false,
    note: null,
    ...extra,
  };
}

function metric(date: string, weightKg: number | null, waistCm: number | null = null): BodyMetric {
  return {
    id: id("m"),
    userId: "user-1",
    measuredOn: date,
    weightKg,
    waistCm,
    chestCm: null,
    shouldersCm: null,
    armCm: null,
    forearmCm: null,
    thighCm: null,
    calfCm: null,
    hipsCm: null,
    bodyFatPct: null,
  };
}

function food(date: string, proteinG: number): FoodEntry {
  return {
    id: id("f"),
    userId: "user-1",
    eatenOn: date,
    meal: "lunch",
    name: "Meal",
    calories: 2400,
    proteinG,
    carbsG: 250,
    fatG: 70,
    fiberG: 30,
    savedMealId: null,
    isEstimate: true,
    source: "estimate",
    foodRef: null,
    portionGrams: null,
    createdAt: `${date}T12:00:00.000Z`,
  };
}

function ctx(partial: Partial<CoachContextData> = {}): CoachContextData {
  const sessions = (partial.sessions ?? []).sort((a, b) =>
    b.session.startedAt.localeCompare(a.session.startedAt),
  );
  return {
    profile: PROFILE,
    program: PROGRAM,
    checkins: [],
    bodyMetrics: [],
    foodEntries: [],
    dailyLogs: [],
    targets: TARGETS,
    today: TODAY,
    ...partial,
    sessions,
  };
}

/** Mondays/Wednesdays/Fridays over the four weeks before TODAY, with configurable lifts. */
function history(opts: {
  upper: (week: number) => Lift[];
  lower: (week: number) => Lift[];
}): SessionWithSets[] {
  const out: SessionWithSets[] = [];
  // Week 0 starts Monday 2026-11-16; TODAY is Wednesday of week 4 (not yet trained).
  for (let w = 0; w < 4; w++) {
    const monday = addDaysIso("2026-11-16", w * 7);
    out.push(session(monday, opts.upper(w)));
    out.push(session(addDaysIso(monday, 2), opts.lower(w)));
    out.push(session(addDaysIso(monday, 4), opts.upper(w)));
  }
  out.push(session("2026-12-14", opts.upper(4))); // Monday this week
  return out;
}

const progressingLower = (w: number): Lift[] => [
  ["barbell-back-squat", 100 + w * 2.5, 5],
  ["romanian-deadlift", 90 + w * 2.5, 8],
  ["standing-calf-raise", 70 + w * 2.5, 10, 4],
];

const ids = (data: CoachContextData) => generateInsights(data).map((i) => i.id);

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("date helpers", () => {
  it("adds days and counts calendar days", () => {
    expect(addDaysIso("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetweenIso("2026-12-01", "2026-12-16")).toBe(15);
    expect(localIsoDate(new Date(2026, 11, 16, 23, 59))).toBe("2026-12-16");
  });
});

describe("generateInsights: empty history", () => {
  it("returns no insights for a brand new user with a plan", () => {
    expect(generateInsights(ctx())).toEqual([]);
  });

  it("returns no insights with no plan and no data at all", () => {
    expect(generateInsights(ctx({ program: null, targets: null }))).toEqual([]);
  });

  it("weekly summary of an empty history fabricates nothing", () => {
    const s = weeklySummary(ctx());
    expect(s).toMatchObject({
      sessionsCompleted: 0,
      sessionsPlanned: 3,
      totalSets: 0,
      volumeKg: 0,
      prs: [],
      avgReadiness: null,
      avgProtein: null,
      weightChangeKg: null,
    });
    expect(s.highlights).toEqual(["0 of 3 planned sessions completed"]);
  });

  it("ignores an unfinished session", () => {
    const data = ctx({
      sessions: [session("2026-12-16", [["barbell-bench-press", 80, 8]], { completed: false })],
    });
    expect(generateInsights(data)).toEqual([]);
  });
});

describe("plateaus and deloads", () => {
  it("flags a stalled lift with a concrete, load-aware adjustment", () => {
    const sessions = history({
      upper: () => [
        ["barbell-bench-press", 80, 8],
        ["lat-pulldown", 60, 10],
      ],
      lower: progressingLower,
    });
    const all = generateInsights(ctx({ sessions }));
    const plateau = all.find((i) => i.id === "plateau-barbell-bench-press");
    expect(plateau).toBeDefined();
    expect(plateau!.severity).toBe("attention");
    expect(plateau!.title).toBe("Barbell Bench Press has stalled");
    expect(plateau!.body).toContain("keep 176.4 lb");
    expect(plateau!.body).toContain("about 160 lb");
    // Progressing lifts are not flagged.
    expect(all.some((i) => i.id === "plateau-barbell-back-squat")).toBe(false);
  });

  it("uses the user's units in advice", () => {
    const sessions = history({ upper: () => [["barbell-bench-press", 80, 8]], lower: progressingLower });
    const all = generateInsights(ctx({ sessions, profile: { ...PROFILE, units: "imperial" } }));
    const plateau = all.find((i) => i.id === "plateau-barbell-bench-press")!;
    expect(plateau.body).toContain("176.4 lb");
    expect(plateau.body).not.toMatch(/\d kg/);
  });

  it("only suggests substitutes the user can do", () => {
    const sessions = history({ upper: () => [["barbell-bench-press", 80, 8]], lower: progressingLower });
    const noBench = { ...PROFILE, equipment: ["barbell" as const, "bodyweight" as const] };
    const plateau = generateInsights(ctx({ sessions, profile: noBench })).find(
      (i) => i.id === "plateau-barbell-bench-press",
    )!;
    expect(plateau.body).not.toMatch(/Dumbbell Bench Press|Incline/);
  });

  it("recommends a deload when several tracked lifts stall over a long block", () => {
    const sessions = history({
      upper: () => [
        ["barbell-bench-press", 80, 8],
        ["lat-pulldown", 60, 10],
      ],
      lower: () => [["barbell-back-squat", 100, 5]],
    });
    const all = generateInsights(ctx({ sessions }));
    expect(all[0].id).toBe("deload");
    expect(all[0].severity).toBe("attention");
    expect(all[0].body).toMatch(/of 3 tracked lifts have stalled/);
  });

  it("does not judge plateaus without enough sessions", () => {
    const sessions = [
      session("2026-12-07", [["barbell-bench-press", 80, 8]]),
      session("2026-12-14", [["barbell-bench-press", 80, 8]]),
    ];
    expect(ids(ctx({ sessions })).some((i) => i.startsWith("plateau"))).toBe(false);
  });

  it("measures the current training block from session gaps", () => {
    const sessions = [
      session("2026-10-01", [["barbell-bench-press", 80, 8]]),
      session("2026-11-25", [["barbell-bench-press", 80, 8]]),
      session("2026-12-02", [["barbell-bench-press", 80, 8]]),
      session("2026-12-09", [["barbell-bench-press", 80, 8]]),
      session("2026-12-14", [["barbell-bench-press", 80, 8]]),
    ];
    expect(weeksInCurrentBlock(sessions, TODAY)).toBe(3);
    expect(weeksInCurrentBlock([], TODAY)).toBe(0);
  });
});

describe("volume coverage", () => {
  it("flags muscles that got well under the planned sets, suggesting plan exercises", () => {
    // Last 7 days: Thu 10th lower, Fri 11th upper (no rear-delt work), Mon 14th upper (none).
    const upperNoRear: Lift[] = [
      ["barbell-bench-press", 80, 8],
      ["lat-pulldown", 60, 10],
    ];
    const sessions = [
      session("2026-12-11", upperNoRear),
      session("2026-12-14", upperNoRear),
      session("2026-12-10", progressingLower(0)),
    ];
    const coverage = generateInsights(ctx({ sessions })).find((i) => i.id === "coverage");
    expect(coverage).toBeDefined();
    expect(coverage!.title).toMatch(/^Rear delts/);
    expect(coverage!.body).toContain("rear delts 0 of ~6 sets");
    expect(coverage!.body).toContain("Dumbbell Reverse Fly");
  });

  it("does not count today's planned session until it is done", () => {
    // Wednesday (lower day) is today and not trained yet; calves only appear on that day.
    const full: Lift[] = [
      ["barbell-bench-press", 80, 8],
      ["lat-pulldown", 60, 10],
      ["dumbbell-reverse-fly", 10, 12],
    ];
    const sessions = [session("2026-12-11", full), session("2026-12-14", full)];
    const coverage = generateInsights(ctx({ sessions })).find((i) => i.id === "coverage");
    // Last Wednesday (the 9th) is outside the window, so no lower day was due: no calves gap.
    expect(coverage).toBeUndefined();
  });
});

describe("consistency", () => {
  it("is positive when every due session is done", () => {
    const sessions = [
      session("2026-12-11", [["barbell-bench-press", 80, 8]]),
      session("2026-12-14", [["barbell-bench-press", 80, 8]]),
    ];
    const c = generateInsights(ctx({ sessions })).find((i) => i.id === "consistency")!;
    expect(c.severity).toBe("positive");
    expect(c.body).toContain("2 sessions in the last 7 days against 2 planned");
  });

  it("frames missed sessions without pressure", () => {
    const sessions = [
      session("2026-12-01", [["barbell-bench-press", 80, 8]]),
      session("2026-12-14", [["barbell-bench-press", 80, 8]]),
    ];
    const c = generateInsights(ctx({ sessions })).find((i) => i.id === "consistency")!;
    expect(c.severity).toBe("info");
    expect(c.title).toBe("1 of 2 planned sessions this week");
    expect(c.body).not.toMatch(/streak/i);
  });
});

describe("personal records", () => {
  it("reports PRs only when they beat an earlier result", () => {
    const sessions = [
      session("2026-11-20", [["barbell-back-squat", 100, 5]]),
      session("2026-12-09", [["barbell-back-squat", 105, 5]]),
      // First-ever exposure inside the window: not a PR.
      session("2026-12-14", [["romanian-deadlift", 90, 8]]),
    ];
    const prs = recentPersonalRecords(sessions, addDaysIso(TODAY, -13), TODAY);
    expect(prs).toHaveLength(1);
    expect(prs[0].record.exerciseId).toBe("barbell-back-squat");
    expect(prs[0].record.achievedOn).toBe("2026-12-09");
    expect(prs[0].previous).toBeCloseTo(116.7, 1);
    const pr = generateInsights(ctx({ sessions })).find((i) => i.id === "recent-prs")!;
    expect(pr.severity).toBe("positive");
    expect(pr.body).toContain("Barbell Back Squat: est. 1RM 270.1 lb (+12.8 lb)");
  });
});

describe("readiness trend", () => {
  it("raises attention when readiness drops, without diagnosing", () => {
    const checkins = [
      ...["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"].map((d) => checkin(d, "good")),
      ...["2026-12-14", "2026-12-15", "2026-12-16"].map((d) => checkin(d, "poor")),
    ];
    const r = generateInsights(ctx({ checkins })).find((i) => i.id === "readiness-drop")!;
    expect(r.severity).toBe("attention");
    expect(r.body).toContain("Prioritise sleep (your usual is about 7.5 h)");
    expect(r.body).toContain("not a diagnosis");
  });

  it("stays quiet when readiness is steady", () => {
    const checkins = ["10", "11", "12", "13", "14", "15", "16"].map((d) => checkin(`2026-12-${d}`, "good"));
    expect(ids(ctx({ checkins }))).not.toContain("readiness-drop");
  });

  it("puts a pain flag today first", () => {
    const checkins = [checkin(TODAY, "poor", { painFlag: true })];
    const all = generateInsights(ctx({ checkins }));
    expect(all[0].id).toBe("pain-today");
    expect(all[0].body).toMatch(/qualified health professional/);
  });
});

describe("protein adherence", () => {
  const days = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"];

  it("flags protein well under target over logged days (today excluded)", () => {
    const foodEntries = [...days.map((d) => food(d, 110)), food(TODAY, 10)];
    const p = generateInsights(ctx({ foodEntries })).find((i) => i.id === "protein-low")!;
    expect(p.severity).toBe("attention");
    expect(p.body).toContain("averaged 110 g a day against a 160 g target over your last 5 logged days");
  });

  it("praises protein on target", () => {
    const foodEntries = days.map((d) => food(d, 158));
    expect(ids(ctx({ foodEntries }))).toContain("protein-good");
  });

  it("needs a few logged days, and nutrition to be enabled", () => {
    expect(ids(ctx({ foodEntries: days.slice(0, 2).map((d) => food(d, 50)) }))).not.toContain("protein-low");
    const disabled = { ...PROFILE, nutritionEnabled: false };
    expect(ids(ctx({ profile: disabled, targets: null, foodEntries: days.map((d) => food(d, 50)) }))).toEqual(
      [],
    );
  });
});

describe("bodyweight trend vs goal", () => {
  const dates = ["2026-11-19", "2026-11-26", "2026-12-03", "2026-12-10", "2026-12-16"];

  it("warns when fat loss runs faster than ~1% a week", () => {
    const bodyMetrics = dates.map((d, i) => metric(d, 90 - i * 1.2));
    const fatLoss = { ...PROFILE, goal: "fat_loss" as const };
    const w = generateInsights(ctx({ profile: fatLoss, bodyMetrics })).find(
      (i) => i.id === "weight-fast-loss",
    )!;
    expect(w.severity).toBe("attention");
    expect(w.body).toMatch(/trending −1\.\d kg\/week/);
  });

  it("is positive for a sustainable fat-loss pace", () => {
    const bodyMetrics = dates.map((d, i) => metric(d, 90 - i * 0.5));
    const fatLoss = { ...PROFILE, goal: "fat_loss" as const };
    expect(ids(ctx({ profile: fatLoss, bodyMetrics }))).toContain("weight-on-track");
  });

  it("calls out a recomposition signal when weight is steady and waist is down", () => {
    const bodyMetrics = dates.map((d, i) => metric(d, 80 + (i % 2) * 0.2, 86 - i * 0.4));
    const w = generateInsights(ctx({ bodyMetrics })).find((i) => i.id === "weight-recomp-good")!;
    expect(w.body).toContain("waist is down 1.6 cm");
  });

  it("treats strength like a lighter muscle-gain phase", () => {
    const strength = { ...PROFILE, goal: "strength" as const };
    // ~+0.45%/week: fine for muscle gain, too fast for a strength phase.
    const gaining = dates.map((d, i) => metric(d, 80 + i * 0.36));
    expect(ids(ctx({ profile: strength, bodyMetrics: gaining }))).toContain("weight-fast-gain-strength");
    expect(ids(ctx({ profile: { ...PROFILE, goal: "muscle_gain" }, bodyMetrics: gaining }))).not.toContain(
      "weight-fast-gain",
    );
    const losing = dates.map((d, i) => metric(d, 80 - i * 0.5));
    const w = generateInsights(ctx({ profile: strength, bodyMetrics: losing })).find(
      (i) => i.id === "weight-losing-on-strength",
    )!;
    expect(w.severity).toBe("attention");
    expect(w.body).toMatch(/goal is strength/);
    const steady = dates.map((d, i) => metric(d, 80 + (i % 2) * 0.1));
    expect(ids(ctx({ profile: strength, bodyMetrics: steady })).some((id) => id.startsWith("weight-"))).toBe(
      false,
    );
  });

  it("treats general fitness like performance: flags only quick bodyweight changes", () => {
    const general = { ...PROFILE, goal: "general_fitness" as const };
    const fast = dates.map((d, i) => metric(d, 80 - i * 1.0));
    const w = generateInsights(ctx({ profile: general, bodyMetrics: fast })).find(
      (i) => i.id === "weight-performance-drift",
    )!;
    expect(w.body).toMatch(/For general fitness/);
    const gentle = dates.map((d, i) => metric(d, 80 - i * 0.3));
    expect(ids(ctx({ profile: general, bodyMetrics: gentle })).some((id) => id.startsWith("weight-"))).toBe(
      false,
    );
  });

  it("needs enough weigh-ins over enough time", () => {
    const bodyMetrics = [metric("2026-12-10", 90), metric("2026-12-16", 85)];
    expect(generateInsights(ctx({ bodyMetrics, profile: { ...PROFILE, goal: "fat_loss" } }))).toEqual([]);
  });
});

describe("missing-data prompts", () => {
  it("suggests a check-in and weigh-in once the user is training", () => {
    const sessions = [
      session("2026-12-11", [["barbell-bench-press", 80, 8]]),
      session("2026-12-14", [["barbell-bench-press", 80, 8]]),
    ];
    const all = ids(ctx({ sessions }));
    expect(all).toContain("prompt-checkin");
    expect(all).toContain("prompt-weight");
    // Prompts rank last.
    expect(all.slice(-2).sort()).toEqual(["prompt-checkin", "prompt-weight"]);
  });
});

describe("ranking and determinism", () => {
  it("is deterministic and ranks attention above positive items", () => {
    const sessions = history({ upper: () => [["barbell-bench-press", 80, 8]], lower: progressingLower });
    const data = ctx({
      sessions,
      checkins: [checkin("2026-12-15", "good")],
      bodyMetrics: [metric("2026-12-10", 80)],
    });
    const a = generateInsights(data);
    const b = generateInsights(data);
    expect(a).toEqual(b);
    const firstPositive = a.findIndex((i) => i.severity === "positive");
    const lastAttention = a.map((i) => i.severity).lastIndexOf("attention");
    expect(lastAttention).toBeLessThan(firstPositive);
    expect(a.every((i) => i.source === "rules")).toBe(true);
  });
});

describe("weeklySummary", () => {
  it("summarises the last 7 days from the data only", () => {
    const sessions = [
      session("2026-11-28", [["barbell-back-squat", 95, 5]]),
      session("2026-12-01", [["barbell-back-squat", 97.5, 5]]),
      session("2026-12-05", [["barbell-back-squat", 100, 5]]),
      session("2026-12-11", [["barbell-back-squat", 105, 5]]),
      session("2026-12-14", [["barbell-bench-press", 80, 8, 2]]),
    ];
    const data = ctx({
      sessions,
      checkins: [checkin("2026-12-14", "good"), checkin("2026-12-15", "good")],
      foodEntries: [food("2026-12-14", 150), food("2026-12-15", 170)],
      bodyMetrics: [metric("2026-12-08", 81), metric("2026-12-15", 80.4)],
    });
    const s = weeklySummary(data);
    expect(s.sessionsCompleted).toBe(2);
    expect(s.sessionsPlanned).toBe(3);
    expect(s.totalSets).toBe(5);
    expect(s.volumeKg).toBe(105 * 5 * 3 + 80 * 8 * 2);
    expect(s.prs.map((p) => p.exerciseId)).toEqual(["barbell-back-squat"]);
    expect(s.avgReadiness).toBe(100);
    expect(s.avgProtein).toBe(160);
    expect(s.weightChangeKg).toBe(-0.6);
    expect(s.highlights).toContain("2 of 3 planned sessions completed");
    expect(s.highlights).toContain("Bodyweight down 0.6 kg on the week");
  });
});
