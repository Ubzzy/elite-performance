import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { WorkoutSession, WorkoutSet } from "@/lib/types";

import {
  conflictsFor,
  dropUserPending,
  enqueue,
  flushQueue,
  memoryStorage,
  pendingFor,
  readQueue,
  resolveConflict,
  type ServerVersion,
  type SyncTarget,
} from "./pending-queue";
import { flushWithLock } from "./sync-runner";

const A = "user-a";
const B = "user-b";
const T0 = new Date("2026-12-27T10:00:00.000Z");
const at = (min: number) => new Date(T0.getTime() + min * 60_000);

function set(id: string, patch: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    sessionId: "s1",
    userId: A,
    exerciseId: "barbell-bench-press",
    exerciseOrder: 0,
    setNumber: 1,
    weightKg: 80,
    reps: 8,
    rir: 2,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: T0.toISOString(),
    ...patch,
  };
}

function session(id = "s1", patch: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id,
    userId: A,
    programId: null,
    dayKey: "upper-a",
    title: "Upper A",
    startedAt: T0.toISOString(),
    completedAt: null,
    notes: null,
    exerciseNotes: {},
    ...patch,
  };
}

/**
 * A tiny stand-in for the database: rows by id with a server-side updated_at
 * (Postgres format, microseconds), conditional updates, and a hook that lets a
 * test write "from another device" between the version read and the write.
 */
function fakeServer(clock: () => Date) {
  const sets = new Map<string, ServerVersion<WorkoutSet>>();
  const sessions = new Map<string, ServerVersion<WorkoutSession>>();
  let betweenReadAndWrite: (() => void) | null = null;
  const stamp = () => clock().toISOString().replace("Z", "123+00:00");
  const target: SyncTarget = {
    saveSession: vi.fn(async (s: WorkoutSession) => {
      sessions.set(s.id, { value: s, updatedAt: stamp() });
    }),
    saveSets: vi.fn(async (list: WorkoutSet[]) => {
      for (const s of list) sets.set(s.id, { value: s, updatedAt: stamp() });
    }),
    deleteSet: vi.fn(async (id: string) => {
      sets.delete(id);
    }),
    sessionVersions: vi.fn(
      async (ids: string[]) =>
        new Map(ids.flatMap((id) => (sessions.has(id) ? [[id, sessions.get(id)!]] : []))),
    ),
    setVersions: vi.fn(async (ids: string[]) => {
      const out = new Map(ids.flatMap((id) => (sets.has(id) ? [[id, sets.get(id)!] as const] : [])));
      if (betweenReadAndWrite) {
        const f = betweenReadAndWrite;
        betweenReadAndWrite = null;
        f();
      }
      return out;
    }),
    saveSessionIfUnchanged: vi.fn(async (s: WorkoutSession, expected: string) => {
      if (sessions.get(s.id)?.updatedAt !== expected) return false;
      sessions.set(s.id, { value: s, updatedAt: stamp() });
      return true;
    }),
    saveSetIfUnchanged: vi.fn(async (s: WorkoutSet, expected: string) => {
      if (sets.get(s.id)?.updatedAt !== expected) return false;
      sets.set(s.id, { value: s, updatedAt: stamp() });
      return true;
    }),
  };
  return {
    target,
    sets,
    sessions,
    serverWrite(s: WorkoutSet, when: Date) {
      sets.set(s.id, { value: s, updatedAt: when.toISOString().replace("Z", "456+00:00") });
    },
    onNextVersionRead(f: () => void) {
      betweenReadAndWrite = f;
    },
  };
}

