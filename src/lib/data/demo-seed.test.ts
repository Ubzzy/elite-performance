import { describe, expect, it } from "vitest";
import { detectPlateau, getExercise, suggestNext } from "@/lib/domain/training";
import { LocalDataStore, MemoryStorage } from "./local-store";
import { seedDemoIfEmpty } from "./demo-seed";

describe("seedDemoIfEmpty", () => {
  it("seeds a complete, labelled demo dataset once", async () => {
    const store = new LocalDataStore(new MemoryStorage());
    await seedDemoIfEmpty(store);
    const profile = await store.getProfile();
    expect(profile?.displayName).toBe("Demo Athlete");
    expect(profile?.onboardingComplete).toBe(true);
    expect(await store.getActiveProgram()).not.toBeNull();
    const sessions = await store.listSessions();
    expect(sessions.length).toBeGreaterThan(20);
    expect(sessions.every((s) => s.session.completedAt)).toBe(true);
    expect((await store.listBodyMetrics()).length).toBe(7);
    expect((await store.listRecoveryCheckins()).length).toBe(15);
    expect((await store.listSavedMeals()).length).toBe(4);

    // Idempotent: a second call adds nothing.
    await seedDemoIfEmpty(store);
    expect((await store.listSessions()).length).toBe(sessions.length);
  });

  it("fills the newer fields with sensible sample values", async () => {
    const store = new LocalDataStore(new MemoryStorage());
    await seedDemoIfEmpty(store);
    expect((await store.getProfile())?.priorityMuscles).toEqual(["side_delts", "upper_chest"]);
    const program = await store.getActiveProgram();
    expect(program).toMatchObject({ pausedAt: null, customized: false });
    expect(program?.plan.rationale.join(" ")).toMatch(/priority muscles/);

    const sessions = await store.listSessions();
    const noted = sessions.filter((s) => Object.keys(s.session.exerciseNotes).length > 0);
    expect(noted.length).toBeGreaterThanOrEqual(1);
    expect(noted.length).toBeLessThanOrEqual(2);
    for (const s of noted) {
      for (const [exerciseId, note] of Object.entries(s.session.exerciseNotes)) {
        expect(s.sets.some((set) => set.exerciseId === exerciseId)).toBe(true);
        expect(note.length).toBeLessThan(80);
      }
    }

    const metrics = await store.listBodyMetrics();
    for (const m of metrics) expect(m.hipsCm === null).toBe(m.chestCm === null);
    expect(metrics.some((m) => m.hipsCm !== null)).toBe(true);

    const food = await store.listFoodEntries({ from: "2000-01-01", to: "2100-01-01" });
    const label = food.filter((f) => f.source === "label");
    expect(label.length).toBe(2);
    expect(label.every((f) => !f.isEstimate)).toBe(true);
    expect(
      food.filter((f) => f.source !== "label").every((f) => f.source === "estimate" && f.isEstimate),
    ).toBe(true);
  });

  it("shows progression moving forward, not 'repeat' on every exercise", async () => {
    const store = new LocalDataStore(new MemoryStorage());
    await seedDemoIfEmpty(store);
    const program = await store.getActiveProgram();
    const actions: string[] = [];
    for (const day of program!.plan.days) {
      for (const pe of day.exercises) {
        const ex = getExercise(pe.exerciseId);
        if (!ex || ex.kind === "mobility" || ex.kind === "conditioning") continue;
        const history = await store.listExerciseHistory(pe.exerciseId, 50);
        if (history.length === 0) continue;
        actions.push(suggestNext(pe, history, ex).action);
      }
    }
    expect(actions.length).toBeGreaterThan(5);
    const forward = actions.filter((a) => a === "increase_load" || a === "increase_reps");
    expect(forward.length).toBeGreaterThan(actions.length / 2);
  });

  it("includes a deliberate bench press plateau for the insights to find", async () => {
    const store = new LocalDataStore(new MemoryStorage());
    await seedDemoIfEmpty(store);
    const history = await store.listExerciseHistory("barbell-bench-press");
    const bench = getExercise("barbell-bench-press")!;
    expect(history.length).toBeGreaterThan(3);
    expect(detectPlateau(history, bench).plateau).toBe(true);
  });
});
