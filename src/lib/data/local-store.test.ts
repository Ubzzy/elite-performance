import { beforeEach, describe, expect, it } from "vitest";

import type {
  BodyMetric,
  FoodEntry,
  ProfileInput,
  RecoveryCheckin,
  SavedMeal,
  TrainingPlan,
  UserSupplement,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types";

import {
  DEMO_STORAGE_KEY,
  DEMO_USER_ID,
  hasDemoData,
  LocalDataStore,
  MemoryStorage,
  PHOTOS_NEED_ACCOUNT,
} from "./local-store";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const profileInput = (overrides: Partial<ProfileInput> = {}): ProfileInput => ({
  displayName: "Demo Athlete",
  age: 28,
  sex: "unspecified",
  heightCm: 178,
  weightKg: 78,
  bodyFatPct: null,
  experience: "intermediate",
  goal: "recomposition",
  trainingDays: [1, 3, 5],
  sessionMinutes: 60,
  equipment: ["barbell", "dumbbell", "bench"],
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
  ...overrides,
});

const plan = (name: string): TrainingPlan => ({
  version: 1,
  name,
  splitName: "Upper / Lower",
  rationale: ["Balanced weekly volume"],
  days: [],
  weeklyVolume: { chest: 10 },
  generatedAt: "2026-12-01T10:00:00.000Z",
});

const session = (id: string, startedAt: string, overrides: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id,
  userId: "ignored",
  programId: null,
  dayKey: null,
  title: `Session ${id}`,
  startedAt,
  completedAt: null,
  notes: null,
  exerciseNotes: {},
  ...overrides,
});

const set = (id: string, sessionId: string, overrides: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id,
  sessionId,
  userId: "ignored",
  exerciseId: "barbell-bench-press",
  exerciseOrder: 0,
  setNumber: 1,
  weightKg: 80,
  reps: 8,
  rir: 2,
  completed: true,
  isWarmup: false,
  substitutedFrom: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

const metric = (id: string, measuredOn: string, weightKg: number): BodyMetric => ({
  id,
  userId: "ignored",
  measuredOn,
  weightKg,
  waistCm: null,
  chestCm: null,
  shouldersCm: null,
  armCm: null,
  forearmCm: null,
  thighCm: null,
  calfCm: null,
  hipsCm: null,
  bodyFatPct: null,
});

const food = (
  id: string,
  eatenOn: string,
  createdAt: string,
  overrides: Partial<FoodEntry> = {},
): FoodEntry => ({
  id,
  userId: "ignored",
  eatenOn,
  meal: "lunch",
  name: `Food ${id}`,
  savedMealId: null,
  isEstimate: false,
  source: null,
  foodRef: null,
  portionGrams: null,
  createdAt,
  calories: 500,
  proteinG: 40,
  carbsG: 50,
  fatG: 15,
  fiberG: 8,
  ...overrides,
});

const meal = (id: string, name: string): SavedMeal => ({
  id,
  userId: "ignored",
  name,
  calories: 600,
  proteinG: 45,
  carbsG: 60,
  fatG: 18,
  fiberG: 9,
});

const supplement = (id: string, name: string): UserSupplement => ({
  id,
  userId: "ignored",
  kind: "creatine",
  name,
  dose: "5 g",
  reminder: true,
});

const checkin = (id: string, checkinDate: string, energy = 4): RecoveryCheckin => ({
  id,
  userId: "ignored",
  checkinDate,
  sleepHours: 7,
  sleepQuality: 4,
  energy,
  soreness: 2,
  stress: 2,
  painFlag: false,
  note: null,
});

// ---------------------------------------------------------------------------

let storage: MemoryStorage;
let store: LocalDataStore;

beforeEach(() => {
  storage = new MemoryStorage();
  store = new LocalDataStore(storage);
});

describe("LocalDataStore basics", () => {
  it("identifies as the demo adapter without photo support", () => {
    expect(store.mode).toBe("demo");
    expect(store.supportsPhotos).toBe(false);
    expect(store.userId).toBe(DEMO_USER_ID);
  });

  it("persists one JSON document under ep-demo-v1 shared between instances", async () => {
    await store.saveProfile(profileInput());
    const raw = storage.getItem(DEMO_STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw as string).profile.displayName).toBe("Demo Athlete");
    const other = new LocalDataStore(storage);
    expect((await other.getProfile())?.displayName).toBe("Demo Athlete");
  });

  it("recovers from a corrupted document instead of throwing", async () => {
    storage.setItem(DEMO_STORAGE_KEY, "{not json");
    expect(await store.getProfile()).toBeNull();
    expect(await store.listSessions()).toEqual([]);
  });

  it("reports a friendly error when storage refuses writes", async () => {
    const full = new MemoryStorage();
    full.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    const s = new LocalDataStore(full);
    await expect(s.saveProfile(profileInput())).rejects.toThrow(/storage is full/);
  });

  it("works with no injected storage outside the browser (memory fallback)", async () => {
    const s = new LocalDataStore();
    await s.saveProfile(profileInput());
    expect(await s.getProfile()).not.toBeNull();
  });
});