describe("guarded replay of offline writes", () => {
  it("writes an offline edit when the server copy is older than the edit", async () => {
    let now = at(0);
    const server = fakeServer(() => now);
    server.serverWrite(set("x", { weightKg: 75 }), at(0));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { weightKg: 82.5 }) }, at(5)); // edited offline
    now = at(30);
    const r = await flushQueue(storage, server.target, A, now);
    expect(r.conflicts).toEqual([]);
    expect(server.sets.get("x")!.value.weightKg).toBe(82.5);
    expect(server.target.saveSetIfUnchanged).toHaveBeenCalledOnce();
    expect(pendingFor(storage, A)).toEqual([]);
  });

  it("holds a conflict, and overwrites nothing, when another device changed the row after the edit", async () => {
    const server = fakeServer(() => at(30));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(5));
    server.serverWrite(set("x", { reps: 10 }), at(12)); // other device, later
    const r = await flushQueue(storage, server.target, A, at(30));
    expect(r.conflicts).toEqual(["set:x"]);
    expect(server.sets.get("x")!.value.reps).toBe(10);
    const [c] = conflictsFor(storage, A);
    expect(c!.conflict!.server).toMatchObject({ reps: 10 });
    // Held entries are not sent again until the user chooses.
    await flushQueue(storage, server.target, A, at(31));
    expect(server.target.saveSetIfUnchanged).not.toHaveBeenCalled();
    expect(server.target.saveSets).not.toHaveBeenCalled();
  });

  it("treats a write that lands between the version read and the update as a conflict", async () => {
    const server = fakeServer(() => at(30));
    server.serverWrite(set("x", { reps: 8 }), at(0));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(5));
    server.onNextVersionRead(() => server.serverWrite(set("x", { reps: 12 }), at(29)));
    const r = await flushQueue(storage, server.target, A, at(30));
    expect(server.target.saveSetIfUnchanged).toHaveBeenCalledOnce(); // zero rows changed
    expect(r.conflicts).toEqual(["set:x"]);
    expect(server.sets.get("x")!.value.reps).toBe(12);
    expect(conflictsFor(storage, A)).toHaveLength(1);
  });

  it("counts a retry as saved when the first attempt already landed (same content)", async () => {
    const server = fakeServer(() => at(30));
    const storage = memoryStorage();
    const mine = set("x", { reps: 7 });
    enqueue(storage, { kind: "set", set: mine }, at(5));
    // The first send reached the server but the reply was lost: newer updated_at, same values.
    server.serverWrite(mine, at(6));
    const r = await flushQueue(storage, server.target, A, at(30));
    expect(r.conflicts).toEqual([]);
    expect(r.saved).toEqual(["set:x"]);
    expect(pendingFor(storage, A)).toEqual([]);
  });

  it("inserts records the server has never seen (a workout started offline)", async () => {
    const server = fakeServer(() => at(30));
    const storage = memoryStorage();
    enqueue(storage, { kind: "session", session: session("s1") }, at(1));
    enqueue(storage, { kind: "set", set: set("x") }, at(2));
    const r = await flushQueue(storage, server.target, A, at(30));
    expect(r.conflicts).toEqual([]);
    expect(server.sessions.has("s1")).toBe(true);
    expect(server.sets.has("x")).toBe(true);
  });

  it("holds a workout's sets back while the workout itself is in conflict", async () => {
    const server = fakeServer(() => at(30));
    server.sessions.set("s1", {
      value: session("s1", { notes: "other device" }),
      updatedAt: at(20).toISOString(),
    });
    const storage = memoryStorage();
    enqueue(storage, { kind: "session", session: session("s1", { notes: "mine" }) }, at(5));
    enqueue(storage, { kind: "set", set: set("x") }, at(6));
    const r = await flushQueue(storage, server.target, A, at(30));
    expect(r.conflicts).toEqual(["session:s1"]);
    expect(server.sets.has("x")).toBe(false);
    expect(pendingFor(storage, A)).toHaveLength(2);
  });

  it("keep mine: sends the local version, conditional on the server version the user saw", async () => {
    const server = fakeServer(() => at(40));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(5));
    server.serverWrite(set("x", { reps: 10 }), at(12));
    await flushQueue(storage, server.target, A, at(30));
    resolveConflict(storage, "set:x", "mine", at(35));
    await flushQueue(storage, server.target, A, at(40));
    expect(server.sets.get("x")!.value.reps).toBe(6);
    expect(pendingFor(storage, A)).toEqual([]);
  });

  it("keep mine raises a fresh conflict if the server changed again meanwhile", async () => {
    const server = fakeServer(() => at(40));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(5));
    server.serverWrite(set("x", { reps: 10 }), at(12));
    await flushQueue(storage, server.target, A, at(30));
    resolveConflict(storage, "set:x", "mine", at(35));
    server.serverWrite(set("x", { reps: 11 }), at(36));
    const r = await flushQueue(storage, server.target, A, at(40));
    expect(r.conflicts).toEqual(["set:x"]);
    expect(server.sets.get("x")!.value.reps).toBe(11);
  });

  it("keep theirs: drops the local edit and leaves the server copy", async () => {
    const server = fakeServer(() => at(40));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(5));
    server.serverWrite(set("x", { reps: 10 }), at(12));
    await flushQueue(storage, server.target, A, at(30));
    resolveConflict(storage, "set:x", "theirs");
    expect(readQueue(storage)).toEqual([]);
    expect(server.sets.get("x")!.value.reps).toBe(10);
  });

  it("replaying the same entries twice (two tabs) never creates duplicates", async () => {
    const server = fakeServer(() => at(30));
    const storage = memoryStorage();
    enqueue(storage, { kind: "session", session: session("s1") }, at(1));
    enqueue(storage, { kind: "set", set: set("x") }, at(2));
    enqueue(storage, { kind: "set", set: set("y", { setNumber: 2 }) }, at(2));
    await Promise.all([flushWithLock(storage, server.target, A), flushWithLock(storage, server.target, A)]);
    expect(server.sets.size).toBe(2);
    expect(server.sessions.size).toBe(1);
    expect(pendingFor(storage, A)).toEqual([]);
  });

  it("fresh edits during a live workout skip the version check (no extra requests)", async () => {
    const server = fakeServer(() => at(0));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x") }, at(0));
    await flushQueue(storage, server.target, A, new Date(at(0).getTime() + 2000));
    expect(server.target.setVersions).not.toHaveBeenCalled();
    expect(server.target.saveSets).toHaveBeenCalledOnce();
  });
});

