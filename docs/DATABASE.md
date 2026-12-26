# Database

The schema lives in four plain-SQL migrations, applied in filename order:

| File                                                                | Contents                                                                                                                                                                                                           |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `supabase/migrations/20261226000001_init.sql`                       | Tables, constraints, indexes, `updated_at` triggers, RLS policies, grants, `handle_new_user`, `activate_program`, `delete_my_account`                                                                              |
| `supabase/migrations/20261226000002_storage.sql`                    | Private `progress-photos` bucket and its policies on `storage.objects`                                                                                                                                             |
| `supabase/migrations/20261226000003_dashboard_order.sql`            | `profiles.dashboard_order`; `hidden_modules` constraint widened for the `muscle_map` and `weekly_summary` modules                                                                                                  |
| `supabase/migrations/20261226000004_profile_program_extensions.sql` | New goals; `profiles.priority_muscles`; `programs.paused_at` and `customized`; `workout_sessions.exercise_notes`; `body_metrics.hips_cm`; `food_entries.source`, `food_ref`, `portion_grams`; new supplement kinds |

Migrations 3 and 4 only add columns with defaults (or nullable columns) and replace check constraints, so existing rows stay valid. They add no tables and no policies: the existing row policies already cover the new columns.

Each migration has a rollback script in `supabase/rollbacks/` (`<migration>.down.sql`), kept out of `migrations/` so `supabase db push` never runs it; [supabase/README.md](../supabase/README.md) lists what each one removes.

Migrations 1–5 were applied to the hosted Supabase project (Postgres 17) on 2026-12-26, and a SQL check there, in rolled-back transactions, confirmed sign-up profile creation, cross-user isolation, the forged `user_id` and `anon` blocks, and `delete_my_account`. In CI they are tested on PostgreSQL 16 with a stub (below).

Conventions: snake_case columns that map 1:1 to the camelCase types in `src/lib/types.ts` (mapping code in `src/lib/data/mappers.ts`); metric units only (kg, cm, ml); UUID primary keys that the client generates (with database defaults for server inserts), so every write can be an idempotent upsert.

## ER diagram

