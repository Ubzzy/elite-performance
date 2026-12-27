import { describe, expect, it, vi } from "vitest";

import type { WorkoutSession, WorkoutSet } from "@/lib/types";

import {
  PENDING_KEY,
  REFUSED_MESSAGE,
  dropSession,
  enqueue,
  flushQueue,
  isRefusal,
  markFlushed,
  markRefused,
  memoryStorage,
  mergePending,
  pendingFor,
  readQueue,
  refusedFor,
  sendableFor,
  type SyncTarget,
} from "./pending-queue";

const USER = "user-1";

function session(id = "s1", patch: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id,
    userId: USER,
    programId: null,
    dayKey: "upper-a",
    title: "Upper A",
    startedAt: "2026-12-20T10:00:00.000Z",
    completedAt: null,
    notes: null,
    exerciseNotes: {},
    ...patch,
  };
}

function set(id: string, patch: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    sessionId: "s1",
    userId: USER,
    exerciseId: "barbell-bench-press",
    exerciseOrder: 0,
    setNumber: 1,
    weightKg: 80,
    reps: 8,
    rir: null,
    completed: false,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-12-20T10:00:00.000Z",
    ...patch,
  };
}

function target(overrides: Partial<SyncTarget> = {}): SyncTarget & {
  saveSession: ReturnType<typeof vi.fn>;
  saveSets: ReturnType<typeof vi.fn>;
  deleteSet: ReturnType<typeof vi.fn>;
} {
  return {
    saveSession: vi.fn(async () => undefined),
    saveSets: vi.fn(async () => undefined),
    deleteSet: vi.fn(async () => undefined),
    ...overrides,
  } as never;
}

describe("pending queue storage", () => {
  it("starts empty and tolerates corrupt storage", () => {
    expect(readQueue(memoryStorage())).toEqual([]);
    expect(readQueue(memoryStorage({ [PENDING_KEY]: "{not json" }))).toEqual([]);
    expect(readQueue(memoryStorage({ [PENDING_KEY]: JSON.stringify({ entries: [{ nope: 1 }] }) }))).toEqual(
      [],
    );
  });

  it("tolerates storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => undefined,
    };
    expect(readQueue(broken)).toEqual([]);
    expect(() => enqueue(broken, { kind: "set", set: set("a") })).not.toThrow();
  });

  it("keeps one entry per record and bumps its revision", () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("a", { reps: 8 }) });
    const second = enqueue(storage, { kind: "set", set: set("a", { reps: 9 }) });
    const queue = readQueue(storage);
    expect(queue).toHaveLength(1);
    expect(second.rev).toBe(2);
    expect(queue[0].op).toEqual({ kind: "set", set: set("a", { reps: 9 }) });
  });

  it("a deletion replaces a pending upsert of the same set and vice versa", () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("a") });
    enqueue(storage, { kind: "delete_set", id: "a", sessionId: "s1", userId: USER });
    expect(readQueue(storage).map((e) => e.key)).toEqual(["delete_set:a"]);
    enqueue(storage, { kind: "set", set: set("a") });
    expect(readQueue(storage).map((e) => e.key)).toEqual(["set:a"]);
  });

  it("markFlushed keeps entries that changed while in flight", () => {
    const storage = memoryStorage();
    const sent = enqueue(storage, { kind: "set", set: set("a", { reps: 8 }) });
    enqueue(storage, { kind: "set", set: set("a", { reps: 10 }) });
    markFlushed(storage, [sent]);
    expect(readQueue(storage)).toHaveLength(1);
    expect(readQueue(storage)[0].rev).toBe(2);
  });

  it("removes the storage key once the queue is empty", () => {
    const storage = memoryStorage();
    const e = enqueue(storage, { kind: "set", set: set("a") });
    markFlushed(storage, [e]);
    expect(storage.dump()).toEqual({});
  });

  it("filters by user and session and can drop a session", () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "session", session: session("s1") });
    enqueue(storage, { kind: "set", set: set("a") });
    enqueue(storage, { kind: "set", set: set("b", { sessionId: "s2" }) });
    enqueue(storage, { kind: "set", set: set("c", { userId: "someone-else" }) });
    expect(pendingFor(storage, USER)).toHaveLength(3);
    expect(pendingFor(storage, USER, "s1").map((e) => e.key)).toEqual(["session:s1", "set:a"]);
    dropSession(storage, USER, "s1");
    expect(readQueue(storage).map((e) => e.key)).toEqual(["set:b", "set:c"]);
  });
});

