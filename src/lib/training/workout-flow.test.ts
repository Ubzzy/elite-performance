/**
 * End-to-end logic of a workout against the demo store (no UI): start from
 * the active plan, log through the pending queue, reload with unsynced edits,
 * finish, and detect new records.
 */
import { describe, expect, it } from "vitest";

import { seedDemoIfEmpty } from "@/lib/data/demo-seed";
import { LocalDataStore, MemoryStorage } from "@/lib/data/local-store";
import type { SyncTarget } from "./pending-queue";
import { enqueue, flushQueue, memoryStorage, mergePending, pendingFor } from "./pending-queue";
import { takePrimedSession } from "./session-cache";
import { createSessionFromDay } from "./start";
import { historyExcluding, newPersonalRecords, summarizeSession } from "./workout";

describe("workout flow on the demo store", () => {
  it("starts, logs offline-safe, recovers after reload, finishes and finds records", async () => {
    const store = new LocalDataStore(new MemoryStorage());
    await seedDemoIfEmpty(store);
    const program = await store.getActiveProgram();
    expect(program).not.toBeNull();
    const day = program!.plan.days.find((d) => d.kind === "training")!;

    let n = 0;
    const { session, sets } = await createSessionFromDay(store, program, day, {
      newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
      now: new Date(),
    });
    takePrimedSession(session.id);
    // Demo history exists, so loaded lifts are prefilled with a weight.
    expect(sets.some((s) => s.weightKg !== null && s.weightKg > 0)).toBe(true);

    const queue = memoryStorage();
    enqueue(queue, { kind: "session", session });
    for (const set of sets) enqueue(queue, { kind: "set", set });

    // First flush fails (offline): nothing reaches the store, everything stays queued.
    const offline: SyncTarget = {
      saveSession: async () => {
        throw new Error("offline");
      },
      saveSets: async () => {
        throw new Error("offline");
      },
      deleteSet: async () => {
        throw new Error("offline");
      },
    };
    await flushQueue(queue, offline, store.userId);
    expect(await store.getSession(session.id)).toBeNull();

    // Log the first set while still offline, then "reload": server has nothing, queue has it all.
    const first = {
      ...sets[0],
      completed: true,
      reps: (sets[0].reps ?? 0) + 4,
      updatedAt: new Date().toISOString(),
    };
    enqueue(queue, { kind: "set", set: first });
    const recovered = mergePending(
      await store.getSession(session.id),
      pendingFor(queue, store.userId, session.id),
    );
    expect(recovered?.sets).toHaveLength(sets.length);
    expect(recovered?.sets.find((s) => s.id === first.id)?.completed).toBe(true);

    // Back online: the queue drains into the store; retrying again is a no-op.
    const result = await flushQueue(queue, store, store.userId);
    expect(result.failed).toEqual([]);
    expect(pendingFor(queue, store.userId)).toEqual([]);
    await flushQueue(queue, store, store.userId);
    const saved = await store.getSession(session.id);
    expect(saved?.sets).toHaveLength(sets.length);

    // Finish and compare records against earlier sessions only.
    const done = {
      ...session,
      completedAt: new Date(Date.parse(session.startedAt) + 50 * 60_000).toISOString(),
    };
    await store.saveSession(done);
    const history = await store.listExerciseHistory(first.exerciseId, 500);
    const before = historyExcluding(history, done.id, done.startedAt);
    expect(before.length).toBeGreaterThan(0);
    const prs = newPersonalRecords(before, { session: done, sets: saved!.sets });
    expect(prs.every((p) => p.sessionId === done.id)).toBe(true);

    const summary = summarizeSession(done, saved!.sets);
    expect(summary).toMatchObject({ durationMinutes: 50, completedSets: 1, workingSets: 1 });
  });
});