describe("profile", () => {
  it("returns null before onboarding", async () => {
    expect(await store.getProfile()).toBeNull();
  });

  it("creates then updates, keeping id and createdAt", async () => {
    const first = await store.saveProfile(profileInput());
    expect(first.id).toBe(DEMO_USER_ID);
    expect(first.createdAt).toBe(first.updatedAt);
    await new Promise((r) => setTimeout(r, 5));
    const second = await store.saveProfile(profileInput({ weightKg: 80 }));
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(first.createdAt);
    expect(second.updatedAt > first.updatedAt).toBe(true);
    expect((await store.getProfile())?.weightKg).toBe(80);
  });
});

describe("programs", () => {
  it("has no active program initially", async () => {
    expect(await store.getActiveProgram()).toBeNull();
  });

  it("keeps exactly one active program", async () => {
    const a = await store.activateProgram(plan("A"));
    const b = await store.activateProgram(plan("B"));
    expect(a.id).not.toBe(b.id);
    expect(b.isActive).toBe(true);
    expect(b.userId).toBe(DEMO_USER_ID);
    const active = await store.getActiveProgram();
    expect(active?.id).toBe(b.id);
    const bundle = await store.exportAll();
    expect(bundle.programs).toHaveLength(2);
    expect(bundle.programs.filter((p) => p.isActive)).toHaveLength(1);
  });
  it("saves this week's changes without touching the plan, and a plan edit keeps them", async () => {
    const p = await store.activateProgram(plan("A"));
    const weekChanges = [
      { week: "2027-01-04", moved: { a: "2027-01-05" }, skipped: [], updatedAt: "2027-01-05T10:00:00.000Z" },
    ];
    const saved = await store.saveWeekChanges(p.id, weekChanges);
    expect(saved.weekChanges).toEqual(weekChanges);
    expect(saved.plan).toEqual(p.plan);
    expect(saved.customized).toBe(false);
    const edited = await store.updateProgram({ ...saved, plan: plan("A (edited)"), customized: true });
    expect(edited.weekChanges).toEqual(weekChanges);
    expect((await new LocalDataStore(storage).getActiveProgram())?.weekChanges).toEqual(weekChanges);
    await expect(store.saveWeekChanges("nope", [])).rejects.toThrow(/no longer exists/);
  });

  it("starts new programs unpaused and not customized", async () => {
    const p = await store.activateProgram(plan("A"));
    expect(p).toMatchObject({ pausedAt: null, customized: false });
  });

  it("updates a program in place without changing which one is active", async () => {
    const older = await store.activateProgram(plan("Old"));
    const current = await store.activateProgram(plan("Current"));

    const edited = await store.updateProgram({
      ...current,
      plan: plan("Current (edited)"),
      customized: true,
      pausedAt: "2026-12-24T09:00:00.000Z",
    });
    expect(edited).toMatchObject({
      id: current.id,
      isActive: true,
      customized: true,
      pausedAt: "2026-12-24T09:00:00.000Z",
      createdAt: current.createdAt,
      userId: DEMO_USER_ID,
    });
    expect(edited.plan.name).toBe("Current (edited)");
    expect(await store.getActiveProgram()).toEqual(edited);

    // Trying to flip the active flag through updateProgram is ignored.
    const stillInactive = await store.updateProgram({ ...older, isActive: true, plan: plan("Old v2") });
    expect(stillInactive.isActive).toBe(false);
    expect(stillInactive.plan.name).toBe("Old v2");
    expect((await store.getActiveProgram())?.id).toBe(current.id);
    const all = (await store.exportAll()).programs;
    expect(all).toHaveLength(2);
    expect(all.filter((p) => p.isActive).map((p) => p.id)).toEqual([current.id]);

    // Resume.
    const resumed = await store.updateProgram({ ...edited, pausedAt: null });
    expect(resumed.pausedAt).toBeNull();
  });

  it("rejects an unknown program id without writing anything", async () => {
    const p = await store.activateProgram(plan("A"));
    const before = storage.getItem(DEMO_STORAGE_KEY);
    await expect(store.updateProgram({ ...p, id: "does-not-exist" })).rejects.toThrow(/no longer exists/);
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(before);
  });
});