describe("flushQueue", () => {
  it("saves sessions before sets, batches sets, then deletes, and empties the queue", async () => {
    const storage = memoryStorage();
    const calls: string[] = [];
    const t = target({
      saveSession: vi.fn(async () => void calls.push("session")),
      saveSets: vi.fn(async (sets: WorkoutSet[]) => void calls.push(`sets:${sets.length}`)),
      deleteSet: vi.fn(async (id: string) => void calls.push(`delete:${id}`)),
    });
    enqueue(storage, { kind: "set", set: set("a") });
    enqueue(storage, { kind: "delete_set", id: "z", sessionId: "s1", userId: USER });
    enqueue(storage, { kind: "set", set: set("b") });
    enqueue(storage, { kind: "session", session: session() });

    const result = await flushQueue(storage, t, USER);
    expect(calls).toEqual(["session", "sets:2", "delete:z"]);
    expect(result.failed).toEqual([]);
    expect(result.saved.sort()).toEqual(["delete_set:z", "session:s1", "set:a", "set:b"]);
    expect(readQueue(storage)).toEqual([]);
  });

  it("only sends the current user's writes", async () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("mine") });
    enqueue(storage, { kind: "set", set: set("theirs", { userId: "other" }) });
    const t = target();
    await flushQueue(storage, t, USER);
    expect(t.saveSets).toHaveBeenCalledWith([set("mine")]);
    expect(readQueue(storage).map((e) => e.key)).toEqual(["set:theirs"]);
  });

  it("keeps failed writes queued with an attempt count, and a retry is an idempotent resend", async () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("a") });
    const failing = target({
      saveSets: vi.fn(async () => {
        throw new Error("offline");
      }),
    });
    const first = await flushQueue(storage, failing, USER);
    expect(first.failed).toEqual(["set:a"]);
    expect(first.error).toBe("offline");
    expect(readQueue(storage)[0]).toMatchObject({ attempts: 1, lastError: "offline" });

    const ok = target();
    const second = await flushQueue(storage, ok, USER);
    expect(second.saved).toEqual(["set:a"]);
    expect(ok.saveSets).toHaveBeenCalledWith([set("a")]);
    expect(readQueue(storage)).toEqual([]);
  });

  it("holds back sets whose session failed to save", async () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "session", session: session("s1") });
    enqueue(storage, { kind: "set", set: set("a") });
    enqueue(storage, { kind: "set", set: set("b", { sessionId: "s2" }) });
    const t = target({
      saveSession: vi.fn(async () => {
        throw new Error("down");
      }),
    });
    const result = await flushQueue(storage, t, USER);
    expect(t.saveSets).toHaveBeenCalledWith([set("b", { sessionId: "s2" })]);
    expect(result.failed.sort()).toEqual(["session:s1", "set:a"]);
    expect(readQueue(storage).map((e) => e.key)).toEqual(["session:s1", "set:a"]);
  });

  it("does not drop an edit made while the save was in flight", async () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("a", { reps: 8 }) });
    const t = target({
      saveSets: vi.fn(async () => {
        enqueue(storage, { kind: "set", set: set("a", { reps: 12 }) });
      }),
    });
    await flushQueue(storage, t, USER);
    const queue = readQueue(storage);
    expect(queue).toHaveLength(1);
    expect(queue[0].op).toEqual({ kind: "set", set: set("a", { reps: 12 }) });
  });

  it("does nothing when the queue is empty", async () => {
    const t = target();
    const result = await flushQueue(memoryStorage(), t, USER);
    expect(result).toEqual({ saved: [], failed: [], conflicts: [], refused: [], error: null });
    expect(t.saveSession).not.toHaveBeenCalled();
    expect(t.saveSets).not.toHaveBeenCalled();
  });
});

