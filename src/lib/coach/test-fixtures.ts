/**
 * Shared fixtures for coach tests (imported only by *.test.ts files).
 */
import { DEMO_PROFILE, seedDemoIfEmpty } from "@/lib/data/demo-seed";
import { LocalDataStore, MemoryStorage } from "@/lib/data/local-store";
import type { CoachContextData } from "@/lib/domain/coach/context";
import type { Profile } from "@/lib/types";

import { loadCoachContext } from "./load-context";

export const SECRET_NAME = "Zebediah Quixote-Testname";
export const SECRET_NOTE = "left knee surgery notes XYZZY";

/** Demo dataset (6 weeks of sessions, check-ins, weigh-ins, food) loaded through the real loader. */
export async function demoContext(
  now: Date = new Date(),
): Promise<{ data: CoachContextData; store: LocalDataStore }> {
  const store = new LocalDataStore(new MemoryStorage());
  await seedDemoIfEmpty(store);
  if (!(await store.getProfile())) throw new Error("seed failed");
  await store.saveProfile({ ...DEMO_PROFILE, displayName: SECRET_NAME, limitationNotes: SECRET_NOTE });
  return { data: await loadCoachContext(store, now), store };
}

export function emptyProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    ...DEMO_PROFILE,
    id: "user-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function emptyContext(overrides: Partial<CoachContextData> = {}): CoachContextData {
  return {
    profile: emptyProfile(),
    program: null,
    sessions: [],
    checkins: [],
    bodyMetrics: [],
    foodEntries: [],
    dailyLogs: [],
    targets: null,
    today: "2026-12-26",
    ...overrides,
  };
}
