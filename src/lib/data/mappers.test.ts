import { describe, expect, it } from "vitest";
import type {
  BodyMetric,
  DailyLog,
  FoodEntry,
  Profile,
  ProfileInput,
  Program,
  ProgressPhoto,
  RecoveryCheckin,
  SavedMeal,
  UserSupplement,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types";
import {
  bodyMetricFromRow,
  bodyMetricToRow,
  checkinFromRow,
  checkinToRow,
  dailyLogFromRow,
  dailyLogToRow,
  emptyDailyLog,
  foodEntryFromRow,
  foodEntryToRow,
  photoFromRow,
  photoToRow,
  profileFromRow,
  profileToRow,
  programFromRow,
  programToRow,
  savedMealFromRow,
  savedMealToRow,
  sessionFromRow,
  sessionToRow,
  sessionWithSetsFromRow,
  setFromRow,
  setToRow,
  supplementFromRow,
  supplementToRow,
  toDateString,
  toNum,
  type ProfileRow,
} from "./mappers";

const UID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const TS = "2026-12-26T10:00:00.000Z";

const profile: Profile = {
  id: UID,
  displayName: "Alex",
  age: 23,
  sex: "male",
  heightCm: 178.5,
  weightKg: 82.4,
  bodyFatPct: 18,
  experience: "intermediate",
  goal: "recomposition",
  trainingDays: [1, 3, 5],
  sessionMinutes: 60,
  equipment: ["barbell", "bench", "dumbbell"],
  limitations: ["shoulder_sensitive"],
  limitationNotes: "Left shoulder dislikes overhead work",
  dietPreferences: ["halal"],
  allergies: ["peanuts"],
  activityLevel: "moderate",
  typicalSleepHours: 7.5,
  units: "metric",
  nutritionEnabled: true,
  nutritionOverrides: { proteinG: 170 },
  hiddenModules: ["insight"],
  dashboardOrder: ["insight", "today_workout"],
  aiConsent: false,
  onboardingComplete: true,
  createdAt: TS,
  updatedAt: TS,
};

function inputOf(p: Profile): ProfileInput {
  const copy: Partial<Profile> = { ...p };
  delete copy.id;
  delete copy.createdAt;
  delete copy.updatedAt;
  return copy as ProfileInput;
}

describe("scalar helpers", () => {
  it("toNum handles numeric strings, numbers and nulls", () => {
    expect(toNum("80.50")).toBe(80.5);
    expect(toNum(12)).toBe(12);
    expect(toNum(null)).toBeNull();
    expect(toNum(undefined)).toBeNull();
    expect(toNum("")).toBeNull();
    expect(toNum("abc")).toBeNull();
  });

  it("toDateString keeps the calendar day", () => {
    expect(toDateString("2026-12-01")).toBe("2026-12-01");
    expect(toDateString("2026-12-01T00:00:00+00:00")).toBe("2026-12-01");
    expect(toDateString(new Date(2026, 11, 1))).toBe("2026-12-01");
  });
});

describe("profile", () => {
  it("round-trips domain → row → domain", () => {
    const { id, createdAt, updatedAt, ...input } = profile;
    const row: ProfileRow = { ...profileToRow(input, id), created_at: createdAt, updated_at: updatedAt };
    expect(profileFromRow(row)).toEqual(profile);
  });

  it("writes the owner id it is given and snake_case columns", () => {
    const row = profileToRow(inputOf(profile), OTHER);
    expect(row.id).toBe(OTHER);
    expect(row).toMatchObject({
      display_name: "Alex",
      height_cm: 178.5,
      ai_consent: false,
      training_days: [1, 3, 5],
    });
    expect(row).not.toHaveProperty("created_at");
  });

  it("normalizes numeric strings, Date timestamps, null jsonb and unsorted days", () => {
    const row = {
      ...profileToRow(inputOf(profile), profile.id),
      height_cm: "178.5",
      weight_kg: "82.40",
      body_fat_pct: null,
      typical_sleep_hours: "7.5",
      training_days: [5, 1, 3],
      nutrition_overrides: null,
      created_at: new Date(TS),
      updated_at: TS,
    } satisfies ProfileRow;
    const p = profileFromRow(row);
    expect(p.heightCm).toBe(178.5);
    expect(p.weightKg).toBe(82.4);
    expect(p.bodyFatPct).toBeNull();
    expect(p.trainingDays).toEqual([1, 3, 5]);
    expect(p.nutritionOverrides).toEqual({});
    expect(p.createdAt).toBe(TS);
  });

  it("dedupes array fields on write", () => {
    const row = profileToRow(
      { ...inputOf(profile), trainingDays: [5, 1, 5], equipment: ["barbell", "barbell"] },
      profile.id,
    );
    expect(row.training_days).toEqual([1, 5]);
    expect(row.equipment).toEqual(["barbell"]);
  });
});

describe("program", () => {
  it("round-trips", () => {
    const program: Program = {
      id: "p1",
      userId: UID,
      isActive: true,
      createdAt: TS,
      plan: {
        version: 1,
        name: "Upper/Lower",
        splitName: "upper_lower",
        rationale: ["4 days available"],
        days: [],
        weeklyVolume: { chest: 10 },
        generatedAt: TS,
      },
    };
    expect(programFromRow(programToRow(program, UID))).toEqual(program);
  });
});

describe("workouts", () => {
  const session: WorkoutSession = {
    id: "s1",
    userId: UID,
    programId: "p1",
    dayKey: "upper-a",
    title: "Upper A",
    startedAt: TS,
    completedAt: null,
    notes: null,
  };
  const set: WorkoutSet = {
    id: "set1",
    sessionId: "s1",
    userId: UID,
    exerciseId: "barbell-bench-press",
    exerciseOrder: 0,
    setNumber: 1,
    weightKg: 82.5,
    reps: 8,
    rir: 2,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: TS,
  };

  it("round-trips sessions", () => {
    expect(sessionFromRow(sessionToRow(session, UID))).toEqual(session);
    const done = { ...session, completedAt: "2026-12-26T11:00:00.000Z", notes: "Felt strong" };
    expect(sessionFromRow(sessionToRow(done, UID))).toEqual(done);
  });

  it("round-trips sets, including nulls and numeric strings", () => {
    expect(setFromRow(setToRow(set, UID))).toEqual(set);
    const blank = { ...set, weightKg: null, reps: null, rir: null, substitutedFrom: "dumbbell-bench-press" };
    expect(setFromRow(setToRow(blank, UID))).toEqual(blank);
    expect(setFromRow({ ...setToRow(set, UID), weight_kg: "82.50", rir: "1.5" })).toMatchObject({
      weightKg: 82.5,
      rir: 1.5,
    });
  });

  it("forces the owner id on write", () => {
    expect(sessionToRow({ ...session, userId: OTHER }, UID).user_id).toBe(UID);
    expect(setToRow({ ...set, userId: OTHER }, UID).user_id).toBe(UID);
  });

  it("maps embedded sets sorted by exercise order then set number", () => {
    const rows = [
      setToRow({ ...set, id: "c", exerciseOrder: 1, setNumber: 1 }, UID),
      setToRow({ ...set, id: "b", exerciseOrder: 0, setNumber: 2 }, UID),
      setToRow({ ...set, id: "a", exerciseOrder: 0, setNumber: 1 }, UID),
    ];
    const out = sessionWithSetsFromRow({ ...sessionToRow(session, UID), workout_sets: rows });
    expect(out.session).toEqual(session);
    expect(out.sets.map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(sessionWithSetsFromRow({ ...sessionToRow(session, UID), workout_sets: null }).sets).toEqual([]);
  });
});

describe("body metrics and photos", () => {
  it("round-trips a body metric", () => {
    const m: BodyMetric = {
      id: "m1",
      userId: UID,
      measuredOn: "2026-12-01",
      weightKg: 80.2,
      waistCm: 84,
      chestCm: 102.5,
      shouldersCm: null,
      armCm: 37,
      forearmCm: null,
      thighCm: 58,
      calfCm: 38,
      bodyFatPct: null,
    };
    expect(bodyMetricFromRow(bodyMetricToRow(m, UID))).toEqual(m);
    expect(
      bodyMetricFromRow({
        ...bodyMetricToRow(m, UID),
        weight_kg: "80.20",
        measured_on: new Date(2026, 11, 1),
      }),
    ).toEqual(m);
  });

  it("round-trips a progress photo", () => {
    const p: ProgressPhoto = {
      id: "ph1",
      userId: UID,
      storagePath: `${UID}/ph1.jpg`,
      takenOn: "2026-12-01",
      pose: "side",
      note: null,
    };
    expect(photoFromRow(photoToRow(p, UID))).toEqual(p);
  });
});

describe("nutrition", () => {
  it("round-trips a food entry", () => {
    const e: FoodEntry = {
      id: "f1",
      userId: UID,
      eatenOn: "2026-12-26",
      meal: "lunch",
      name: "Chicken rice bowl",
      savedMealId: null,
      isEstimate: true,
      createdAt: TS,
      calories: 650,
      proteinG: 45,
      carbsG: 70.5,
      fatG: 18,
      fiberG: 6,
    };
    expect(foodEntryFromRow(foodEntryToRow(e, UID))).toEqual(e);
    expect(foodEntryFromRow({ ...foodEntryToRow(e, UID), calories: "650.0", carbs_g: "70.5" })).toEqual(e);
  });

  it("round-trips a saved meal", () => {
    const m: SavedMeal = {
      id: "sm1",
      userId: UID,
      name: "Oats",
      calories: 400,
      proteinG: 20,
      carbsG: 60,
      fatG: 8,
      fiberG: 9,
    };
    expect(savedMealFromRow(savedMealToRow(m, UID))).toEqual(m);
  });
});

describe("supplements, daily log, recovery", () => {
  it("round-trips a supplement", () => {
    const s: UserSupplement = {
      id: "su1",
      userId: UID,
      kind: "creatine",
      name: "Creatine",
      dose: "5 g",
      reminder: true,
    };
    expect(supplementFromRow(supplementToRow(s, UID))).toEqual(s);
  });

  it("round-trips a daily log and dedupes supplements", () => {
    const l: DailyLog = { userId: UID, logDate: "2026-12-26", waterMl: 2500, supplementsTaken: ["su1"] };
    expect(dailyLogFromRow(dailyLogToRow(l, UID))).toEqual(l);
    expect(dailyLogToRow({ ...l, supplementsTaken: ["su1", "su1"] }, UID).supplements_taken).toEqual(["su1"]);
    expect(dailyLogFromRow({ ...dailyLogToRow(l, UID), supplements_taken: null }).supplementsTaken).toEqual(
      [],
    );
  });

  it("builds an empty daily log", () => {
    expect(emptyDailyLog(UID, "2026-12-26")).toEqual({
      userId: UID,
      logDate: "2026-12-26",
      waterMl: 0,
      supplementsTaken: [],
    });
  });

  it("round-trips a recovery check-in", () => {
    const c: RecoveryCheckin = {
      id: "c1",
      userId: UID,
      checkinDate: "2026-12-26",
      sleepHours: 6.5,
      sleepQuality: 3,
      energy: 4,
      soreness: 2,
      stress: 3,
      painFlag: false,
      note: null,
    };
    expect(checkinFromRow(checkinToRow(c, UID))).toEqual(c);
    expect(checkinFromRow({ ...checkinToRow(c, UID), sleep_hours: "6.5" })).toEqual(c);
  });
});