describe("mergePending", () => {
  it("overlays queued edits on the server copy", () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("a", { reps: 12, completed: true }) });
    enqueue(storage, { kind: "set", set: set("c", { setNumber: 3 }) });
    enqueue(storage, { kind: "delete_set", id: "b", sessionId: "s1", userId: USER });
    const merged = mergePending(
      { session: session(), sets: [set("a"), set("b", { setNumber: 2 })] },
      pendingFor(storage, USER, "s1"),
    );
    expect(merged?.sets.map((s) => [s.id, s.reps])).toEqual([
      ["a", 12],
      ["c", 8],
    ]);
  });

  it("recovers a session that only exists in the queue", () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "session", session: session("offline") });
    enqueue(storage, { kind: "set", set: set("a", { sessionId: "offline" }) });
    const merged = mergePending(null, pendingFor(storage, USER, "offline"));
    expect(merged?.session.id).toBe("offline");
    expect(merged?.sets).toHaveLength(1);
  });

  it("returns null when nothing is known", () => {
    expect(mergePending(null, [])).toBeNull();
  });
});

describe("a set the database refuses", () => {
  const refusal = () =>
    Object.assign(new Error("Couldn't save sets. Some values are outside the allowed range."), {
      cause: { code: "23514", message: "new row violates check constraint" },
    });
  const tooBig = (sets: WorkoutSet[]) => sets.some((x) => (x.reps ?? 0) > 1000);

  it("saves the good sets, holds the bad one and stops retrying it until it's edited", async () => {
    const s = memoryStorage();
    enqueue(s, { kind: "set", set: set("a", { reps: 8 }) });
    enqueue(s, { kind: "set", set: set("b", { reps: 5000 }) });
    enqueue(s, { kind: "set", set: set("c", { reps: 6 }) });
    const t = target({
      saveSets: vi.fn(async (sets: WorkoutSet[]) => {
        if (tooBig(sets)) throw refusal();
      }),
    });

    const result = await flushQueue(s, t, USER);
    expect(result.saved.sort()).toEqual(["set:a", "set:c"]);
    expect(result.refused).toEqual(["set:b"]);
    expect(result.failed).toEqual([]);
    expect(result.error).toBe(REFUSED_MESSAGE);

    // Kept on the device, marked, and not sent again.
    expect(readQueue(s).map((e) => e.key)).toEqual(["set:b"]);
    expect(refusedFor(s, USER)[0].refused).toBe(REFUSED_MESSAGE);
    expect(sendableFor(s, USER)).toEqual([]);
    t.saveSets.mockClear();
    await flushQueue(s, t, USER);
    expect(t.saveSets).not.toHaveBeenCalled();

    // Editing it makes it sendable again, and a good value saves.
    enqueue(s, { kind: "set", set: set("b", { reps: 50 }) });
    expect(refusedFor(s, USER)).toEqual([]);
    const again = await flushQueue(s, t, USER);
    expect(again.saved).toEqual(["set:b"]);
    expect(readQueue(s)).toEqual([]);
  });

  it("still retries network and sign-in errors", async () => {
    expect(isRefusal(refusal())).toBe(true);
    expect(isRefusal(new Error("Failed to fetch"))).toBe(false);
    expect(isRefusal({ code: "PGRST301" })).toBe(false);
    const s = memoryStorage();
    enqueue(s, { kind: "set", set: set("a") });
    const t = target({
      saveSets: vi.fn(async () => {
        throw new Error("Failed to fetch");
      }),
    });
    const result = await flushQueue(s, t, USER);
    expect(result.failed).toEqual(["set:a"]);
    expect(result.refused).toEqual([]);
    expect(sendableFor(s, USER)).toHaveLength(1);
  });

  it("keeps a refused mark through a reload", () => {
    const s = memoryStorage();
    enqueue(s, { kind: "set", set: set("a", { reps: 5000 }) });
    markRefused(s, ["set:a"]);
    const raw = s.getItem(PENDING_KEY);
    expect(refusedFor(memoryStorage({ [PENDING_KEY]: raw ?? "" }), USER)).toHaveLength(1);
  });
});
