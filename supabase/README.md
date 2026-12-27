# Supabase backend

The production schema for ELITE PERFORMANCE lives in `migrations/` as plain SQL.
It targets a Supabase project (PostgreSQL 15+, Supabase Auth, Supabase Storage).

| File                                                       | Contents                                                                                                                                                                                              |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `migrations/20261226000001_init.sql`                       | Tables, constraints, indexes, `updated_at` triggers, row-level security, new-user trigger, `activate_program()` and `delete_my_account()`                                                             |
| `migrations/20261226000002_storage.sql`                    | Private `progress-photos` bucket and its storage policies                                                                                                                                             |
| `migrations/20261226000003_dashboard_order.sql`            | `profiles.dashboard_order` and the muscle-map and weekly-summary dashboard modules                                                                                                                    |
| `migrations/20261226000005_explicit_grants.sql`            | Explicit table privileges for `authenticated` and `service_role`. New Supabase projects no longer grant them automatically                                                                            |
| `migrations/20261226000004_profile_program_extensions.sql` | Strength and general-fitness goals, priority muscles, program pause and customized flags, per-exercise session notes, hip measurement, food provenance, caffeine and vitamin/mineral supplement kinds |

## Applying the migrations

If the migrations were applied through the SQL editor or the dashboard, the
project's migration history uses its own timestamps, not these filenames, so
`supabase db push` would try to run every file again. In that case keep
applying new files by hand (in filename order), or first mark the existing
ones as applied with `supabase migration repair --status applied <version>`.

**Option A: SQL editor (no tooling).** Open your project → SQL Editor and run each
file in filename order. Run each one once.

**Option B: Supabase CLI.**

```bash
supabase link --project-ref <your-project-ref>
supabase db push          # applies supabase/migrations/* that have not run yet
```

Then put the project URL and keys in `.env.local` (see `.env.example`):

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`): used in the browser. They're safe
  to expose because RLS is the gate.
- `SUPABASE_SECRET_KEY` (or the legacy `SUPABASE_SERVICE_ROLE_KEY`): **server only.** It bypasses RLS. It's used only for the AI
  usage ledger/cache and to validate access tokens (`src/lib/supabase/admin.ts`).

Without these variables the app runs in demo mode (browser `localStorage`) and never contacts
Supabase.

## Rolling back

Each migration has a matching script in `rollbacks/` (`<migration>.down.sql`). They are
**not** in `migrations/`, so `supabase db push` never runs them. To undo migrations, run
the scripts in reverse filename order in the SQL editor, newest first, and remove the
matching rows from `supabase_migrations.schema_migrations` if you use the CLI.

- `...0006...down.sql` puts the 0–100 limit on `workout_sets.reps` back as NOT VALID, so sets
  already saved above 100 stay; lower the app's `SET_VALUE_MAX` first.
- `...0004...down.sql` and `...0003...down.sql` drop the columns those migrations added
  (data in them is lost) and map newer enum values back before the older checks return.
- `...0002...down.sql` removes the storage policies and bucket. Empty the bucket through
  the Storage API first; Supabase blocks SQL deletes on `storage.objects`.
- `...0001...down.sql` drops every app table and function. Only use it on a throwaway project.

`npm run test:db` checks the round trip: after the RLS tests it runs every rollback in
reverse order and then applies all migrations again.

## Tables

All values are metric (kg, cm, ml). Columns map 1:1 (snake_case ⇄ camelCase) to
`src/lib/types.ts`. The mapping code is in `src/lib/data/mappers.ts`.

| Table               | Holds                                                                                  | Key / notable constraints                                                                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`          | Onboarding answers and preferences, one row per user, created automatically on sign-up | PK `id` → `auth.users`; enum checks (sex, goal, experience, units, …); array checks for training days (0–6), equipment, limitations, diet, allergies, hidden modules; `ai_consent` defaults to false |
| `programs`          | Generated training plans (`plan` jsonb)                                                | Partial unique index: at most one `is_active` row per user                                                                                                                                           |
| `workout_sessions`  | One row per workout                                                                    | `completed_at >= started_at`; `program_id` must be the same user's program (composite FK)                                                                                                            |
| `workout_sets`      | Logged sets, client-generated UUID ids (idempotent upserts)                            | reps 0–1000 (0–100 before migration 0006; the column also holds seconds, minutes or metres), weight 0–1000 kg, RIR 0–10, set 1–50; `(session_id, user_id)` FK so a set can only belong to the owner's session; cascades on session delete                                             |
| `body_metrics`      | Weight and tape measurements, optional body-fat estimate                               | unique `(user_id, measured_on)`; body fat 2–70 %                                                                                                                                                     |
| `progress_photos`   | Photo metadata; the image is in Storage                                                | `storage_path` must start with `{user_id}/`                                                                                                                                                          |
| `saved_meals`       | Reusable meals                                                                         | macros ≥ 0                                                                                                                                                                                           |
| `food_entries`      | Food log                                                                               | macros ≥ 0 (calories ≤ 20 000); meal slot enum; optional link to the same user's saved meal (set null on delete)                                                                                     |
| `user_supplements`  | Supplements the user tracks                                                            | kind enum                                                                                                                                                                                            |
| `daily_logs`        | Water and supplements taken per day                                                    | PK `(user_id, log_date)`; water 0–20 000 ml                                                                                                                                                          |
| `recovery_checkins` | Daily sleep / energy / soreness / stress / pain flag                                   | unique `(user_id, checkin_date)`; ratings 1–5; sleep 0–24 h                                                                                                                                          |
| `ai_usage`          | Ledger of AI calls: tokens, estimated cost, cached flag                                | written by the server only                                                                                                                                                                           |
| `ai_cache`          | Cached AI responses with expiry                                                        | service role only                                                                                                                                                                                    |