`auth.users` is Supabase's table (in tests, a stub). Every application table references it with `ON DELETE CASCADE`. Column types in the diagram use `_array` for Postgres arrays.

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id (cascade)"
  AUTH_USERS ||--o{ PROGRAMS : "user_id (cascade)"
  AUTH_USERS ||--o{ WORKOUT_SESSIONS : "user_id (cascade)"
  AUTH_USERS ||--o{ WORKOUT_SETS : "user_id (cascade)"
  AUTH_USERS ||--o{ BODY_METRICS : "user_id (cascade)"
  AUTH_USERS ||--o{ PROGRESS_PHOTOS : "user_id (cascade)"
  AUTH_USERS ||--o{ SAVED_MEALS : "user_id (cascade)"
  AUTH_USERS ||--o{ FOOD_ENTRIES : "user_id (cascade)"
  AUTH_USERS ||--o{ USER_SUPPLEMENTS : "user_id (cascade)"
  AUTH_USERS ||--o{ DAILY_LOGS : "user_id (cascade)"
  AUTH_USERS ||--o{ RECOVERY_CHECKINS : "user_id (cascade)"
  AUTH_USERS ||--o{ AI_USAGE : "user_id (cascade)"
  AUTH_USERS ||--o{ AI_CACHE : "user_id (cascade)"
  PROGRAMS |o--o{ WORKOUT_SESSIONS : "(program_id, user_id), set null"
  WORKOUT_SESSIONS ||--o{ WORKOUT_SETS : "(session_id, user_id), cascade"
  SAVED_MEALS |o--o{ FOOD_ENTRIES : "(saved_meal_id, user_id), set null"

  AUTH_USERS {
    uuid id PK
  }
  PROFILES {
    uuid id PK, FK
    text display_name
    smallint age
    text sex
    numeric height_cm
    numeric weight_kg
    numeric body_fat_pct
    text experience
    text goal
    smallint_array training_days
    smallint session_minutes
    text_array equipment
    text_array limitations
    text limitation_notes
    text_array diet_preferences
    text_array allergies
    text activity_level
    numeric typical_sleep_hours
    text units
    boolean nutrition_enabled
    jsonb nutrition_overrides
    text_array priority_muscles
    text_array hidden_modules
    text_array dashboard_order
    boolean ai_consent
    boolean onboarding_complete
  }
  PROGRAMS {
    uuid id PK
    uuid user_id FK
    jsonb plan
    boolean is_active
    timestamptz paused_at
    boolean customized
  }
  WORKOUT_SESSIONS {
    uuid id PK
    uuid user_id FK
    uuid program_id FK
    text day_key
    text title
    timestamptz started_at
    timestamptz completed_at
    text notes
    jsonb exercise_notes
  }
  WORKOUT_SETS {
    uuid id PK
    uuid session_id FK
    uuid user_id FK
    text exercise_id
    smallint exercise_order
    smallint set_number
    numeric weight_kg
    smallint reps
    numeric rir
    boolean completed
    boolean is_warmup
    text substituted_from
  }
  BODY_METRICS {
    uuid id PK
    uuid user_id FK
    date measured_on UK
    numeric weight_kg
    numeric waist_cm
    numeric hips_cm
    numeric body_fat_pct
  }
  PROGRESS_PHOTOS {
    uuid id PK
    uuid user_id FK
    text storage_path UK
    date taken_on
    text pose
    text note
  }
  SAVED_MEALS {
    uuid id PK
    uuid user_id FK
    text name
    numeric calories
    numeric protein_g
  }
  FOOD_ENTRIES {
    uuid id PK
    uuid user_id FK
    date eaten_on
    text meal
    text name
    uuid saved_meal_id FK
    numeric calories
    boolean is_estimate
    text source
    text food_ref
    numeric portion_grams
  }
  USER_SUPPLEMENTS {
    uuid id PK
    uuid user_id FK
    text kind
    text name
    text dose
    boolean reminder
  }
  DAILY_LOGS {
    uuid user_id PK, FK
    date log_date PK
    integer water_ml
    text_array supplements_taken
  }
  RECOVERY_CHECKINS {
    uuid id PK
    uuid user_id FK
    date checkin_date UK
    numeric sleep_hours
    smallint sleep_quality
    smallint energy
    smallint soreness
    smallint stress
    boolean pain_flag
    text note
  }
  AI_USAGE {
    uuid id PK
    uuid user_id FK
    text provider
    text model
    integer input_tokens
    integer output_tokens
    numeric est_cost_usd
    boolean cached
    text kind
  }
  AI_CACHE {
    text cache_key PK
    uuid user_id FK
    text response
    text model
    timestamptz expires_at
  }
```

All tables except `ai_usage` and `ai_cache` also have `created_at` and `updated_at` (maintained by a `before insert or update` trigger calling `set_updated_at()`). `ai_usage` and `ai_cache` have `created_at` only. `body_metrics` also stores chest, shoulders, arm, forearm, thigh and calf circumferences; `saved_meals` and `food_entries` store calories, protein, carbs, fat and fibre.

## Tables

| Table               | Purpose                                                                                        | Key constraints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`          | Onboarding answers and preferences; one row per user, created by the `handle_new_user` trigger | PK `id` → `auth.users`. Enum checks (sex, experience, activity level, units; goal is one of `fat_loss`, `muscle_gain`, `recomposition`, `strength`, `performance`, `general_fitness`). Arrays limited to known values with `<@` (training days 0–6, equipment, limitations, diet, allergies). `priority_muscles` ⊆ the 20 muscle-group ids, at most 4. `hidden_modules` and `dashboard_order` ⊆ the 9 dashboard module ids; an empty `dashboard_order` means the default order. Ranges: age 13–100, height 100–250 cm, weight 25–350 kg, body fat 2–70 %, session 15–180 min. `ai_consent` defaults to false. `nutrition_overrides` must be a JSON object |
| `programs`          | Generated or hand-edited training plans (`plan` jsonb)                                         | `plan` must be a JSON object. Partial unique index: at most one `is_active` row per user. `unique (id, user_id)` as the target for same-owner foreign keys. `paused_at` (nullable) is set while the user has paused the program; `customized` (default false) becomes true once the plan is edited                                                                                                                                                                                                                                                                                                                                                        |
| `workout_sessions`  | One row per workout                                                                            | Title 1–120 chars, notes ≤ 2000. `completed_at >= started_at`. `exercise_notes` is a JSON object keyed by exercise id (default `{}`, at most 16 KiB). Composite FK `(program_id, user_id)` → `programs(id, user_id)` so a session can only reference the same user's program; `ON DELETE SET NULL (program_id)`                                                                                                                                                                                                                                                                                                                                           |
| `workout_sets`      | Logged sets                                                                                    | Composite FK `(session_id, user_id)` → `workout_sessions(id, user_id)`, `ON DELETE CASCADE`. Set number 1–50, reps 0–100, weight 0–1000 kg, RIR 0–10, exercise order 0–100                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `body_metrics`      | Body weight, circumferences (including `hips_cm`, 40–250), optional body-fat estimate          | `unique (user_id, measured_on)` (one row per day; upsert key). Ranges per measurement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `progress_photos`   | Photo metadata; the image is in Storage                                                        | `storage_path` unique, ≤ 300 chars, no `..`, and must start with `{user_id}/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `saved_meals`       | Reusable meals                                                                                 | Macros ≥ 0 (calories ≤ 20 000). `unique (id, user_id)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `food_entries`      | Food log                                                                                       | Meal slot enum. Provenance: `source` is null or one of `database`, `label`, `estimate`, `user`; `food_ref` (≤ 64 chars, a dataset id such as `cnf:1234`) and `portion_grams` (0–5000) for database foods. Composite FK `(saved_meal_id, user_id)` → `saved_meals(id, user_id)`, `ON DELETE SET NULL (saved_meal_id)`, so deleting a meal keeps the entries' values                                                                                                                                                                                                                                                                                        |
| `user_supplements`  | Supplements the user tracks                                                                    | Kind enum (`protein`, `creatine`, `electrolytes`, `caffeine`, `vitamin_mineral`, `other`); name ≤ 80, dose ≤ 80                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `daily_logs`        | Water and supplements taken per day                                                            | PK `(user_id, log_date)`. Water 0–20 000 ml. `supplements_taken` is a text array (≤ 50) so history survives supplement deletes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `recovery_checkins` | Daily sleep, energy, soreness, stress, pain flag                                               | `unique (user_id, checkin_date)`. Ratings 1–5, sleep 0–24 h, note ≤ 500                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ai_usage`          | Ledger of AI calls: tokens, estimated cost, cached flag                                        | Non-negative tokens and cost. Written only by the server (service role)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ai_cache`          | Cached AI replies with expiry                                                                  | PK `cache_key` (1–200 chars). `expires_at > created_at`. Service role only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

### Indexes

| Index                                                                                       | Serves                                   |
| ------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `programs_one_active_per_user` (unique, `user_id` where `is_active`)                        | One active program per user; fetching it |
| `programs_user_created_idx (user_id, created_at desc)`                                      | Program history                          |
| `workout_sessions_user_started_idx (user_id, started_at desc)`                              | Session lists and date ranges            |
| `workout_sessions_program_idx (program_id)` partial                                         | FK lookups                               |
| `workout_sets_session_idx (session_id, exercise_order, set_number)`                         | Loading a session's sets in order        |
| `workout_sets_user_exercise_idx (user_id, exercise_id)`                                     | Exercise history                         |
| `progress_photos_user_taken_idx (user_id, taken_on desc)`                                   | Photo gallery                            |
| `saved_meals_user_idx (user_id, name)`                                                      | Saved-meal list                          |
| `food_entries_user_eaten_idx (user_id, eaten_on)`                                           | Food log by date range                   |
| `food_entries_saved_meal_idx (saved_meal_id)` partial                                       | FK lookups                               |
| `user_supplements_user_idx (user_id)`                                                       | Supplement list                          |
| `ai_usage_user_created_idx (user_id, created_at desc)`, `ai_usage_created_idx (created_at)` | Per-user caps; global monthly spend      |
| `ai_cache_user_idx (user_id)`, `ai_cache_expires_idx (expires_at)`                          | Cache lookups; future expiry cleanup     |

The unique constraints on `body_metrics (user_id, measured_on)`, `recovery_checkins (user_id, checkin_date)` and the `daily_logs` primary key also serve as their lookup indexes.

## Row-level security model

- RLS is enabled on all 13 tables.
- **Owner policies** for `select`, `insert`, `update` and `delete`, granted to `authenticated` only, compare `(select auth.uid())` with `user_id` (`id` for `profiles`). Updates check both `using` and `with check`, so a row can't be reassigned to another user. Wrapping `auth.uid()` in a sub-select lets Postgres evaluate it once per statement.
- **`workout_sets`** insert and update policies also require that the parent session belongs to the caller. The composite foreign key enforces the same rule for every role, including the service role.
- **`anon`** has no privileges on any table (`revoke all on all tables in schema public from anon`). The app has no public data.
- **`ai_usage`**: `authenticated` may only `select` its own rows; insert, update and delete are revoked, so a user cannot reset their own caps.
- **`ai_cache`**: no policies and all privileges revoked from `authenticated`. Only the service role uses it.
- **`service_role`** is granted all table privileges and bypasses RLS. It is used only on the server (`src/lib/supabase/admin.ts`).

Supabase grants new `public` tables to `anon` by default, so any future table needs `enable row level security`, owner policies and `revoke all … from anon`.

## Functions

| Function                                          | Security                                      | Purpose                                                                                                                                                                                                   | Executable by                                                 |
| ------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `set_updated_at()`                                | invoker, `search_path = ''`                   | Trigger function that sets `updated_at = now()`                                                                                                                                                           | Trigger only (revoked from `public`, `anon`, `authenticated`) |
| `handle_new_user()`                               | **definer**, `search_path = ''`               | `after insert on auth.users` trigger: inserts a default `profiles` row, taking `display_name` from user metadata (`display_name`, `full_name` or `name`, truncated to 80 chars); `on conflict do nothing` | Trigger only                                                  |
| `activate_program(p_plan jsonb) returns programs` | **invoker** (RLS applies), `search_path = ''` | Raises if not signed in; takes a per-user advisory transaction lock; deactivates the current program and inserts the new active one in one transaction                                                    | `authenticated`                                               |
| `delete_my_account()`                             | **definer**, `search_path = ''`               | Raises if not signed in; deletes `auth.users` where `id = auth.uid()`, which cascades to every table                                                                                                      | `authenticated`                                               |

`delete_my_account()` does not delete Storage objects, because Supabase blocks direct SQL deletes on `storage.objects`. `SupabaseDataStore.deleteAllData()` first removes the user's photo objects through the Storage API (every path in `progress_photos`, plus any object found by listing the user's folder), then calls the function, then clears the local session.

## Storage

- Bucket `progress-photos`: `public = false`, `file_size_limit` 5 MB, allowed MIME types `image/jpeg`, `image/png`, `image/webp`.
- Object path: `{auth.uid()}/{uuid}.{ext}` (built in `SupabaseDataStore.uploadPhoto`, which also checks type and size before uploading).
- Policies on `storage.objects` for select, insert, update and delete (role `authenticated`): `bucket_id = 'progress-photos'` and `(storage.foldername(name))[1] = (select auth.uid())::text`. Users can only touch objects in their own top-level folder.
- Photos are displayed through signed URLs that expire after 600 seconds. If the metadata insert fails after an upload, the client removes the uploaded object.

## How the RLS tests work

`npm run test:db` (`scripts/test-db.sh`):

1. Without `DATABASE_URL`, it creates a throwaway PostgreSQL cluster in `./.pgtest` on a free port (as an unprivileged `pgtest` user when run as root) and deletes it on exit. With `DATABASE_URL` (CI uses a `postgres:16` service), it uses that database and refuses URLs that look like a Supabase project.
2. `tests/db/apply-sql.mjs` applies `tests/db/supabase-stub.sql` and then every migration in filename order, each in its own transaction.
3. Vitest runs `tests/db/rls.test.ts` (141 tests, all passing on 2026-12-26 against a local PostgreSQL 16 cluster). Each query under test runs in a transaction that does what PostgREST does for a signed-in request, and is rolled back:

```sql
begin;
select set_config('request.jwt.claim.sub', '<uid>', true),
       set_config('request.jwt.claims', '{"sub":"<uid>","role":"authenticated"}', true);
set local role authenticated;
-- query under test
rollback;
```

4. A rollback round trip: every script in `supabase/rollbacks/` runs in reverse filename order, then every migration is applied again. The command fails if any of them errors.

The suites cover schema bootstrap, cross-user isolation for every table, `anon` lockout, own-row CRUD and upserts, programs, check constraints (29 rejection cases), the columns and constraints added in migrations 3 and 4 (defaults on existing rows, accepted and rejected values), the AI tables, storage policies and `delete_my_account`.

**What the stub is.** `supabase-stub.sql` is not Supabase. It creates the `anon`, `authenticated` and `service_role` (`BYPASSRLS`) roles; a minimal `auth.users` table; `auth.uid()`, `auth.role()` and `auth.jwt()` reading the same request settings PostgREST sets; `storage.buckets`, `storage.objects` (RLS on) and `storage.foldername()` (same implementation as Supabase); and Supabase-style default grants on `public`, so the migrations' own revokes are actually exercised.

**Limits.**

- No PostgREST, GoTrue or Storage API: the tests check SQL-level authorization only, not HTTP behaviour, JWT signature checks, token expiry, or the Storage server's size and MIME enforcement.
- The real `auth.users` and `storage.objects` have more columns, triggers and internal functions; a migration that depends on them could pass here and fail on Supabase. The SQL check on the hosted project (above) covers part of this gap.
- Supabase blocks direct SQL deletes on `storage.objects`; the stub doesn't, so object deletes in these tests only check the policy.
- `SupabaseDataStore` (the supabase-js query code) is covered by unit tests with a fake client, not end to end against Supabase.
