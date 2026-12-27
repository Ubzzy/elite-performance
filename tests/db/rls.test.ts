/**
 * Row-level security and schema integration tests.
 *
 * Runs against a real PostgreSQL server with tests/db/supabase-stub.sql and
 * every migration in supabase/migrations/ applied (see scripts/test-db.sh).
 * Each "as user" query runs inside a transaction that switches to the
 * `authenticated` role and sets the JWT `sub` claim exactly the way PostgREST
 * does, so auth.uid() and the RLS policies behave as they would in Supabase.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Run these tests with `npm run test:db`.");
}

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 4 });

type Query = (sql: string, params?: unknown[]) => Promise<pg.QueryResult>;
type Role = "authenticated" | "anon" | "service_role" | null;

/**
 * Runs `fn` in a transaction as `role` with JWT subject `uid`.
 * Rolls back by default so tests never leak state; pass commit for seeding.
 */
async function withRole<T>(
  role: Role,
  uid: string | null,
  fn: (q: Query) => Promise<T>,
  commit = false,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    if (uid) {
      await client.query(
        "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
        [uid, JSON.stringify({ sub: uid, role: role ?? "postgres" })],
      );
    }
    if (role) await client.query(`set local role ${role}`);
    const result = await fn((sql, params) => client.query(sql, params));
    await client.query(commit ? "commit" : "rollback");
    return result;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

const asUser = <T>(uid: string, fn: (q: Query) => Promise<T>, commit = false) =>
  withRole("authenticated", uid, fn, commit);
const asAnon = <T>(fn: (q: Query) => Promise<T>) => withRole("anon", null, fn);
const asService = <T>(fn: (q: Query) => Promise<T>) => withRole("service_role", null, fn);
/** Superuser connection (bypasses RLS) — used only for seeding and verification. */
const asAdmin = <T>(fn: (q: Query) => Promise<T>, commit = false) => withRole(null, null, fn, commit);

const RLS_ERROR = /row-level security/;
const DENIED = /permission denied/;
const CHECK = /violates check constraint/;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const A = randomUUID();
const B = randomUUID();
const ALL_USERS = [A, B];

interface Seed {
  programId: string;
  sessionId: string;
  setIds: string[];
  metricId: string;
  photoId: string;
  foodId: string;
  mealId: string;
  supplementId: string;
  checkinId: string;
  objectName: string;
}
const seed: Record<string, Seed> = {};

async function createUser(id: string, displayName = "Test User") {
  await asAdmin(
    (q) =>
      q("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
        id,
        `${id}@example.test`,
        { display_name: displayName },
      ]),
    true,
  );
}

/** Seeds one of everything for `uid`, inserted as that user (proves own inserts work). */
async function seedUser(uid: string): Promise<Seed> {
  const s: Seed = {
    programId: "",
    sessionId: randomUUID(),
    setIds: [randomUUID(), randomUUID()],
    metricId: randomUUID(),
    photoId: randomUUID(),
    foodId: randomUUID(),
    mealId: randomUUID(),
    supplementId: randomUUID(),
    checkinId: randomUUID(),
    objectName: `${uid}/${randomUUID()}.jpg`,
  };
  await asUser(
    uid,
    async (q) => {
      const prog = await q("select id from public.activate_program($1)", [
        { version: 1, name: "Seed plan", days: [] },
      ]);
      s.programId = prog.rows[0].id;
      await q(
        `insert into public.workout_sessions (id, user_id, program_id, day_key, title, started_at)
         values ($1, $2, $3, 'upper-a', 'Upper A', now() - interval '1 hour')`,
        [s.sessionId, uid, s.programId],
      );
      for (const [i, id] of s.setIds.entries()) {
        await q(
          `insert into public.workout_sets (id, session_id, user_id, exercise_id, exercise_order, set_number, weight_kg, reps, rir, completed)
           values ($1, $2, $3, 'barbell-bench-press', 0, $4, 80, 8, 2, true)`,
          [id, s.sessionId, uid, i + 1],
        );
      }
      await q(
        "insert into public.body_metrics (id, user_id, measured_on, weight_kg, waist_cm) values ($1, $2, '2026-12-01', 80.5, 84)",
        [s.metricId, uid],
      );
      await q(
        "insert into public.progress_photos (id, user_id, storage_path, taken_on, pose) values ($1, $2, $3, '2026-12-01', 'front')",
        [s.photoId, uid, s.objectName],
      );
      await q(
        "insert into public.saved_meals (id, user_id, name, calories, protein_g) values ($1, $2, 'Oats', 400, 20)",
        [s.mealId, uid],
      );
      await q(
        `insert into public.food_entries (id, user_id, eaten_on, meal, name, saved_meal_id, calories, protein_g)
         values ($1, $2, '2026-12-01', 'breakfast', 'Oats', $3, 400, 20)`,
        [s.foodId, uid, s.mealId],
      );
      await q(
        "insert into public.user_supplements (id, user_id, kind, name, dose) values ($1, $2, 'creatine', 'Creatine', '5 g')",
        [s.supplementId, uid],
      );
      await q(
        "insert into public.daily_logs (user_id, log_date, water_ml, supplements_taken) values ($1, '2026-12-01', 2500, $2)",
        [uid, [s.supplementId]],
      );
      await q(
        `insert into public.recovery_checkins (id, user_id, checkin_date, sleep_hours, sleep_quality, energy, soreness, stress)
         values ($1, $2, '2026-12-01', 7.5, 4, 4, 2, 2)`,
        [s.checkinId, uid],
      );
      await q("insert into storage.objects (bucket_id, name, owner) values ('progress-photos', $1, $2)", [
        s.objectName,
        uid,
      ]);
    },
    true,
  );
  // AI usage/cache rows are written by the server with the service role.
  await withRole(
    "service_role",
    null,
    async (q) => {
      await q(
        `insert into public.ai_usage (user_id, provider, model, input_tokens, output_tokens, est_cost_usd, kind)
         values ($1, 'anthropic', 'test-model', 100, 50, 0.000400, 'chat')`,
        [uid],
      );
      await q(
        "insert into public.ai_cache (cache_key, user_id, response, model, expires_at) values ($1, $2, 'cached reply', 'test-model', now() + interval '1 day')",
        [`test:${uid}`, uid],
      );
    },
    true,
  );
  return s;
}