describe("older stored documents", () => {
  it("defaults fields added after the document was written", async () => {
    const legacyProfile: Record<string, unknown> = {
      ...profileInput(),
      id: DEMO_USER_ID,
      createdAt: "x",
      updatedAt: "x",
    };
    delete legacyProfile.priorityMuscles;
    const legacySession: Record<string, unknown> = {
      ...session("s1", "2026-12-01T09:00:00.000Z"),
      userId: DEMO_USER_ID,
    };
    delete legacySession.exerciseNotes;
    const legacyMetric: Record<string, unknown> = { ...metric("m1", "2026-12-01", 80), userId: DEMO_USER_ID };
    delete legacyMetric.hipsCm;
    const legacyFood: Record<string, unknown> = {
      ...food("f1", "2026-12-01", "2026-12-01T12:00:00.000Z"),
      userId: DEMO_USER_ID,
    };
    delete legacyFood.source;
    delete legacyFood.foodRef;
    delete legacyFood.portionGrams;
    storage.setItem(
      DEMO_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        profile: legacyProfile,
        programs: [
          {
            id: "p1",
            userId: DEMO_USER_ID,
            plan: plan("Old"),
            isActive: true,
            createdAt: "2026-11-01T00:00:00.000Z",
          },
        ],
        sessions: [legacySession],
        sets: [],
        bodyMetrics: [legacyMetric],
        foodEntries: [legacyFood],
        // savedMeals, supplements, dailyLogs and recoveryCheckins missing entirely
      }),
    );

    expect((await store.getProfile())?.priorityMuscles).toEqual([]);
    expect(await store.getActiveProgram()).toMatchObject({ id: "p1", pausedAt: null, customized: false });
    expect((await store.getSession("s1"))?.session.exerciseNotes).toEqual({});
    expect((await store.listBodyMetrics())[0].hipsCm).toBeNull();
    expect((await store.listFoodEntries({ from: "2026-12-01", to: "2026-12-01" }))[0]).toMatchObject({
      source: null,
      foodRef: null,
      portionGrams: null,
    });
    expect(await store.listSupplements()).toEqual([]);

    // The program from the old document can still be updated.
    const updated = await store.updateProgram({
      ...(await store.getActiveProgram())!,
      customized: true,
    });
    expect(updated).toMatchObject({ id: "p1", isActive: true, customized: true, pausedAt: null });
  });

  it("persists the new fields", async () => {
    await store.saveProfile(profileInput({ priorityMuscles: ["side_delts", "upper_chest"] }));
    await store.saveSession(
      session("s9", "2026-12-02T09:00:00.000Z", { exerciseNotes: { squat: "Belt on" } }),
    );
    await store.saveBodyMetric({ ...metric("m9", "2026-12-02", 80), hipsCm: 97.5 });
    await store.saveFoodEntry({
      ...food("f9", "2026-12-02", "2026-12-02T12:00:00.000Z"),
      source: "database",
      foodRef: "cnf-1",
      portionGrams: 150,
    });
    const fresh = new LocalDataStore(storage);
    expect((await fresh.getProfile())?.priorityMuscles).toEqual(["side_delts", "upper_chest"]);
    expect((await fresh.getSession("s9"))?.session.exerciseNotes).toEqual({ squat: "Belt on" });
    expect((await fresh.listBodyMetrics())[0].hipsCm).toBe(97.5);
    expect((await fresh.listFoodEntries({ from: "2026-12-02", to: "2026-12-02" }))[0]).toMatchObject({
      source: "database",
      foodRef: "cnf-1",
      portionGrams: 150,
    });
  });
});

