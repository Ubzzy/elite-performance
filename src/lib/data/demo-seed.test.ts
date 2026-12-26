import { describe, expect, it } from "vitest";
import { detectPlateau, getExercise } from "@/lib/domain/training";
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

  it("includes a deliberate bench press plateau for the insights to find", async () => {
    const store = new LocalDataStore(new MemoryStorage());
    await seedDemoIfEmpty(store);
    const history = await store.listExerciseHistory("barbell-bench-press");
    const bench = getExercise("barbell-bench-press")!;
    expect(history.length).toBeGreaterThan(3);
    expect(detectPlateau(history, bench).plateau).toBe(true);
  });
});