Every table has `user_id → auth.users(id) ON DELETE CASCADE` (`profiles.id` for profiles),
so deleting the auth user removes all of that user's data.

### Functions

- `handle_new_user()`: trigger on `auth.users` insert that creates a default `profiles` row
  (`security definer`, empty `search_path`).
- `activate_program(p_plan jsonb) returns programs`: deactivates the current program and
  inserts the new one in one transaction. It's `security invoker`, so RLS still applies.
  Executable by `authenticated` only.
- `delete_my_account()`: deletes `auth.users` where `id = auth.uid()`, which cascades
  everywhere. It's `security definer` with an empty `search_path` and executable by
  `authenticated` only. It does **not** delete Storage objects, because Supabase blocks SQL
  deletes on `storage.objects`. `SupabaseDataStore.deleteAllData()` removes them through the
  Storage API first.

## Row-level security model

- RLS is **enabled on every table**. Hiding things in the UI is never treated as authorization.
- Policies apply to the `authenticated` role and compare `(select auth.uid())` with
  `user_id` (or `id` for `profiles`) for select, insert, update and delete. Wrapping
  `auth.uid()` in a sub-select lets Postgres evaluate it once per statement.
- `workout_sets` insert and update also check that the parent session belongs to the caller.
  The composite foreign key enforces the same rule for every role.
- `anon` has **no** table privileges (`revoke all … from anon`). The app has no public data.
- `ai_usage`: `authenticated` may only `SELECT` its own rows. Inserts, updates and deletes are
  revoked, so a user can't reset their own usage cap. The server writes with the service role.
- `ai_cache`: no policies and no grants for `authenticated`. Only the service role can use it.
- Storage: the bucket `progress-photos` is private (5 MB, JPEG/PNG/WebP). Policies on
  `storage.objects` allow select, insert, update and delete only when the bucket is
  `progress-photos` and the first path segment equals the caller's uid
  (`(storage.foldername(name))[1] = (select auth.uid())::text`). Photos are served through
  10-minute signed URLs.

Note for future migrations: Supabase's default privileges grant new `public` tables to
`anon` again. Every new table needs `enable row level security`, owner policies and
`revoke all on <table> from anon`.

## Tests

`npm run test:db` applies a small Supabase stand-in (`tests/db/supabase-stub.sql`) plus these
migrations to a throwaway local PostgreSQL. It then runs `tests/db/rls.test.ts`, which checks
cross-user isolation, anon access, constraints, cascades, the AI-table rules, storage policies
and account deletion. See `tests/db/README.md`.
