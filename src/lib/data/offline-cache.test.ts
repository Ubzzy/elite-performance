import { describe, expect, it, vi } from "vitest";

import { enqueue, memoryStorage } from "@/lib/training/pending-queue";
import type { SessionWithSets, WorkoutSession } from "@/lib/types";

import {
  cacheKey,
  clearOtherReadCaches,
  clearReadCache,
  overlayPendingSessions,
  warmReadCache,
  withReadCache,
} from "./offline-cache";
import type { DataStore } from "./store";

function fakeStore(userId: string, impl: Record<string, unknown> = {}): DataStore {
  return { userId, mode: "supabase", ...impl } as unknown as DataStore;
}

const session = (id: string, userId = "a", startedAt = "2026-12-27T10:00:00.000Z"): WorkoutSession => ({
  id,
  userId,
  programId: null,
  dayKey: "upper-a",
  title: "Upper A",
  startedAt,
  completedAt: null,
  notes: null,
  exerciseNotes: {},
});

describe("read cache", () => {
  it("returns the last good answer when the network fails", async () => {
    const storage = memoryStorage();
    const getActiveProgram = vi
      .fn()
      .mockResolvedValueOnce({ id: "p1" })
      .mockRejectedValueOnce(new Error("offline"));
    const onStale = vi.fn();
    const store = withReadCache(fakeStore("a", { getActiveProgram }), storage, { onStale });
    expect(await store.getActiveProgram()).toEqual({ id: "p1" });
    expect(await store.getActiveProgram()).toEqual({ id: "p1" });
    expect(onStale).toHaveBeenCalledWith("getActiveProgram");
  });

  it("still throws when nothing was saved", async () => {
    const store = withReadCache(
      fakeStore("a", { getProfile: vi.fn().mockRejectedValue(new Error("offline")) }),
      memoryStorage(),
    );
    await expect(store.getProfile()).rejects.toThrow("offline");
  });

  it("keys answers by arguments, and never by another account", async () => {
    const storage = memoryStorage();
    const a = withReadCache(
      fakeStore("a", { listExerciseHistory: vi.fn().mockResolvedValue(["a-bench"]) }),
      storage,
    );
    await a.listExerciseHistory("bench", 20);
    const b = withReadCache(
      fakeStore("b", { listExerciseHistory: vi.fn().mockRejectedValue(new Error("offline")) }),
      storage,
    );
    await expect(b.listExerciseHistory("bench", 20)).rejects.toThrow("offline");
    expect(storage.dump()[cacheKey("a")]).toContain("a-bench");
    expect(storage.dump()[cacheKey("b")]).toBeUndefined();
  });

  it("passes writes and the queue's version checks straight through", async () => {
    const setVersions = vi.fn().mockResolvedValue(new Map());
    const saveSets = vi.fn().mockResolvedValue(undefined);
    const store = withReadCache(fakeStore("a", { setVersions, saveSets }), memoryStorage()) as DataStore & {
      setVersions: typeof setVersions;
    };
    await store.saveSets([]);
    await store.setVersions(["x"]);
    expect(saveSets).toHaveBeenCalled();
    expect(setVersions).toHaveBeenCalledWith(["x"]);
  });

  it("lists a workout started offline with its sets", async () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "session", session: session("offline", "a", "2026-12-27T11:00:00.000Z") });
    enqueue(storage, {
      kind: "set",
      set: {
        id: "x",
        sessionId: "offline",
        userId: "a",
        exerciseId: "bench",
        exerciseOrder: 0,
        setNumber: 1,
        weightKg: 60,
        reps: 8,
        rir: 2,
        completed: true,
        isWarmup: false,
        substitutedFrom: null,
        updatedAt: "2026-12-27T11:01:00.000Z",
      },
    });
    const listed = overlayPendingSessions([{ session: session("old"), sets: [] }], storage, "a");
    expect(listed.map((s: SessionWithSets) => s.session.id)).toEqual(["offline", "old"]);
    expect(listed[0]!.sets).toHaveLength(1);
    expect(overlayPendingSessions([], storage, "b")).toEqual([]);
  });

  it("answers listSessions from the queue alone when offline with no saved answer", async () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "session", session: session("offline") });
    const store = withReadCache(
      fakeStore("a", { listSessions: vi.fn().mockRejectedValue(new Error("offline")) }),
      storage,
    );
    const listed = await store.listSessions({ limit: 10 });
    expect(listed.map((s) => s.session.id)).toEqual(["offline"]);
  });

  it("clears one account on sign-out and other accounts on switch", async () => {
    const storage = memoryStorage();
    for (const id of ["a", "b"]) {
      await withReadCache(
        fakeStore(id, { getProfile: vi.fn().mockResolvedValue({ id }) }),
        storage,
      ).getProfile();
    }
    clearOtherReadCaches(storage, "b");
    expect(storage.dump()[cacheKey("a")]).toBeUndefined();
    expect(storage.dump()[cacheKey("b")]).toBeDefined();
    clearReadCache(storage, "b");
    expect(storage.dump()[cacheKey("b")]).toBeUndefined();
  });

  it("warms the reads a workout start needs, at most every six hours", async () => {
    const storage = memoryStorage();
    const listExerciseHistory = vi.fn().mockResolvedValue([]);
    const store = fakeStore("a", {
      getActiveProgram: vi.fn().mockResolvedValue({
        plan: {
          days: [
            { exercises: [{ exerciseId: "bench" }, { exerciseId: "row" }] },
            { exercises: [{ exerciseId: "bench" }] },
          ],
        },
      }),
      listSessions: vi.fn().mockResolvedValue([]),
      listExerciseHistory,
    });
    const now = new Date("2026-12-27T10:00:00Z");
    await warmReadCache(store, storage, now);
    expect(listExerciseHistory.mock.calls).toEqual([
      ["bench", 20],
      ["row", 20],
    ]);
    await warmReadCache(store, storage, new Date(now.getTime() + 60_000));
    expect(listExerciseHistory).toHaveBeenCalledTimes(2);
  });
});

