/**
 * Unit tests for SupabaseDataStore against a recording fake client. They pin
 * the query shapes (tables, owner filters, onConflict keys, RPC names) and
 * error handling. Row-level security itself is proven against real
 * PostgreSQL in tests/db (npm run test:db).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { BodyMetric, TrainingPlan, WorkoutSet } from "@/lib/types";
import { friendlyError, SupabaseDataStore } from "./supabase-store";

const UID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

type Call = [string, ...unknown[]];
interface Result {
  data: unknown;
  error: unknown;
}

function fakeClient(results: Record<string, Result | Result[]> = {}) {
  const chains: { table: string; calls: Call[] }[] = [];
  const take = (key: string): Result => {
    const r = results[key];
    if (Array.isArray(r)) return r.shift() ?? { data: null, error: null };
    return r ?? { data: null, error: null };
  };
  const chain = (table: string, key: string) => {
    const entry = { table, calls: [] as Call[] };
    chains.push(entry);
    const proxy: object = new Proxy(
      {},
      {
        get(_t, prop: string) {
          if (prop === "then") {
            const r = take(key);
            return (resolve: (v: Result) => void) => resolve(r);
          }
          return (...args: unknown[]) => {
            entry.calls.push([prop, ...args]);
            return proxy;
          };
        },
      },
    );
    return proxy;
  };
  const bucket = {
    upload: vi.fn(async () => take("storage.upload")),
    remove: vi.fn(async () => take("storage.remove")),
    list: vi.fn(async () => take("storage.list")),
    createSignedUrl: vi.fn(async () => take("storage.createSignedUrl")),
  };
  const client = {
    from: (table: string) => chain(table, table),
    rpc: (fn: string, args?: unknown) => {
      const p = chain(`rpc:${fn}`, `rpc:${fn}`);
      chains[chains.length - 1].calls.push(["rpc", args]);
      return p;
    },
    storage: { from: vi.fn(() => bucket) },
    auth: { signOut: vi.fn(async () => ({ error: null })) },
  };
  return { client: client as unknown as SupabaseClient, chains, bucket, raw: client };
}

const metric: BodyMetric = {
  id: "m1",
  userId: OTHER, // must be overridden with the store's user
  measuredOn: "2026-12-26",
  weightKg: 80,
  waistCm: null,
  chestCm: null,
  shouldersCm: null,
  armCm: null,
  forearmCm: null,
  thighCm: null,
  calfCm: null,
  hipsCm: null,
  bodyFatPct: null,
};

describe("SupabaseDataStore", () => {
  it("returns null when the profile row is missing", async () => {
    const { client, chains } = fakeClient({ profiles: { data: null, error: null } });
    const store = new SupabaseDataStore(client, UID);
    expect(await store.getProfile()).toBeNull();
    expect(chains[0].calls).toContainEqual(["eq", "id", UID]);
    expect(chains[0].calls.at(-1)).toEqual(["maybeSingle"]);
  });

  it("upserts body metrics on the natural key and forces the owner id", async () => {
    const row = { ...metric, user_id: UID, measured_on: "2026-12-26", weight_kg: "80.00" };
    const { client, chains } = fakeClient({ body_metrics: { data: row, error: null } });
    const store = new SupabaseDataStore(client, UID);
    await store.saveBodyMetric(metric);
    const upsert = chains[0].calls.find((c) => c[0] === "upsert")!;
    expect(upsert[1]).toMatchObject({ user_id: UID, measured_on: "2026-12-26" });
    expect(upsert[2]).toEqual({ onConflict: "user_id,measured_on" });
  });

  describe("updateProgram", () => {
    const plan = {
      version: 1,
      name: "Edited",
      splitName: "Upper / Lower",
      rationale: [],
      days: [],
      weeklyVolume: {},
      generatedAt: "2026-12-01T00:00:00.000Z",
    } as TrainingPlan;
    const program = {
      id: "prog-1",
      userId: OTHER,
      plan,
      isActive: false,
      pausedAt: "2026-12-24T09:00:00.000Z",
      customized: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    };

    it("updates plan and flags by id and owner, never the active flag, and returns the row", async () => {
      const row = {
        id: "prog-1",
        user_id: UID,
        plan,
        is_active: true,
        paused_at: "2026-12-24T09:00:00+00:00",
        customized: true,
        created_at: "2026-12-01T00:00:00+00:00",
      };
      const { client, chains } = fakeClient({ programs: { data: row, error: null } });
      const store = new SupabaseDataStore(client, UID);
      const saved = await store.updateProgram(program);

      expect(chains).toHaveLength(1);
      expect(chains[0].table).toBe("programs");
      const calls = chains[0].calls;
      const update = calls.find((c) => c[0] === "update")!;
      expect(update[1]).toEqual({ plan, paused_at: "2026-12-24T09:00:00.000Z", customized: true });
      expect(update[1]).not.toHaveProperty("is_active");
      expect(update[1]).not.toHaveProperty("user_id");
      expect(calls).toContainEqual(["eq", "id", "prog-1"]);
      expect(calls).toContainEqual(["eq", "user_id", UID]);
      expect(calls.find((c) => c[0] === "select")).toEqual(["select", "*"]);
      expect(calls.at(-1)).toEqual(["maybeSingle"]);
      expect(calls.some((c) => c[0] === "upsert" || c[0] === "insert")).toBe(false);

      expect(saved).toMatchObject({ id: "prog-1", userId: UID, isActive: true, customized: true });
      expect(saved.pausedAt).toBe("2026-12-24T09:00:00+00:00");
    });

    it("sends null pause and false customization when resuming an untouched plan", async () => {
      const { client, chains } = fakeClient({
        programs: {
          data: {
            id: "prog-1",
            user_id: UID,
            plan,
            is_active: true,
            paused_at: null,
            customized: false,
            created_at: "x",
          },
          error: null,
        },
      });
      const store = new SupabaseDataStore(client, UID);
      await store.updateProgram({ ...program, pausedAt: null, customized: false });
      expect(chains[0].calls.find((c) => c[0] === "update")![1]).toEqual({
        plan,
        paused_at: null,
        customized: false,
      });
    });

    it("explains when no row came back (unknown id or someone else's program)", async () => {
      const { client } = fakeClient({ programs: { data: null, error: null } });
      const store = new SupabaseDataStore(client, UID);
      await expect(store.updateProgram(program)).rejects.toThrow(
        /Couldn't update your program\. It no longer exists/,
      );
    });

    it("wraps backend errors in a friendly message", async () => {
      const { client } = fakeClient({
        programs: { data: null, error: { code: "23514", message: "violates check constraint" } },
      });
      const store = new SupabaseDataStore(client, UID);
      await expect(store.updateProgram(program)).rejects.toThrow(
        "Couldn't update your program. Some values are outside the allowed range.",
      );
    });
  });

  it("upserts sets by id without client updated_at and skips empty batches", async () => {
    const { client, chains } = fakeClient();
    const store = new SupabaseDataStore(client, UID);
    await store.saveSets([]);
    expect(chains).toHaveLength(0);
    const set: WorkoutSet = {
      id: "s1",
      sessionId: "sess",
      userId: OTHER,
      exerciseId: "squat",
      exerciseOrder: 0,
      setNumber: 1,
      weightKg: 100,
      reps: 5,
      rir: 2,
      completed: true,
      isWarmup: false,
      substitutedFrom: null,
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    await store.saveSets([set]);
    const upsert = chains[0].calls.find((c) => c[0] === "upsert")!;
    expect(upsert[1]).toEqual([expect.objectContaining({ id: "s1", user_id: UID, session_id: "sess" })]);
    expect((upsert[1] as object[])[0]).not.toHaveProperty("updated_at");
    expect(upsert[2]).toEqual({ onConflict: "id" });
  });

  it("uses the conflict keys for daily logs and check-ins", async () => {
    const { client, chains } = fakeClient({
      daily_logs: {
        data: { user_id: UID, log_date: "2026-12-26", water_ml: 500, supplements_taken: [] },
        error: null,
      },
      recovery_checkins: {
        data: {
          id: "c",
          user_id: UID,
          checkin_date: "2026-12-26",
          sleep_hours: null,
          sleep_quality: 3,
          energy: 3,
          soreness: 3,
          stress: 3,
          pain_flag: false,
          note: null,
        },
        error: null,
      },
    });
    const store = new SupabaseDataStore(client, UID);
    await store.saveDailyLog({ userId: OTHER, logDate: "2026-12-26", waterMl: 500, supplementsTaken: [] });
    await store.saveRecoveryCheckin({
      id: "c",
      userId: OTHER,
      checkinDate: "2026-12-26",
      sleepHours: null,
      sleepQuality: 3,
      energy: 3,
      soreness: 3,
      stress: 3,
      painFlag: false,
      note: null,
    });
    expect(chains[0].calls.find((c) => c[0] === "upsert")![2]).toEqual({ onConflict: "user_id,log_date" });
    expect(chains[1].calls.find((c) => c[0] === "upsert")![2]).toEqual({
      onConflict: "user_id,checkin_date",
    });
  });

  it("returns an empty daily log when none exists", async () => {
    const { client } = fakeClient({ daily_logs: { data: null, error: null } });
    const store = new SupabaseDataStore(client, UID);
    expect(await store.getDailyLog("2026-12-26")).toEqual({
      userId: UID,
      logDate: "2026-12-26",
      waterMl: 0,
      supplementsTaken: [],
    });
  });

  it("activates programs through the atomic RPC", async () => {
    const plan = { version: 1, name: "P" } as TrainingPlan;
    const { client, chains } = fakeClient({
      "rpc:activate_program": {
        data: { id: "p", user_id: UID, plan, is_active: true, created_at: "2026-12-26T00:00:00Z" },
        error: null,
      },
    });
    const store = new SupabaseDataStore(client, UID);
    const program = await store.activateProgram(plan);
    expect(chains[0].calls).toContainEqual(["rpc", { p_plan: plan }]);
    expect(program).toMatchObject({ id: "p", isActive: true, plan });
  });

  it("saves week changes by rewriting only them in the stored plan JSON, keeping a newer plan", async () => {
    const stored = { version: 1, name: "Edited elsewhere", weekChanges: [] };
    const weekChanges = [{ week: "2027-01-04", moved: { push: "2027-01-05" }, skipped: [], updatedAt: "x" }];
    const { client, chains } = fakeClient({
      programs: [
        { data: { plan: stored }, error: null },
        {
          data: {
            id: "p",
            user_id: UID,
            plan: { ...stored, weekChanges },
            is_active: true,
            created_at: "2026-12-26T00:00:00Z",
          },
          error: null,
        },
      ],
    });
    const program = await new SupabaseDataStore(client, UID).saveWeekChanges("p", weekChanges);
    expect(chains[0].calls).toContainEqual(["select", "plan"]);
    expect(chains[1].calls).toContainEqual([
      "update",
      { plan: { version: 1, name: "Edited elsewhere", weekChanges } },
    ]);
    expect(chains[1].calls).toContainEqual(["eq", "user_id", UID]);
    expect(program.weekChanges).toEqual(weekChanges);
    expect(program.plan).toEqual({ version: 1, name: "Edited elsewhere" });
  });

  const inZone = async (tz: string, fn: () => Promise<void>) => {
    const before = process.env.TZ;
    process.env.TZ = tz;
    try {
      await fn();
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  };

  it("filters session lists by local day range (Toronto), newest first, with a limit", async () => {
    await inZone("America/Toronto", async () => {
      const { client, chains } = fakeClient({ workout_sessions: { data: [], error: null } });
      const store = new SupabaseDataStore(client, UID);
      await store.listSessions({ limit: 5, range: { from: "2026-12-01", to: "2026-12-30" } });
      expect(chains[0].calls).toEqual([
        ["select", "*, workout_sets(*)"],
        ["eq", "user_id", UID],
        // Local midnights: a 7:50 PM workout on Dec 30 (00:49 UTC Dec 31) is inside.
        ["gte", "started_at", "2026-12-01T05:00:00.000Z"],
        ["lt", "started_at", "2026-12-31T05:00:00.000Z"],
        ["order", "started_at", { ascending: false }],
        ["limit", 5],
      ]);
    });
  });

  it("uses real local midnights across a clock change and ahead of UTC", async () => {
    await inZone("America/Toronto", async () => {
      const { client, chains } = fakeClient({ workout_sessions: { data: [], error: null } });
      await new SupabaseDataStore(client, UID).listSessions({
        range: { from: "2026-03-08", to: "2026-03-08" },
      });
      expect(chains[0].calls).toContainEqual(["gte", "started_at", "2026-03-08T05:00:00.000Z"]);
      expect(chains[0].calls).toContainEqual(["lt", "started_at", "2026-03-09T04:00:00.000Z"]);
    });
    await inZone("Asia/Tokyo", async () => {
      const { client, chains } = fakeClient({ workout_sessions: { data: [], error: null } });
      await new SupabaseDataStore(client, UID).listSessions({
        range: { from: "2026-12-25", to: "2026-12-31" },
      });
      expect(chains[0].calls).toContainEqual(["gte", "started_at", "2026-12-24T15:00:00.000Z"]);
      expect(chains[0].calls).toContainEqual(["lt", "started_at", "2026-12-31T15:00:00.000Z"]);
    });
  });

  it("throws friendly errors that keep the original as cause", async () => {
    const pgError = { code: "23514", message: 'new row violates check constraint "workout_sets_reps_check"' };
    const { client } = fakeClient({ workout_sets: { data: null, error: pgError } });
    const store = new SupabaseDataStore(client, UID);
    const err = await store.deleteSet("x").catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe(
      "Couldn't delete that set. Some values are outside the allowed range.",
    );
    expect((err as Error).cause).toBe(pgError);
  });

  it("maps common error kinds to user-facing hints", () => {
    expect(
      friendlyError("save", { message: "new row violates row-level security policy" }).message,
    ).toContain("permission");
    expect(friendlyError("save", { message: "JWT expired", code: "PGRST301" }).message).toContain(
      "session has expired",
    );
    expect(friendlyError("save", new TypeError("Failed to fetch")).message).toContain("internet connection");
    expect(friendlyError("save", { message: "boom" }).message).toBe("Couldn't save. Please try again.");
  });

  describe("photos", () => {
    it("rejects unsupported types and oversized files before uploading", async () => {
      const { client, bucket } = fakeClient();
      const store = new SupabaseDataStore(client, UID);
      const meta = { takenOn: "2026-12-26", pose: "front" as const, note: null };
      await expect(store.uploadPhoto(new Blob(["x"], { type: "image/gif" }), meta)).rejects.toThrow(
        /JPEG, PNG or WebP/,
      );
      const big = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/jpeg" });
      await expect(store.uploadPhoto(big, meta)).rejects.toThrow(/5 MB/);
      expect(bucket.upload).not.toHaveBeenCalled();
    });

    it("uploads into the user's folder and removes the object if the row insert fails", async () => {
      const { client, bucket } = fakeClient({
        "storage.upload": { data: { path: "x" }, error: null },
        progress_photos: { data: null, error: { message: "boom" } },
      });
      const store = new SupabaseDataStore(client, UID);
      const blob = new Blob(["x"], { type: "image/webp" });
      await expect(
        store.uploadPhoto(blob, { takenOn: "2026-12-26", pose: "side", note: null }),
      ).rejects.toThrow("Couldn't save that photo.");
      const path = (bucket.upload.mock.calls[0] as unknown[])[0] as string;
      expect(path).toMatch(new RegExp(`^${UID}/[0-9a-f-]{36}\\.webp$`));
      expect(bucket.remove).toHaveBeenCalledWith([path]);
    });

    it("signs URLs for 10 minutes and refuses another user's path", async () => {
      const { client, bucket } = fakeClient({
        "storage.createSignedUrl": { data: { signedUrl: "https://signed" }, error: null },
      });
      const store = new SupabaseDataStore(client, UID);
      const photo = {
        id: "p",
        userId: UID,
        storagePath: `${UID}/p.jpg`,
        takenOn: "2026-12-26",
        pose: "front" as const,
        note: null,
      };
      expect(await store.getPhotoUrl(photo)).toBe("https://signed");
      expect(bucket.createSignedUrl).toHaveBeenCalledWith(`${UID}/p.jpg`, 600);
      await expect(store.getPhotoUrl({ ...photo, storagePath: `${OTHER}/p.jpg` })).rejects.toThrow(
        /doesn't belong/,
      );
      await expect(store.deletePhoto({ ...photo, storagePath: `${OTHER}/p.jpg` })).rejects.toThrow(
        /doesn't belong/,
      );
    });
  });

  it("deleteAllData removes photo objects, then the account, then signs out", async () => {
    const { client, chains, bucket, raw } = fakeClient({
      progress_photos: { data: [{ storage_path: `${UID}/a.jpg` }], error: null },
      "storage.list": {
        data: [
          { id: "1", name: "a.jpg" },
          { id: "2", name: "orphan.png" },
        ],
        error: null,
      },
      "storage.remove": { data: [], error: null },
      "rpc:delete_my_account": { data: null, error: null },
    });
    const store = new SupabaseDataStore(client, UID);
    await store.deleteAllData();
    expect(bucket.remove).toHaveBeenCalledWith([`${UID}/a.jpg`, `${UID}/orphan.png`]);
    expect(chains.map((c) => c.table)).toEqual(["progress_photos", "rpc:delete_my_account"]);
    expect(raw.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("does not delete the account if removing photos fails", async () => {
    const { client, chains } = fakeClient({
      progress_photos: { data: [{ storage_path: `${UID}/a.jpg` }], error: null },
      "storage.list": { data: [], error: null },
      "storage.remove": { data: null, error: { message: "storage down", statusCode: "500" } },
    });
    const store = new SupabaseDataStore(client, UID);
    await expect(store.deleteAllData()).rejects.toThrow("Couldn't delete your account.");
    expect(chains.map((c) => c.table)).not.toContain("rpc:delete_my_account");
  });
});