/** Tables keyed by user_id (profiles uses id). */
const OWNER_TABLES: { table: string; owner: string }[] = [
  { table: "profiles", owner: "id" },
  { table: "programs", owner: "user_id" },
  { table: "workout_sessions", owner: "user_id" },
  { table: "workout_sets", owner: "user_id" },
  { table: "body_metrics", owner: "user_id" },
  { table: "progress_photos", owner: "user_id" },
  { table: "food_entries", owner: "user_id" },
  { table: "saved_meals", owner: "user_id" },
  { table: "user_supplements", owner: "user_id" },
  { table: "daily_logs", owner: "user_id" },
  { table: "recovery_checkins", owner: "user_id" },
];

/** A valid insert for each table, owned by `uid` (with parents taken from `parentOf`). */
function validInsert(table: string, uid: string, parentOf: string): [string, unknown[]] {
  switch (table) {
    case "profiles":
      return ["insert into public.profiles (id) values ($1)", [uid]];
    case "programs":
      return ["insert into public.programs (user_id, plan) values ($1, $2)", [uid, { version: 1 }]];
    case "workout_sessions":
      return ["insert into public.workout_sessions (user_id, title) values ($1, 'x')", [uid]];
    case "workout_sets":
      return [
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number) values ($1, $2, 'squat', 9)",
        [seed[parentOf].sessionId, uid],
      ];
    case "body_metrics":
      return ["insert into public.body_metrics (user_id, measured_on) values ($1, '2020-01-01')", [uid]];
    case "progress_photos":
      return [
        "insert into public.progress_photos (user_id, storage_path, taken_on) values ($1, $2, '2020-01-01')",
        [uid, `${uid}/${randomUUID()}.jpg`],
      ];
    case "food_entries":
      return [
        "insert into public.food_entries (user_id, eaten_on, meal, name) values ($1, '2020-01-01', 'lunch', 'x')",
        [uid],
      ];
    case "saved_meals":
      return ["insert into public.saved_meals (user_id, name) values ($1, 'x')", [uid]];
    case "user_supplements":
      return ["insert into public.user_supplements (user_id, kind, name) values ($1, 'other', 'x')", [uid]];
    case "daily_logs":
      return ["insert into public.daily_logs (user_id, log_date) values ($1, '2020-01-01')", [uid]];
    case "recovery_checkins":
      return [
        `insert into public.recovery_checkins (user_id, checkin_date, sleep_quality, energy, soreness, stress)
         values ($1, '2020-01-01', 3, 3, 3, 3)`,
        [uid],
      ];
    default:
      throw new Error(`no insert fixture for ${table}`);
  }
}

beforeAll(async () => {
  await asAdmin(
    (q) =>
      q(
        "insert into storage.buckets (id, name, public) values ('other-bucket', 'other-bucket', false) on conflict do nothing",
      ),
    true,
  );
  await createUser(A, "Alice");
  await createUser(B, "Bob");
  seed[A] = await seedUser(A);
  seed[B] = await seedUser(B);
});

afterAll(async () => {
  await asAdmin(async (q) => {
    await q("delete from storage.objects where owner = any($1::uuid[])", [ALL_USERS]);
    await q("delete from auth.users where id = any($1::uuid[])", [ALL_USERS]);
  }, true);
  await pool.end();
});

// ---------------------------------------------------------------------------
// Schema bootstrap
// ---------------------------------------------------------------------------

describe("schema bootstrap", () => {
  it("enables row-level security on every public table", async () => {
    const { rows } = await asAdmin((q) =>
      q(`select c.relname, c.relrowsecurity
           from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'r'`),
    );
    expect(rows.length).toBeGreaterThanOrEqual(13);
    for (const r of rows)
      expect({ table: r.relname, rls: r.relrowsecurity }).toEqual({ table: r.relname, rls: true });
  });

  it("gives anon no privileges on any public table", async () => {
    const { rows } = await asAdmin((q) =>
      q(`select c.relname,
                has_table_privilege('anon', c.oid, 'select, insert, update, delete') as any_priv
           from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'r'`),
    );
    for (const r of rows)
      expect({ table: r.relname, anon: r.any_priv }).toEqual({ table: r.relname, anon: false });
  });

  it("creates a default profile when an auth user is created", async () => {
    const { rows } = await asUser(A, (q) => q("select * from public.profiles"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: A,
      display_name: "Alice",
      sex: "unspecified",
      units: "metric",
      ai_consent: false,
      onboarding_complete: false,
      nutrition_enabled: true,
    });
  });
});