describe("read cache on no signal and a weak signal", () => {
  it("offline: answers from the saved copy at once without a request", async () => {
    const storage = memoryStorage();
    const getActiveProgram = vi.fn().mockResolvedValue({ id: "p1" });
    let online = true;
    const store = withReadCache(fakeStore("a", { getActiveProgram }), storage, { isOnline: () => online });
    await store.getActiveProgram();
    online = false;
    expect(await store.getActiveProgram()).toEqual({ id: "p1" });
    expect(getActiveProgram).toHaveBeenCalledTimes(1);
  });

  it("a request that hangs gives way to the saved copy after the limit", async () => {
    vi.useFakeTimers();
    try {
      const storage = memoryStorage();
      const getActiveProgram = vi
        .fn()
        .mockResolvedValueOnce({ id: "p1" })
        .mockImplementationOnce(() => new Promise(() => undefined));
      const store = withReadCache(fakeStore("a", { getActiveProgram }), storage, { timeoutMs: 4000 });
      await store.getActiveProgram();
      const p = store.getActiveProgram();
      await vi.advanceTimersByTimeAsync(4000);
      expect(await p).toEqual({ id: "p1" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("a late reply doesn't replace a newer saved answer", async () => {
    vi.useFakeTimers();
    try {
      const storage = memoryStorage();
      let release: (v: unknown) => void = () => undefined;
      const getProfile = vi
        .fn()
        .mockResolvedValueOnce({ v: "old" })
        .mockImplementationOnce(() => new Promise((r) => (release = r))) // slow request, started first
        .mockResolvedValueOnce({ v: "new" }); // quicker request, started later
      const store = withReadCache(fakeStore("a", { getProfile }), storage, { timeoutMs: 4000 });
      // Fixed clock from the start, so the first saved answer is older than the
      // later ones whatever the real time is when the test runs.
      vi.setSystemTime(new Date("2026-12-27T09:59:00Z"));
      await store.getProfile();
      vi.setSystemTime(new Date("2026-12-27T10:00:00Z"));
      const slow = store.getProfile();
      await vi.advanceTimersByTimeAsync(4000);
      await slow;
      vi.setSystemTime(new Date("2026-12-27T10:00:10Z"));
      await store.getProfile();
      release({ v: "stale" });
      await vi.advanceTimersByTimeAsync(0);
      expect(storage.dump()[cacheKey("a")]).toContain('"new"');
      expect(storage.dump()[cacheKey("a")]).not.toContain('"stale"');
    } finally {
      vi.useRealTimers();
    }
  });

  it("a late session list still shows workouts logged offline", async () => {
    const storage = memoryStorage();
    const store = withReadCache(
      fakeStore("a", { listSessions: vi.fn().mockResolvedValue([{ session: session("old"), sets: [] }]) }),
      storage,
    );
    enqueue(storage, { kind: "session", session: session("offline", "a", "2026-12-27T12:00:00.000Z") });
    const listed = await store.listSessions({ limit: 10 });
    expect(listed.map((s) => s.session.id)).toEqual(["offline", "old"]);
  });
});