describe("accounts on one device", () => {
  it("a flush for one account never sends another account's entries", async () => {
    const server = fakeServer(() => at(30));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("a1") }, at(1));
    enqueue(storage, { kind: "set", set: set("b1", { userId: B }) }, at(1));
    await flushQueue(storage, server.target, A, at(30));
    expect([...server.sets.keys()]).toEqual(["a1"]);
    expect(pendingFor(storage, B)).toHaveLength(1);
  });

  it("deleting one account's unsynced changes leaves the other account's", () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("a1") });
    enqueue(storage, { kind: "set", set: set("b1", { userId: B }) });
    dropUserPending(storage, A);
    expect(pendingFor(storage, A)).toEqual([]);
    expect(pendingFor(storage, B)).toHaveLength(1);
  });
});

describe("when a replay is checked", () => {
  it("checks a set first queued long ago even if it was edited seconds before reconnecting", async () => {
    const server = fakeServer(() => at(10));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(0)); // first change, offline
    server.serverWrite(set("x", { reps: 12 }), at(3)); // another device
    enqueue(storage, { kind: "set", set: set("x", { reps: 7 }) }, new Date(at(10).getTime() - 5000)); // edited again
    const r = await flushQueue(storage, server.target, A, at(10));
    expect(server.target.setVersions).toHaveBeenCalled();
    expect(r.conflicts).toEqual(["set:x"]);
    expect(server.sets.get("x")!.value.reps).toBe(12);
  });

  it("doesn't report this device's own save as a clash when the set was edited during the send", async () => {
    // The flush stamps a re-edit with the later of the real clock and `now`, so pin the clock.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at(0));
    onTestFinished(() => {
      vi.useRealTimers();
    });
    let now = at(0);
    const server = fakeServer(() => now);
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(0));
    // The user edits again while the first send is in flight.
    const original = server.target.saveSets;
    server.target.saveSets = vi.fn(async (list: WorkoutSet[]) => {
      await original(list);
      enqueue(storage, { kind: "set", set: set("x", { reps: 7 }) }, now);
    });
    await flushQueue(storage, server.target, A, now);
    const [left] = pendingFor(storage, A);
    expect(left!.queuedAt).toBe(at(0).toISOString());
    expect(left!.attempts).toBe(0);
    // Offline for a while, then the edit is replayed with a check.
    now = at(5);
    const r = await flushQueue(storage, server.target, A, now);
    expect(server.target.setVersions).toHaveBeenCalled();
    expect(r.conflicts).toEqual([]);
    expect(server.sets.get("x")!.value.reps).toBe(7);
  });
});

