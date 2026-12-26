# Database integration tests

These tests run the real migrations in `supabase/migrations/` against a real PostgreSQL server.
They check that row-level security, constraints and cascades behave as intended.

```bash
npm run test:db
```

## What the script does (`scripts/test-db.sh`)

**Local (no `DATABASE_URL`).**

1. Finds the PostgreSQL server binaries (`PG_BIN`, `initdb` on `PATH`, or
   `/usr/lib/postgresql/*/bin`).
2. Creates a throwaway cluster in `./.pgtest` (gitignored). When run as root, the server runs as
   an unprivileged `pgtest` OS user, because Postgres refuses to run as root.
3. Starts the cluster on a free port, bound to 127.0.0.1 with trust auth.
4. Applies `tests/db/supabase-stub.sql`, then every migration in filename order
   (`tests/db/apply-sql.mjs`, so no `psql` is needed).
5. Runs `vitest run -c vitest.db.config.ts`.
6. Stops the cluster and deletes `./.pgtest` on exit, including on failure.

**CI (`DATABASE_URL` set).** For example, a GitHub Actions `postgres` service:

```yaml
services:
  postgres:
    image: postgres:16
    env: { POSTGRES_PASSWORD: postgres }
    ports: ["5432:5432"]
    options: --health-cmd pg_isready --health-interval 5s --health-retries 10
steps:
  - run: npm ci
  - run: npm run test:db
    env:
      DATABASE_URL: postgresql://postgres:postgres@localhost:5432/postgres
```

In this mode the script skips cluster creation. It applies the stub and migrations to that
database, then runs the tests. **The database must be empty and disposable.** The script refuses
URLs that look like a Supabase project.

## How a request is simulated

Each test query runs inside a transaction that does what PostgREST does for a signed-in request:

```sql
begin;
select set_config('request.jwt.claim.sub', '<uid>', true),
       set_config('request.jwt.claims', '{"sub":"<uid>","role":"authenticated"}', true);
set local role authenticated;
-- query under test
rollback;
```

Tests roll back by default, so they don't affect each other. Seed data is committed in
`beforeAll` with random user ids and removed in `afterAll`.

## What is covered (`rls.test.ts`)

- RLS is enabled on every public table, and `anon` has no privileges on any of them.
- The new-user trigger creates a default profile.
- For each user table: user A sees only A's rows and can't select, update, delete or reassign
  B's rows. A also can't insert rows with `user_id = B`.
- Sets can't be added to, moved into, or upserted over another user's session or set. Sessions
  and food entries can't reference another user's program or saved meal. Photo rows must point
  into the owner's storage folder.
- `anon` can't read or write any table, call the account functions, or upload objects.
- Users can insert, read, update and delete their own rows. Upserts on natural keys work, and
  `updated_at` is maintained.
- Session delete cascades to its sets. Saved-meal delete clears the link from food entries.
- Only one active program per user, through `activate_program()` and the partial unique index.
- Check constraints reject out-of-range or unknown values (29 cases).
- `ai_usage` is read-only for its owner, `ai_cache` is unreadable, and the service role can use
  both.
- Storage policies: private 5 MB image bucket. Uploads only into `{own uid}/…`, and no reading,
  updating, moving or deleting other users' objects.
- `delete_my_account()` removes the caller's auth user and all their rows, leaves other users
  untouched, and requires a signed-in user.

## What is stubbed, and the limits of this approach

`supabase-stub.sql` is a **test stub, not Supabase**. It recreates only:

- the roles `anon`, `authenticated` and `service_role` (with `BYPASSRLS`)
- `auth.users` (id, email, raw_user_meta_data, created_at) and `auth.uid()` / `auth.role()` /
  `auth.jwt()`, which read the same request settings PostgREST sets
- `storage.buckets`, `storage.objects` (RLS on) and `storage.foldername()` (same implementation
  as Supabase)
- Supabase-style default grants on `public`

Limits:

- **No PostgREST, GoTrue or Storage API.** The tests exercise SQL-level authorization, which is
  what those services rely on. They don't test HTTP behaviour, JWT signature checks, token
  expiry, or the Storage API's own checks (bucket size and MIME limits are configuration that
  the Storage server enforces, not SQL).
- The real `auth.users` and `storage.objects` have many more columns, triggers and internal
  functions. A migration that depends on those would pass here and could still fail on Supabase.
- Supabase blocks direct SQL deletes on `storage.objects`. The stub doesn't, so SQL deletes of
  objects in these tests only check the RLS policy.
- `SupabaseDataStore` itself (the supabase-js query code) is covered by unit tests with a fake
  client (`src/lib/data/supabase-store.test.ts`), not end to end. A smoke test against a real
  Supabase project (or `supabase start` with Docker) is still recommended before release.