// ---------------------------------------------------------------------------
// Cross-user isolation
// ---------------------------------------------------------------------------

describe("cross-user isolation", () => {
  for (const { table, owner } of OWNER_TABLES) {
    describe(table, () => {
      it("user A sees only their own rows", async () => {
        const { rows } = await asUser(A, (q) =>
          q(
            `select count(*)::int as total, count(*) filter (where ${owner} <> $1)::int as foreign_rows from public.${table}`,
            [A],
          ),
        );
        expect(rows[0].total).toBeGreaterThan(0);
        expect(rows[0].foreign_rows).toBe(0);
      });

      it("user A cannot select, update or delete user B's rows", async () => {
        await asUser(A, async (q) => {
          const sel = await q(`select * from public.${table} where ${owner} = $1`, [B]);
          expect(sel.rowCount).toBe(0);
          const upd = await q(`update public.${table} set updated_at = now() where ${owner} = $1`, [B]);
          expect(upd.rowCount).toBe(0);
          const del = await q(`delete from public.${table} where ${owner} = $1`, [B]);
          expect(del.rowCount).toBe(0);
        });
        const { rows } = await asAdmin((q) =>
          q(`select count(*)::int as n from public.${table} where ${owner} = $1`, [B]),
        );
        expect(rows[0].n).toBeGreaterThan(0);
      });

      it("user A cannot insert a row owned by user B", async () => {
        const [sql, params] = validInsert(table, B, B);
        await expect(asUser(A, (q) => q(sql, params))).rejects.toThrow(RLS_ERROR);
      });

      it("user A cannot reassign their own row to user B", async () => {
        await expect(
          asUser(A, (q) => q(`update public.${table} set ${owner} = $1 where ${owner} = $2`, [B, A])),
        ).rejects.toThrow(/row-level security|foreign key|violates/);
      });
    });
  }

  it("user A cannot add a set to user B's session", async () => {
    await expect(
      asUser(A, (q) =>
        q(
          "insert into public.workout_sets (session_id, user_id, exercise_id, set_number) values ($1, $2, 'squat', 1)",
          [seed[B].sessionId, A],
        ),
      ),
    ).rejects.toThrow(/row-level security|foreign key/);
  });

  it("user A cannot move their own set into user B's session", async () => {
    await expect(
      asUser(A, (q) =>
        q("update public.workout_sets set session_id = $1 where id = $2", [
          seed[B].sessionId,
          seed[A].setIds[0],
        ]),
      ),
    ).rejects.toThrow(/row-level security|foreign key/);
  });

  it("user A cannot overwrite user B's set via upsert on its id", async () => {
    await expect(
      asUser(A, (q) =>
        q(
          `insert into public.workout_sets (id, session_id, user_id, exercise_id, set_number, reps)
           values ($1, $2, $3, 'squat', 1, 1)
           on conflict (id) do update set reps = excluded.reps`,
          [seed[B].setIds[0], seed[A].sessionId, A],
        ),
      ),
    ).rejects.toThrow(RLS_ERROR);
    const { rows } = await asAdmin((q) =>
      q("select reps from public.workout_sets where id = $1", [seed[B].setIds[0]]),
    );
    expect(rows[0].reps).toBe(8);
  });

  it("user A cannot link a session to user B's program", async () => {
    await expect(
      asUser(A, (q) =>
        q("insert into public.workout_sessions (user_id, program_id, title) values ($1, $2, 'x')", [
          A,
          seed[B].programId,
        ]),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("user A cannot link a food entry to user B's saved meal", async () => {
    await expect(
      asUser(A, (q) =>
        q(
          "insert into public.food_entries (user_id, eaten_on, meal, name, saved_meal_id) values ($1, '2026-12-02', 'lunch', 'x', $2)",
          [A, seed[B].mealId],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("a photo row must point into its owner's storage folder", async () => {
    await expect(
      asUser(A, (q) =>
        q(
          "insert into public.progress_photos (user_id, storage_path, taken_on) values ($1, $2, '2026-12-02')",
          [A, `${B}/stolen.jpg`],
        ),
      ),
    ).rejects.toThrow(CHECK);
  });

  it("dashboard order and hidden modules only accept known module ids", async () => {
    await asUser(A, (q) =>
      q("update public.profiles set dashboard_order = $2, hidden_modules = $3 where id = $1", [
        A,
        ["muscle_map", "today_workout"],
        ["weekly_summary"],
      ]),
    );
    await expect(
      asUser(A, (q) => q("update public.profiles set dashboard_order = $2 where id = $1", [A, ["weather"]])),
    ).rejects.toThrow(CHECK);
  });
});

// ---------------------------------------------------------------------------
// Anonymous role
// ---------------------------------------------------------------------------

describe("anon role", () => {
  for (const { table } of OWNER_TABLES) {
    it(`cannot read ${table}`, async () => {
      await expect(asAnon((q) => q(`select * from public.${table}`))).rejects.toThrow(DENIED);
    });
  }

  it("cannot insert a profile", async () => {
    await expect(
      asAnon((q) => q("insert into public.profiles (id) values ($1)", [randomUUID()])),
    ).rejects.toThrow(DENIED);
  });

  it("cannot read AI tables", async () => {
    await expect(asAnon((q) => q("select * from public.ai_usage"))).rejects.toThrow(DENIED);
    await expect(asAnon((q) => q("select * from public.ai_cache"))).rejects.toThrow(DENIED);
  });

  it("cannot call account functions", async () => {
    await expect(asAnon((q) => q("select public.delete_my_account()"))).rejects.toThrow(DENIED);
    await expect(asAnon((q) => q("select public.activate_program('{}'::jsonb)"))).rejects.toThrow(DENIED);
  });

  it("sees no storage objects and cannot upload", async () => {
    const { rowCount } = await asAnon((q) => q("select * from storage.objects"));
    expect(rowCount).toBe(0);
    await expect(
      asAnon((q) =>
        q("insert into storage.objects (bucket_id, name) values ('progress-photos', $1)", [`${A}/anon.jpg`]),
      ),
    ).rejects.toThrow(RLS_ERROR);
  });
});

// ---------------------------------------------------------------------------
// Own-row CRUD
// ---------------------------------------------------------------------------

describe("own-row CRUD", () => {
  for (const { table } of OWNER_TABLES.filter((t) => t.table !== "profiles")) {
    it(`user A can insert, read, update and delete their own ${table} row`, async () => {
      await asUser(A, async (q) => {
        const [sql, params] = validInsert(table, A, A);
        const ins = await q(`${sql} returning *`, params);
        expect(ins.rowCount).toBe(1);
        const row = ins.rows[0];
        const where = table === "daily_logs" ? "user_id = $1 and log_date = $2" : "id = $1";
        const key = table === "daily_logs" ? [A, "2020-01-01"] : [row.id];
        expect((await q(`select * from public.${table} where ${where}`, key)).rowCount).toBe(1);
        expect((await q(`update public.${table} set updated_at = now() where ${where}`, key)).rowCount).toBe(
          1,
        );
        expect((await q(`delete from public.${table} where ${where}`, key)).rowCount).toBe(1);
      });
    });
  }

  it("user A can update their own profile", async () => {
    const { rows } = await asUser(A, (q) =>
      q(
        `update public.profiles set goal = 'muscle_gain', training_days = '{1,2,4,5}', equipment = '{barbell,bench}',
           nutrition_overrides = '{"proteinG": 160}' where id = $1 returning goal, training_days, nutrition_overrides`,
        [A],
      ),
    );
    expect(rows[0]).toMatchObject({
      goal: "muscle_gain",
      training_days: [1, 2, 4, 5],
      nutrition_overrides: { proteinG: 160 },
    });
  });

  it("upserts body metrics on (user_id, measured_on)", async () => {
    await asUser(A, async (q) => {
      await q(
        `insert into public.body_metrics (id, user_id, measured_on, weight_kg) values ($1, $2, '2026-12-01', 79.9)
         on conflict (user_id, measured_on) do update set weight_kg = excluded.weight_kg`,
        [randomUUID(), A],
      );
      const { rows } = await q("select weight_kg from public.body_metrics where measured_on = '2026-12-01'");
      expect(rows).toHaveLength(1);
      expect(Number(rows[0].weight_kg)).toBe(79.9);
    });
  });

  it("rejects a second body metric for the same date without upsert", async () => {
    await expect(
      asUser(A, (q) =>
        q("insert into public.body_metrics (user_id, measured_on) values ($1, '2026-12-01')", [A]),
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it("maintains updated_at on update", async () => {
    await asUser(A, async (q) => {
      const before = await q("select updated_at from public.workout_sets where id = $1", [seed[A].setIds[0]]);
      await q("select pg_sleep(0.01)");
      // now() is fixed per transaction, so compare with the transaction start
      const after = await q(
        "update public.workout_sets set reps = 9 where id = $1 returning updated_at, now() as tx_now",
        [seed[A].setIds[0]],
      );
      expect(after.rows[0].updated_at.getTime()).toBe(after.rows[0].tx_now.getTime());
      expect(after.rows[0].updated_at.getTime()).toBeGreaterThanOrEqual(before.rows[0].updated_at.getTime());
    });
  });

  it("deleting a session cascades to its sets", async () => {
    await asUser(A, async (q) => {
      expect(
        (await q("select * from public.workout_sets where session_id = $1", [seed[A].sessionId])).rowCount,
      ).toBe(2);
      await q("delete from public.workout_sessions where id = $1", [seed[A].sessionId]);
      expect(
        (await q("select * from public.workout_sets where session_id = $1", [seed[A].sessionId])).rowCount,
      ).toBe(0);
    });
  });

  it("deleting a saved meal keeps food entries but clears the link", async () => {
    await asUser(A, async (q) => {
      await q("delete from public.saved_meals where id = $1", [seed[A].mealId]);
      const { rows } = await q("select saved_meal_id, user_id from public.food_entries where id = $1", [
        seed[A].foodId,
      ]);
      expect(rows[0]).toEqual({ saved_meal_id: null, user_id: A });
    });
  });
});

// ---------------------------------------------------------------------------
// Programs
// ---------------------------------------------------------------------------

describe("programs", () => {
  it("activate_program keeps exactly one active program per user", async () => {
    await asUser(A, async (q) => {
      const first = await q("select * from public.activate_program($1)", [{ version: 1, name: "P1" }]);
      const second = await q("select * from public.activate_program($1)", [{ version: 1, name: "P2" }]);
      expect(second.rows[0]).toMatchObject({ user_id: A, is_active: true, plan: { name: "P2" } });
      const active = await q("select id from public.programs where is_active");
      expect(active.rows.map((r) => r.id)).toEqual([second.rows[0].id]);
      const old = await q("select is_active from public.programs where id = $1", [first.rows[0].id]);
      expect(old.rows[0].is_active).toBe(false);
    });
    // user B's active program is untouched
    const { rows } = await asAdmin((q) =>
      q("select id from public.programs where user_id = $1 and is_active", [B]),
    );
    expect(rows.map((r) => r.id)).toEqual([seed[B].programId]);
  });

  it("the partial unique index rejects a second active program", async () => {
    await expect(
      asUser(A, (q) =>
        q("insert into public.programs (user_id, plan, is_active) values ($1, '{}', true)", [A]),
      ),
    ).rejects.toThrow(/programs_one_active_per_user/);
  });

  it("activate_program requires a signed-in user", async () => {
    await expect(
      withRole("authenticated", null, (q) => q("select public.activate_program('{}'::jsonb)")),
    ).rejects.toThrow(/not authenticated/);
  });
});

// ---------------------------------------------------------------------------
// Check constraints
// ---------------------------------------------------------------------------

describe("check constraints", () => {
  const s = () => seed[A].sessionId;

  it("accepts a set value up to 1000 (a long hold, walk or carry)", async () => {
    const { rows } = await asUser(A, (q) =>
      q(
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number, reps) values ($1, $2, 'plank', 1, 600) returning reps",
        [s(), A],
      ),
    );
    expect(rows[0].reps).toBe(600);
  });
  const bad: [string, () => [string, unknown[]]][] = [
    [
      "reps > 1000",
      () => [
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number, reps) values ($1, $2, 'x', 1, 1001)",
        [s(), A],
      ],
    ],
    [
      "negative reps",
      () => [
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number, reps) values ($1, $2, 'x', 1, -1)",
        [s(), A],
      ],
    ],
    [
      "weight > 1000 kg",
      () => [
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number, weight_kg) values ($1, $2, 'x', 1, 1000.5)",
        [s(), A],
      ],
    ],
    [
      "negative weight",
      () => [
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number, weight_kg) values ($1, $2, 'x', 1, -5)",
        [s(), A],
      ],
    ],
    [
      "rir > 10",
      () => [
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number, rir) values ($1, $2, 'x', 1, 11)",
        [s(), A],
      ],
    ],
    [
      "set_number 0",
      () => [
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number) values ($1, $2, 'x', 0)",
        [s(), A],
      ],
    ],
    [
      "empty exercise id",
      () => [
        "insert into public.workout_sets (session_id, user_id, exercise_id, set_number) values ($1, $2, '', 1)",
        [s(), A],
      ],
    ],
    [
      "completed before started",
      () => [
        "insert into public.workout_sessions (user_id, title, started_at, completed_at) values ($1, 'x', now(), now() - interval '1 hour')",
        [A],
      ],
    ],
    [
      "empty session title",
      () => ["insert into public.workout_sessions (user_id, title) values ($1, '')", [A]],
    ],
    [
      "sleep quality 0",
      () => [
        "insert into public.recovery_checkins (user_id, checkin_date, sleep_quality, energy, soreness, stress) values ($1, '2021-01-01', 0, 3, 3, 3)",
        [A],
      ],
    ],
    [
      "energy 6",
      () => [
        "insert into public.recovery_checkins (user_id, checkin_date, sleep_quality, energy, soreness, stress) values ($1, '2021-01-01', 3, 6, 3, 3)",
        [A],
      ],
    ],
    [
      "sleep 25 h",
      () => [
        "insert into public.recovery_checkins (user_id, checkin_date, sleep_hours, sleep_quality, energy, soreness, stress) values ($1, '2021-01-01', 25, 3, 3, 3, 3)",
        [A],
      ],
    ],
    [
      "water > 20 L",
      () => [
        "insert into public.daily_logs (user_id, log_date, water_ml) values ($1, '2021-01-01', 20001)",
        [A],
      ],
    ],
    [
      "negative water",
      () => [
        "insert into public.daily_logs (user_id, log_date, water_ml) values ($1, '2021-01-01', -1)",
        [A],
      ],
    ],
    [
      "negative calories",
      () => [
        "insert into public.food_entries (user_id, eaten_on, meal, name, calories) values ($1, '2021-01-01', 'lunch', 'x', -1)",
        [A],
      ],
    ],
    [
      "negative protein",
      () => ["insert into public.saved_meals (user_id, name, protein_g) values ($1, 'x', -5)", [A]],
    ],
    [
      "unknown meal slot",
      () => [
        "insert into public.food_entries (user_id, eaten_on, meal, name) values ($1, '2021-01-01', 'brunch', 'x')",
        [A],
      ],
    ],
    [
      "body fat 1%",
      () => [
        "insert into public.body_metrics (user_id, measured_on, body_fat_pct) values ($1, '2021-01-01', 1)",
        [A],
      ],
    ],
    [
      "body fat 71%",
      () => [
        "insert into public.body_metrics (user_id, measured_on, body_fat_pct) values ($1, '2021-01-01', 71)",
        [A],
      ],
    ],
    [
      "unknown photo pose",
      () => [
        "insert into public.progress_photos (user_id, storage_path, taken_on, pose) values ($1, $2, '2021-01-01', 'top')",
        [A, `${A}/x.jpg`],
      ],
    ],
    [
      "unknown supplement kind",
      () => ["insert into public.user_supplements (user_id, kind, name) values ($1, 'steroids', 'x')", [A]],
    ],
    ["profile sex", () => ["update public.profiles set sex = 'other' where id = $1", [A]]],
    ["profile goal", () => ["update public.profiles set goal = 'bulk' where id = $1", [A]]],
    [
      "profile training day 7",
      () => ["update public.profiles set training_days = '{1,7}' where id = $1", [A]],
    ],
    [
      "profile unknown equipment",
      () => ["update public.profiles set equipment = '{laser}' where id = $1", [A]],
    ],
    ["profile session minutes", () => ["update public.profiles set session_minutes = 5 where id = $1", [A]]],
    ["profile age 5", () => ["update public.profiles set age = 5 where id = $1", [A]]],
    [
      "profile overrides not an object",
      () => ["update public.profiles set nutrition_overrides = '[1]' where id = $1", [A]],
    ],
    [
      "program plan not an object",
      () => ["insert into public.programs (user_id, plan) values ($1, '\"text\"')", [A]],
    ],
  ];

  for (const [name, make] of bad) {
    it(`rejects ${name}`, async () => {
      const [sql, params] = make();
      await expect(asUser(A, (q) => q(sql, params))).rejects.toThrow(CHECK);
    });
  }
});

// ---------------------------------------------------------------------------
// Migration 4: goals, priority muscles, program flags,
// per-exercise notes, hips, food provenance, supplement kinds
// ---------------------------------------------------------------------------

describe("migration 4 columns and constraints", () => {
  it("gives existing and new rows safe defaults", async () => {
    await asUser(A, async (q) => {
      const p = await q("select priority_muscles from public.profiles where id = $1", [A]);
      expect(p.rows[0].priority_muscles).toEqual([]);
      const prog = await q("select paused_at, customized from public.programs where id = $1", [
        seed[A].programId,
      ]);
      expect(prog.rows[0]).toEqual({ paused_at: null, customized: false });
      const sess = await q("select exercise_notes from public.workout_sessions where id = $1", [
        seed[A].sessionId,
      ]);
      expect(sess.rows[0].exercise_notes).toEqual({});
      const metric = await q("select hips_cm from public.body_metrics where id = $1", [seed[A].metricId]);
      expect(metric.rows[0].hips_cm).toBeNull();
      const food = await q("select source, food_ref, portion_grams from public.food_entries where id = $1", [
        seed[A].foodId,
      ]);
      expect(food.rows[0]).toEqual({ source: null, food_ref: null, portion_grams: null });
    });
  });

  it("accepts the strength and general fitness goals and rejects junk", async () => {
    for (const goal of [
      "fat_loss",
      "muscle_gain",
      "recomposition",
      "strength",
      "performance",
      "general_fitness",
    ]) {
      const { rows } = await asUser(A, (q) =>
        q("update public.profiles set goal = $1 where id = $2 returning goal", [goal, A]),
      );
      expect(rows[0].goal).toBe(goal);
    }
    for (const junk of ["bulk", "Strength", "general fitness", ""]) {
      await expect(
        asUser(A, (q) => q("update public.profiles set goal = $1 where id = $2", [junk, A])),
      ).rejects.toThrow(CHECK);
    }
  });

  it("accepts up to four known priority muscles", async () => {
    for (const list of [[], ["side_delts"], ["side_delts", "upper_chest", "lats", "glutes"]]) {
      const { rows } = await asUser(A, (q) =>
        q("update public.profiles set priority_muscles = $1 where id = $2 returning priority_muscles", [
          list,
          A,
        ]),
      );
      expect(rows[0].priority_muscles).toEqual(list);
    }
  });

  it("rejects unknown priority muscles and more than four", async () => {
    for (const list of [
      ["neck"],
      ["side_delts", "Side_Delts"],
      ["chest", "lats", "quads", "glutes", "calves"],
    ]) {
      await expect(
        asUser(A, (q) => q("update public.profiles set priority_muscles = $1 where id = $2", [list, A])),
      ).rejects.toThrow(CHECK);
    }
    await expect(
      asUser(A, (q) => q("update public.profiles set priority_muscles = null where id = $1", [A])),
    ).rejects.toThrow(/null value|not-null/);
  });

  it("accepts the caffeine and vitamin/mineral supplement kinds", async () => {
    await asUser(A, async (q) => {
      for (const kind of ["protein", "creatine", "electrolytes", "caffeine", "vitamin_mineral", "other"]) {
        const { rows } = await q(
          "insert into public.user_supplements (user_id, kind, name) values ($1, $2, 'x') returning kind",
          [A, kind],
        );
        expect(rows[0].kind).toBe(kind);
      }
    });
    await expect(
      asUser(A, (q) =>
        q("insert into public.user_supplements (user_id, kind, name) values ($1, 'stimulant', 'x')", [A]),
      ),
    ).rejects.toThrow(CHECK);
  });

  it("checks food provenance values", async () => {
    await asUser(A, async (q) => {
      for (const source of ["database", "label", "estimate", "user", null]) {
        const { rows } = await q(
          `insert into public.food_entries (user_id, eaten_on, meal, name, source, food_ref, portion_grams)
           values ($1, '2021-01-01', 'lunch', 'x', $2, $3, $4) returning source, food_ref, portion_grams`,
          [A, source, source === "database" ? "cnf-123" : null, source === "database" ? 150.5 : null],
        );
        expect(rows[0].source).toBe(source);
        if (source === "database") expect(Number(rows[0].portion_grams)).toBe(150.5);
      }
    });
    const bad: [string, unknown[]][] = [
      ["source = 'guess'", ["guess", null, null]],
      ["food_ref longer than 64", ["database", "x".repeat(65), 100]],
      ["negative portion", ["database", "cnf-1", -1]],
      ["portion > 5000 g", ["database", "cnf-1", 5000.5]],
    ];
    for (const [, params] of bad) {
      await expect(
        asUser(A, (q) =>
          q(
            `insert into public.food_entries (user_id, eaten_on, meal, name, source, food_ref, portion_grams)
             values ($1, '2021-01-01', 'lunch', 'x', $2, $3, $4)`,
            [A, ...params],
          ),
        ),
      ).rejects.toThrow(CHECK);
    }
  });

  it("checks the hips measurement range", async () => {
    await asUser(A, async (q) => {
      for (const [i, hips] of [40, 98.5, 250, null].entries()) {
        const { rows } = await q(
          "insert into public.body_metrics (user_id, measured_on, hips_cm) values ($1, $2, $3) returning hips_cm",
          [A, `2021-01-0${i + 1}`, hips],
        );
        expect(rows[0].hips_cm === null ? null : Number(rows[0].hips_cm)).toBe(hips);
      }
    });
    for (const hips of [39.9, 250.1, 0, -10]) {
      await expect(
        asUser(A, (q) =>
          q("insert into public.body_metrics (user_id, measured_on, hips_cm) values ($1, '2021-02-01', $2)", [
            A,
            hips,
          ]),
        ),
      ).rejects.toThrow(CHECK);
    }
  });

  it("stores per-exercise notes as a JSON object only", async () => {
    const { rows } = await asUser(A, (q) =>
      q("update public.workout_sessions set exercise_notes = $1 where id = $2 returning exercise_notes", [
        { "barbell-bench-press": "Pause on chest" },
        seed[A].sessionId,
      ]),
    );
    expect(rows[0].exercise_notes).toEqual({ "barbell-bench-press": "Pause on chest" });
    for (const value of ['["x"]', '"text"', "42"]) {
      await expect(
        asUser(A, (q) =>
          q("update public.workout_sessions set exercise_notes = $1::jsonb where id = $2", [
            value,
            seed[A].sessionId,
          ]),
        ),
      ).rejects.toThrow(CHECK);
    }
  });

  it("lets a user update their own program in place without touching the active flag", async () => {
    await asUser(A, async (q) => {
      const { rows } = await q(
        `update public.programs set plan = $1, paused_at = now(), customized = true
         where id = $2 and user_id = $3 returning *`,
        [{ version: 1, name: "Edited" }, seed[A].programId, A],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ is_active: true, customized: true, plan: { name: "Edited" } });
      expect(rows[0].paused_at).not.toBeNull();
    });
  });

  it("blocks an updateProgram-style UPDATE of another user's program (RLS)", async () => {
    const before = await asAdmin((q) =>
      q("select * from public.programs where id = $1", [seed[B].programId]),
    );
    await asUser(A, async (q) => {
      // Exactly the statement shape SupabaseDataStore.updateProgram sends, aimed at B's row.
      const byOwner = await q(
        `update public.programs set plan = $1, paused_at = now(), customized = true
         where id = $2 and user_id = $3 returning *`,
        [{ version: 1, name: "Hijacked" }, seed[B].programId, B],
      );
      expect(byOwner.rowCount).toBe(0);
      // Even with the attacker's own id as the filter, nothing matches.
      const byAttacker = await q(
        `update public.programs set plan = $1, customized = true where id = $2 and user_id = $3 returning *`,
        [{ version: 1, name: "Hijacked" }, seed[B].programId, A],
      );
      expect(byAttacker.rowCount).toBe(0);
      const idOnly = await q("update public.programs set customized = true where id = $1 returning *", [
        seed[B].programId,
      ]);
      expect(idOnly.rowCount).toBe(0);
    });
    const after = await asAdmin((q) => q("select * from public.programs where id = $1", [seed[B].programId]));
    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[0].customized).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// AI usage ledger and cache
// ---------------------------------------------------------------------------

describe("AI tables", () => {
  it("user A can read only their own ai_usage rows", async () => {
    const { rows } = await asUser(A, (q) => q("select user_id from public.ai_usage"));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.user_id === A)).toBe(true);
  });

  it("user A cannot insert, update or delete ai_usage (cannot reset caps)", async () => {
    await expect(
      asUser(A, (q) =>
        q("insert into public.ai_usage (user_id, provider, model) values ($1, 'x', 'y')", [A]),
      ),
    ).rejects.toThrow(DENIED);
    await expect(asUser(A, (q) => q("delete from public.ai_usage where user_id = $1", [A]))).rejects.toThrow(
      DENIED,
    );
    await expect(
      asUser(A, (q) => q("update public.ai_usage set est_cost_usd = 0 where user_id = $1", [A])),
    ).rejects.toThrow(DENIED);
  });

  it("user A cannot read or write ai_cache", async () => {
    await expect(asUser(A, (q) => q("select * from public.ai_cache"))).rejects.toThrow(DENIED);
    await expect(
      asUser(A, (q) =>
        q(
          "insert into public.ai_cache (cache_key, user_id, response, model, expires_at) values ('k', $1, 'r', 'm', now() + interval '1 h')",
          [A],
        ),
      ),
    ).rejects.toThrow(DENIED);
  });

  it("the service role can write usage and read the cache", async () => {
    await asService(async (q) => {
      const ins = await q(
        "insert into public.ai_usage (user_id, provider, model, cached) values ($1, 'x', 'y', true) returning id",
        [A],
      );
      expect(ins.rowCount).toBe(1);
      const cache = await q("select response from public.ai_cache where cache_key = $1", [`test:${A}`]);
      expect(cache.rows[0].response).toBe("cached reply");
      const total = await q(
        "select sum(est_cost_usd)::float8 as usd from public.ai_usage where user_id = $1",
        [A],
      );
      expect(total.rows[0].usd).toBeGreaterThan(0);
    });
  });
});

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

describe("storage policies (progress-photos)", () => {
  it("the bucket is private with a 5 MB image-only limit", async () => {
    const { rows } = await asAdmin((q) => q("select * from storage.buckets where id = 'progress-photos'"));
    expect(rows[0]).toMatchObject({
      public: false,
      allowed_mime_types: ["image/jpeg", "image/png", "image/webp"],
    });
    expect(Number(rows[0].file_size_limit)).toBe(5 * 1024 * 1024);
  });

  it("user A can upload into their own folder", async () => {
    const { rowCount } = await asUser(A, (q) =>
      q("insert into storage.objects (bucket_id, name, owner) values ('progress-photos', $1, $2)", [
        `${A}/new.jpg`,
        A,
      ]),
    );
    expect(rowCount).toBe(1);
  });

  it("user A cannot upload into user B's folder, the bucket root, or another bucket", async () => {
    for (const [bucket, name] of [
      ["progress-photos", `${B}/evil.jpg`],
      ["progress-photos", "root.jpg"],
      ["other-bucket", `${A}/x.jpg`],
    ]) {
      await expect(
        asUser(A, (q) =>
          q("insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)", [bucket, name, A]),
        ),
      ).rejects.toThrow(RLS_ERROR);
    }
  });

  it("user A can read only their own objects", async () => {
    const { rows } = await asUser(A, (q) => q("select name from storage.objects"));
    expect(rows.map((r) => r.name)).toEqual([seed[A].objectName]);
  });

  it("user A cannot update or delete user B's objects", async () => {
    await asUser(A, async (q) => {
      expect(
        (
          await q("update storage.objects set name = $1 where name = $2", [
            `${A}/mine.jpg`,
            seed[B].objectName,
          ])
        ).rowCount,
      ).toBe(0);
      expect((await q("delete from storage.objects where name = $1", [seed[B].objectName])).rowCount).toBe(0);
    });
  });

  it("user A cannot move their own object into user B's folder", async () => {
    await expect(
      asUser(A, (q) =>
        q("update storage.objects set name = $1 where name = $2", [`${B}/moved.jpg`, seed[A].objectName]),
      ),
    ).rejects.toThrow(RLS_ERROR);
  });

  it("user A can delete their own object", async () => {
    const { rowCount } = await asUser(A, (q) =>
      q("delete from storage.objects where name = $1", [seed[A].objectName]),
    );
    expect(rowCount).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Account deletion (runs last; uses dedicated users)
// ---------------------------------------------------------------------------

describe("delete_my_account", () => {
  const C = randomUUID();
  const D = randomUUID();

  beforeAll(async () => {
    ALL_USERS.push(C, D);
    await createUser(C, "Carol");
    await createUser(D, "Dan");
    seed[C] = await seedUser(C);
    seed[D] = await seedUser(D);
  });

  it("requires a signed-in user", async () => {
    await expect(
      withRole("authenticated", null, (q) => q("select public.delete_my_account()")),
    ).rejects.toThrow(/not authenticated/);
  });

  it("removes the caller's auth user and every row they own, and nothing else", async () => {
    await asUser(C, (q) => q("select public.delete_my_account()"), true);

    const counts = async (uid: string) =>
      asAdmin(async (q) => {
        const out: Record<string, number> = {};
        for (const { table, owner } of [
          ...OWNER_TABLES,
          { table: "ai_usage", owner: "user_id" },
          { table: "ai_cache", owner: "user_id" },
        ]) {
          const { rows } = await q(`select count(*)::int as n from public.${table} where ${owner} = $1`, [
            uid,
          ]);
          out[table] = rows[0].n;
        }
        const u = await q("select count(*)::int as n from auth.users where id = $1", [uid]);
        out["auth.users"] = u.rows[0].n;
        return out;
      });

    const c = await counts(C);
    expect(Object.values(c).every((n) => n === 0)).toBe(true);

    const d = await counts(D);
    for (const [table, n] of Object.entries(d)) expect({ table, n: n > 0 }).toEqual({ table, n: true });
  });

  it("does not delete storage objects (the client removes them via the Storage API first)", async () => {
    // Documented behaviour: Supabase blocks direct SQL deletes on storage.objects,
    // so SupabaseDataStore.deleteAllData() removes photo objects before calling
    // delete_my_account(). This test pins that contract.
    const { rows } = await asAdmin((q) =>
      q("select count(*)::int as n from storage.objects where name like $1", [`${C}/%`]),
    );
    expect(rows[0].n).toBe(1);
  });
});