describe("workouts", () => {
  beforeEach(async () => {
    await store.saveSession(session("s1", "2026-12-01T09:00:00.000Z"));
    await store.saveSession(session("s2", "2026-12-03T09:00:00.000Z"));
    await store.saveSession(session("s3", "2026-12-05T09:00:00.000Z"));
  });

  it("lists sessions most recent first, with limit and range", async () => {
    expect((await store.listSessions()).map((s) => s.session.id)).toEqual(["s3", "s2", "s1"]);
    expect((await store.listSessions({ limit: 2 })).map((s) => s.session.id)).toEqual(["s3", "s2"]);
    const ranged = await store.listSessions({ range: { from: "2026-12-02", to: "2026-12-03" } });
    expect(ranged.map((s) => s.session.id)).toEqual(["s2"]);
  });

  it("upserts a session by id and stamps the demo user", async () => {
    const saved = await store.saveSession(session("s1", "2026-12-01T09:00:00.000Z", { title: "Renamed" }));
    expect(saved.userId).toBe(DEMO_USER_ID);
    expect(await store.listSessions()).toHaveLength(3);
    expect((await store.getSession("s1"))?.session.title).toBe("Renamed");
  });

  it("returns null for an unknown session", async () => {
    expect(await store.getSession("nope")).toBeNull();
  });

  it("saves sets idempotently and returns them in exercise/set order", async () => {
    const sets = [
      set("x3", "s1", { exerciseOrder: 1, setNumber: 1, exerciseId: "barbell-row" }),
      set("x2", "s1", { setNumber: 2 }),
      set("x1", "s1", { setNumber: 1 }),
    ];
    await store.saveSets(sets);
    await store.saveSets(sets); // retry after a "dropped connection"
    const loaded = await store.getSession("s1");
    expect(loaded?.sets.map((s) => s.id)).toEqual(["x1", "x2", "x3"]);
    expect(loaded?.sets.every((s) => s.userId === DEMO_USER_ID)).toBe(true);

    await store.saveSets([set("x1", "s1", { setNumber: 1, reps: 10 })]);
    const updated = await store.getSession("s1");
    expect(updated?.sets).toHaveLength(3);
    expect(updated?.sets.find((s) => s.id === "x1")?.reps).toBe(10);
  });

  it("treats an empty saveSets call as a no-op", async () => {
    await expect(store.saveSets([])).resolves.toBeUndefined();
  });

  it("rejects sets for a session that does not exist", async () => {
    await expect(store.saveSets([set("orphan", "missing")])).rejects.toThrow(/doesn't exist/);
    expect((await store.exportAll()).sessions.flatMap((s) => s.sets)).toHaveLength(0);
  });

  it("deletes a single set", async () => {
    await store.saveSets([set("x1", "s1"), set("x2", "s1", { setNumber: 2 })]);
    await store.deleteSet("x1");
    expect((await store.getSession("s1"))?.sets.map((s) => s.id)).toEqual(["x2"]);
  });

  it("cascades a session delete to its sets only", async () => {
    await store.saveSets([set("a", "s1"), set("b", "s2")]);
    await store.deleteSession("s1");
    expect(await store.getSession("s1")).toBeNull();
    const all = (await store.exportAll()).sessions.flatMap((s) => s.sets);
    expect(all.map((s) => s.id)).toEqual(["b"]);
  });

  it("lists completed working sets of one exercise, most recent session first", async () => {
    await store.saveSets([
      set("old", "s1", { weightKg: 75 }),
      set("warm", "s2", { isWarmup: true, weightKg: 40 }),
      set("skipped", "s2", { completed: false, setNumber: 2 }),
      set("mid", "s2", { setNumber: 3, weightKg: 77.5 }),
      set("other", "s3", { exerciseId: "back-squat" }),
    ]);
    const history = await store.listExerciseHistory("barbell-bench-press");
    expect(history.map((h) => h.session.id)).toEqual(["s2", "s1"]);
    expect(history[0].sets.map((s) => s.id)).toEqual(["mid"]);
    expect(await store.listExerciseHistory("barbell-bench-press", 1)).toHaveLength(1);
    expect(await store.listExerciseHistory("unknown")).toEqual([]);
  });
});

describe("body metrics", () => {
  it("lists oldest first and filters by range", async () => {
    await store.saveBodyMetric(metric("m2", "2026-12-10", 78));
    await store.saveBodyMetric(metric("m1", "2026-12-01", 79));
    await store.saveBodyMetric(metric("m3", "2026-12-20", 77.5));
    expect((await store.listBodyMetrics()).map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
    const ranged = await store.listBodyMetrics({ from: "2026-12-05", to: "2026-12-15" });
    expect(ranged.map((m) => m.id)).toEqual(["m2"]);
  });

  it("upserts on measuredOn, keeping the original row id", async () => {
    await store.saveBodyMetric(metric("m1", "2026-12-01", 79));
    const saved = await store.saveBodyMetric(metric("m-new", "2026-12-01", 78.6));
    expect(saved.id).toBe("m1");
    const list = await store.listBodyMetrics();
    expect(list).toHaveLength(1);
    expect(list[0].weightKg).toBe(78.6);
    expect(list[0].userId).toBe(DEMO_USER_ID);
  });

  it("deletes by id", async () => {
    await store.saveBodyMetric(metric("m1", "2026-12-01", 79));
    await store.deleteBodyMetric("m1");
    expect(await store.listBodyMetrics()).toEqual([]);
  });
});

describe("progress photos", () => {
  it("lists none and explains that photos need an account", async () => {
    expect(await store.listPhotos()).toEqual([]);
    const photo = {
      id: "p",
      userId: DEMO_USER_ID,
      storagePath: "x",
      takenOn: "2026-12-01",
      pose: "front" as const,
      note: null,
    };
    await expect(
      store.uploadPhoto(new Blob(["x"]), { takenOn: "2026-12-01", pose: "front", note: null }),
    ).rejects.toThrow(PHOTOS_NEED_ACCOUNT);
    await expect(store.getPhotoUrl(photo)).rejects.toThrow(/need an account/);
    await expect(store.deletePhoto(photo)).rejects.toThrow(/need an account/);
  });
});

describe("nutrition", () => {
  it("lists food entries in range by date then creation time", async () => {
    await store.saveFoodEntry(food("f3", "2026-12-02", "2026-12-02T08:00:00.000Z"));
    await store.saveFoodEntry(food("f2", "2026-12-01", "2026-12-01T19:00:00.000Z"));
    await store.saveFoodEntry(food("f1", "2026-12-01", "2026-12-01T08:00:00.000Z"));
    await store.saveFoodEntry(food("f0", "2026-11-30", "2026-11-30T08:00:00.000Z"));
    const list = await store.listFoodEntries({ from: "2026-12-01", to: "2026-12-02" });
    expect(list.map((f) => f.id)).toEqual(["f1", "f2", "f3"]);
  });

  it("upserts and deletes food entries", async () => {
    await store.saveFoodEntry(food("f1", "2026-12-01", "2026-12-01T08:00:00.000Z"));
    const saved = await store.saveFoodEntry(
      food("f1", "2026-12-01", "2026-12-01T08:00:00.000Z", { calories: 420 }),
    );
    expect(saved.userId).toBe(DEMO_USER_ID);
    const day = { from: "2026-12-01", to: "2026-12-01" };
    expect(await store.listFoodEntries(day)).toHaveLength(1);
    expect((await store.listFoodEntries(day))[0].calories).toBe(420);
    await store.deleteFoodEntry("f1");
    expect(await store.listFoodEntries(day)).toEqual([]);
  });

  it("lists saved meals alphabetically and upserts by id", async () => {
    await store.saveSavedMeal(meal("m1", "Overnight oats"));
    await store.saveSavedMeal(meal("m2", "Chicken rice bowl"));
    await store.saveSavedMeal({ ...meal("m1", "Overnight oats"), calories: 450 });
    const meals = await store.listSavedMeals();
    expect(meals.map((m) => m.name)).toEqual(["Chicken rice bowl", "Overnight oats"]);
    expect(meals[1].calories).toBe(450);
  });

  it("deleting a saved meal keeps logged entries but unlinks them", async () => {
    await store.saveSavedMeal(meal("m1", "Overnight oats"));
    await store.saveFoodEntry(food("f1", "2026-12-01", "2026-12-01T08:00:00.000Z", { savedMealId: "m1" }));
    await store.deleteSavedMeal("m1");
    expect(await store.listSavedMeals()).toEqual([]);
    const [entry] = await store.listFoodEntries({ from: "2026-12-01", to: "2026-12-01" });
    expect(entry.savedMealId).toBeNull();
  });
});

describe("supplements and daily log", () => {
  it("keeps supplements in insertion order and upserts by id", async () => {
    await store.saveSupplement(supplement("c", "Creatine"));
    await store.saveSupplement(supplement("p", "Whey protein"));
    await store.saveSupplement({ ...supplement("c", "Creatine monohydrate") });
    expect((await store.listSupplements()).map((s) => s.name)).toEqual([
      "Creatine monohydrate",
      "Whey protein",
    ]);
  });

  it("returns an empty, unsaved log for a new day", async () => {
    const log = await store.getDailyLog("2026-12-01");
    expect(log).toEqual({ userId: DEMO_USER_ID, logDate: "2026-12-01", waterMl: 0, supplementsTaken: [] });
    expect(await store.listDailyLogs({ from: "2026-12-01", to: "2026-12-01" })).toEqual([]);
  });

  it("upserts daily logs by date, dedupes supplements and lists oldest first", async () => {
    await store.saveDailyLog({ userId: "x", logDate: "2026-12-02", waterMl: 1000, supplementsTaken: [] });
    await store.saveDailyLog({
      userId: "x",
      logDate: "2026-12-01",
      waterMl: 500.4,
      supplementsTaken: ["c", "c"],
    });
    await store.saveDailyLog({ userId: "x", logDate: "2026-12-02", waterMl: 2250, supplementsTaken: ["c"] });
    const logs = await store.listDailyLogs({ from: "2026-12-01", to: "2026-12-31" });
    expect(logs.map((l) => [l.logDate, l.waterMl])).toEqual([
      ["2026-12-01", 500],
      ["2026-12-02", 2250],
    ]);
    expect(logs[0].supplementsTaken).toEqual(["c"]);
    expect((await store.getDailyLog("2026-12-02")).waterMl).toBe(2250);
  });

  it("removes a deleted supplement from daily logs", async () => {
    await store.saveSupplement(supplement("c", "Creatine"));
    await store.saveDailyLog({
      userId: "x",
      logDate: "2026-12-01",
      waterMl: 0,
      supplementsTaken: ["c", "other"],
    });
    await store.deleteSupplement("c");
    expect(await store.listSupplements()).toEqual([]);
    expect((await store.getDailyLog("2026-12-01")).supplementsTaken).toEqual(["other"]);
  });
});

describe("recovery", () => {
  it("upserts on checkinDate, keeps the first id, lists oldest first with range", async () => {
    await store.saveRecoveryCheckin(checkin("r2", "2026-12-02"));
    await store.saveRecoveryCheckin(checkin("r1", "2026-12-01"));
    const replaced = await store.saveRecoveryCheckin(checkin("r-new", "2026-12-02", 2));
    expect(replaced.id).toBe("r2");
    const all = await store.listRecoveryCheckins();
    expect(all.map((c) => [c.id, c.energy])).toEqual([
      ["r1", 4],
      ["r2", 2],
    ]);
    expect(
      (await store.listRecoveryCheckins({ from: "2026-12-02", to: "2026-12-09" })).map((c) => c.id),
    ).toEqual(["r2"]);
  });
});

describe("privacy", () => {
  it("exports everything the user has stored", async () => {
    await store.saveProfile(profileInput());
    await store.activateProgram(plan("A"));
    await store.saveSession(session("s1", "2026-12-01T09:00:00.000Z"));
    await store.saveSets([set("x1", "s1")]);
    await store.saveBodyMetric(metric("m1", "2026-12-01", 79));
    await store.saveFoodEntry(food("f1", "2026-12-01", "2026-12-01T08:00:00.000Z"));
    await store.saveSavedMeal(meal("m1", "Oats"));
    await store.saveSupplement(supplement("c", "Creatine"));
    await store.saveDailyLog({ userId: "x", logDate: "2026-12-01", waterMl: 750, supplementsTaken: ["c"] });
    await store.saveRecoveryCheckin(checkin("r1", "2026-12-01"));

    const bundle = await store.exportAll();
    expect(bundle.mode).toBe("demo");
    expect(typeof bundle.exportedAt).toBe("string");
    expect(bundle.profile?.displayName).toBe("Demo Athlete");
    expect(bundle.programs).toHaveLength(1);
    expect(bundle.sessions).toHaveLength(1);
    expect(bundle.sessions[0].sets).toHaveLength(1);
    expect(bundle.bodyMetrics).toHaveLength(1);
    expect(bundle.foodEntries).toHaveLength(1);
    expect(bundle.savedMeals).toHaveLength(1);
    expect(bundle.supplements).toHaveLength(1);
    expect(bundle.dailyLogs).toHaveLength(1);
    expect(bundle.recoveryCheckins).toHaveLength(1);
    expect(bundle.photos).toEqual([]);
  });

  it("deleteAllData removes the storage key", async () => {
    await store.saveProfile(profileInput());
    expect(hasDemoData(storage)).toBe(true);
    await store.deleteAllData();
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBeNull();
    expect(await store.getProfile()).toBeNull();
    expect(hasDemoData(storage)).toBe(false);
  });
});

describe("hasDemoData", () => {
  it("is false for empty, missing or corrupted storage", () => {
    expect(hasDemoData(storage)).toBe(false);
    storage.setItem(DEMO_STORAGE_KEY, "garbage");
    expect(hasDemoData(storage)).toBe(false);
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ version: 1, profile: null, sessions: [] }));
    expect(hasDemoData(storage)).toBe(false);
  });

  it("is true once anything meaningful is stored", async () => {
    await store.saveSession(session("s1", "2026-12-01T09:00:00.000Z"));
    expect(hasDemoData(storage)).toBe(true);
  });
});