describe("a flush on a connection where nothing gets through", () => {
  it("gives up after the limit so later syncs aren't blocked, and keeps the change queued", async () => {
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x") });
    const stuck: SyncTarget = {
      saveSession: () => new Promise(() => undefined),
      saveSets: () => new Promise(() => undefined),
      deleteSet: () => new Promise(() => undefined),
    };
    const r = await flushWithLock(storage, stuck, A, 50);
    expect(r.error).toMatch(/too slow/);
    expect(pendingFor(storage, A)).toHaveLength(1);
    // The next flush can run.
    const server = fakeServer(() => new Date());
    await flushWithLock(storage, server.target, A, 1000);
    expect(server.sets.has("x")).toBe(true);
  });
});

describe("this device's own saves are never reported as clashes", () => {
  it("a save that landed with its reply lost, then an edit, goes through the conditional update", async () => {
    let now = at(0);
    const server = fakeServer(() => now);
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(0));
    // The save lands on the server, but the reply never arrives.
    const original = server.target.saveSets;
    server.target.saveSets = vi.fn(async (list: WorkoutSet[]) => {
      now = at(2);
      await original(list);
      throw new Error("Failed to fetch");
    });
    await flushQueue(storage, server.target, A, at(1));
    server.target.saveSets = original;
    // Edited again later, still before the replay.
    enqueue(storage, { kind: "set", set: set("x", { reps: 7 }) }, at(3));
    now = at(10);
    const r = await flushQueue(storage, server.target, A, now);
    expect(r.conflicts).toEqual([]);
    expect(server.target.saveSetIfUnchanged).toHaveBeenCalled();
    expect(server.sets.get("x")!.value.reps).toBe(7);
    expect(pendingFor(storage, A)).toEqual([]);
  });

  it("the same holds for a send that ran past its time limit and landed later", async () => {
    let now = at(0);
    const server = fakeServer(() => now);
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(0));
    let land: () => void = () => undefined;
    const original = server.target.saveSets;
    server.target.saveSets = vi.fn(
      (list: WorkoutSet[]) =>
        new Promise<void>((resolve) => {
          land = () => {
            now = at(4);
            void original(list).then(resolve);
          };
        }),
    );
    const slow = flushWithLock(storage, server.target, A, 20);
    await slow; // gave up after its limit; the send is still out
    enqueue(storage, { kind: "set", set: set("x", { reps: 8 }) }, at(3));
    land(); // the slow send lands after the edit
    await new Promise((r) => setTimeout(r, 0));
    server.target.saveSets = original;
    now = at(10);
    const r = await flushQueue(storage, server.target, A, now);
    expect(r.conflicts).toEqual([]);
    expect(server.sets.get("x")!.value.reps).toBe(8);
  });

  it("another device's change is still a clash", async () => {
    const server = fakeServer(() => at(10));
    const storage = memoryStorage();
    enqueue(storage, { kind: "set", set: set("x", { reps: 6 }) }, at(0));
    const original = server.target.saveSets;
    server.target.saveSets = vi.fn(async () => {
      throw new Error("Failed to fetch"); // never landed
    });
    await flushQueue(storage, server.target, A, at(1));
    server.target.saveSets = original;
    server.serverWrite(set("x", { reps: 11 }), at(5)); // other device
    const r = await flushQueue(storage, server.target, A, at(10));
    expect(r.conflicts).toEqual(["set:x"]);
  });
});
