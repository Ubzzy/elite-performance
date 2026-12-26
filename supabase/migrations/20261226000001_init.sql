-- =============================================================================
-- ELITE PERFORMANCE — initial schema
--
-- Every user-owned table carries `user_id` referencing auth.users with
-- ON DELETE CASCADE, so deleting the auth user removes all of their data.
-- Row-level security is enabled on every table; the policies below are the
-- authorization layer (the UI hiding things is not).
--
-- Conventions
--   * snake_case columns that map 1:1 to the camelCase types in src/lib/types.ts
--   * metric units only (kg, cm, ml)
--   * client-generated UUID primary keys (defaults exist for server inserts),
--     so every write can be an idempotent upsert
--   * `(select auth.uid())` instead of `auth.uid()` in policies so Postgres
--     evaluates it once per statement instead of once per row
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------

create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  display_name        text check (display_name is null or char_length(display_name) <= 80),
  age                 smallint check (age is null or age between 13 and 100),
  sex                 text not null default 'unspecified'
                        check (sex in ('male', 'female', 'unspecified')),
  height_cm           numeric(5, 1) check (height_cm is null or height_cm between 100 and 250),
  weight_kg           numeric(5, 2) check (weight_kg is null or weight_kg between 25 and 350),
  body_fat_pct        numeric(4, 1) check (body_fat_pct is null or body_fat_pct between 2 and 70),
  experience          text not null default 'beginner'
                        check (experience in ('beginner', 'intermediate', 'advanced')),
  goal                text not null default 'recomposition'
                        check (goal in ('fat_loss', 'muscle_gain', 'recomposition', 'performance')),
  training_days       smallint[] not null default '{1,3,5}'
                        check (training_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  session_minutes     smallint not null default 60 check (session_minutes between 15 and 180),
  equipment           text[] not null default '{}'
                        check (equipment <@ array['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight',
                                                  'pullup_bar', 'bench', 'kettlebell', 'bands']::text[]),
  limitations         text[] not null default '{}'
                        check (limitations <@ array['avoid_overhead_pressing', 'avoid_heavy_spinal_loading',
                                                    'avoid_deep_knee_flexion', 'avoid_jumping',
                                                    'wrist_sensitive', 'shoulder_sensitive']::text[]),
  limitation_notes    text check (limitation_notes is null or char_length(limitation_notes) <= 500),
  diet_preferences    text[] not null default '{}'
                        check (diet_preferences <@ array['omnivore', 'vegetarian', 'vegan', 'pescatarian',
                                                         'halal', 'dairy_free', 'gluten_free']::text[]),
  allergies           text[] not null default '{}'
                        check (allergies <@ array['nuts', 'peanuts', 'dairy', 'eggs', 'gluten', 'soy',
                                                  'fish', 'shellfish']::text[]),
  activity_level      text not null default 'moderate'
                        check (activity_level in ('sedentary', 'light', 'moderate', 'very_active')),
  typical_sleep_hours numeric(3, 1) check (typical_sleep_hours is null or typical_sleep_hours between 0 and 24),
  units               text not null default 'metric' check (units in ('metric', 'imperial')),
  nutrition_enabled   boolean not null default true,
  nutrition_overrides jsonb not null default '{}'::jsonb
                        check (jsonb_typeof(nutrition_overrides) = 'object'),
  hidden_modules      text[] not null default '{}'
                        check (hidden_modules <@ array['today_workout', 'readiness', 'nutrition',
                                                       'hydration_supplements', 'strength', 'trend',
                                                       'insight']::text[]),
  ai_consent          boolean not null default false,
  onboarding_complete boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on table public.profiles is 'One row per user: onboarding answers and preferences.';
comment on column public.profiles.ai_consent is 'Explicit opt-in to send summarized data to a third-party AI provider.';

-- -----------------------------------------------------------------------------
-- programs (generated training plans; at most one active per user)
-- -----------------------------------------------------------------------------

create table public.programs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  plan       jsonb not null check (jsonb_typeof(plan) = 'object'),
  is_active  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- target for same-owner composite foreign keys
  unique (id, user_id)
);

create unique index programs_one_active_per_user on public.programs (user_id) where is_active;
create index programs_user_created_idx on public.programs (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- workout_sessions / workout_sets
-- -----------------------------------------------------------------------------

create table public.workout_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  program_id   uuid,
  day_key      text check (day_key is null or char_length(day_key) <= 64),
  title        text not null check (char_length(title) between 1 and 120),
  started_at   timestamptz not null default now(),
  completed_at timestamptz,
  notes        text check (notes is null or char_length(notes) <= 2000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, user_id),
  check (completed_at is null or completed_at >= started_at),
  -- a session can only point at a program owned by the same user
  foreign key (program_id, user_id) references public.programs (id, user_id)
    on delete set null (program_id)
);

create index workout_sessions_user_started_idx on public.workout_sessions (user_id, started_at desc);
create index workout_sessions_program_idx on public.workout_sessions (program_id) where program_id is not null;

create table public.workout_sets (
  id               uuid primary key default gen_random_uuid(),
  session_id       uuid not null,
  user_id          uuid not null references auth.users (id) on delete cascade,
  exercise_id      text not null check (char_length(exercise_id) between 1 and 100),
  exercise_order   smallint not null default 0 check (exercise_order between 0 and 100),
  set_number       smallint not null check (set_number between 1 and 50),
  weight_kg        numeric(6, 2) check (weight_kg is null or weight_kg between 0 and 1000),
  reps             smallint check (reps is null or reps between 0 and 100),
  rir              numeric(3, 1) check (rir is null or rir between 0 and 10),
  completed        boolean not null default false,
  is_warmup        boolean not null default false,
  substituted_from text check (substituted_from is null or char_length(substituted_from) <= 100),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- a set can only belong to a session owned by the same user; deleting the
  -- session deletes its sets
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id)
    on delete cascade
);

create index workout_sets_session_idx on public.workout_sets (session_id, exercise_order, set_number);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, exercise_id);

-- -----------------------------------------------------------------------------
-- body_metrics / progress_photos
-- -----------------------------------------------------------------------------

create table public.body_metrics (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  measured_on  date not null,
  weight_kg    numeric(5, 2) check (weight_kg is null or weight_kg between 20 and 400),
  waist_cm     numeric(5, 1) check (waist_cm is null or waist_cm between 20 and 300),
  chest_cm     numeric(5, 1) check (chest_cm is null or chest_cm between 20 and 300),
  shoulders_cm numeric(5, 1) check (shoulders_cm is null or shoulders_cm between 20 and 300),
  arm_cm       numeric(5, 1) check (arm_cm is null or arm_cm between 5 and 100),
  forearm_cm   numeric(5, 1) check (forearm_cm is null or forearm_cm between 5 and 100),
  thigh_cm     numeric(5, 1) check (thigh_cm is null or thigh_cm between 10 and 150),
  calf_cm      numeric(5, 1) check (calf_cm is null or calf_cm between 10 and 100),
  body_fat_pct numeric(4, 1) check (body_fat_pct is null or body_fat_pct between 2 and 70),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, measured_on)
);
-- the unique constraint's index (user_id, measured_on) serves "metrics by user & date"

create table public.progress_photos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique
                 check (char_length(storage_path) <= 300 and position('..' in storage_path) = 0),
  taken_on     date not null,
  pose         text not null default 'front' check (pose in ('front', 'side', 'back', 'other')),
  note         text check (note is null or char_length(note) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- the object must live in the owner's folder of the private bucket
  check (storage_path like user_id::text || '/%')
);

create index progress_photos_user_taken_idx on public.progress_photos (user_id, taken_on desc);

-- -----------------------------------------------------------------------------
-- nutrition: saved_meals / food_entries
-- -----------------------------------------------------------------------------

create table public.saved_meals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  calories   numeric(7, 1) not null default 0 check (calories between 0 and 20000),
  protein_g  numeric(6, 1) not null default 0 check (protein_g between 0 and 2000),
  carbs_g    numeric(6, 1) not null default 0 check (carbs_g between 0 and 2000),
  fat_g      numeric(6, 1) not null default 0 check (fat_g between 0 and 2000),
  fiber_g    numeric(6, 1) not null default 0 check (fiber_g between 0 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index saved_meals_user_idx on public.saved_meals (user_id, name);

create table public.food_entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  eaten_on      date not null,
  meal          text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  name          text not null check (char_length(name) between 1 and 120),
  saved_meal_id uuid,
  calories      numeric(7, 1) not null default 0 check (calories between 0 and 20000),
  protein_g     numeric(6, 1) not null default 0 check (protein_g between 0 and 2000),
  carbs_g       numeric(6, 1) not null default 0 check (carbs_g between 0 and 2000),
  fat_g         numeric(6, 1) not null default 0 check (fat_g between 0 and 2000),
  fiber_g       numeric(6, 1) not null default 0 check (fiber_g between 0 and 2000),
  is_estimate   boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (saved_meal_id, user_id) references public.saved_meals (id, user_id)
    on delete set null (saved_meal_id)
);

create index food_entries_user_eaten_idx on public.food_entries (user_id, eaten_on);
create index food_entries_saved_meal_idx on public.food_entries (saved_meal_id) where saved_meal_id is not null;

-- -----------------------------------------------------------------------------
-- supplements / daily logs / recovery
-- -----------------------------------------------------------------------------

create table public.user_supplements (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('protein', 'creatine', 'electrolytes', 'other')),
  name       text not null check (char_length(name) between 1 and 80),
  dose       text not null default '' check (char_length(dose) <= 80),
  reminder   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_supplements_user_idx on public.user_supplements (user_id);

create table public.daily_logs (
  user_id           uuid not null references auth.users (id) on delete cascade,
  log_date          date not null,
  water_ml          integer not null default 0 check (water_ml between 0 and 20000),
  -- ids of user_supplements taken that day (text so history survives deletes)
  supplements_taken text[] not null default '{}'
                      check (cardinality(supplements_taken) <= 50),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  primary key (user_id, log_date)
);

create table public.recovery_checkins (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  checkin_date  date not null,
  sleep_hours   numeric(3, 1) check (sleep_hours is null or sleep_hours between 0 and 24),
  sleep_quality smallint not null check (sleep_quality between 1 and 5),
  energy        smallint not null check (energy between 1 and 5),
  soreness      smallint not null check (soreness between 1 and 5),
  stress        smallint not null check (stress between 1 and 5),
  pain_flag     boolean not null default false,
  note          text check (note is null or char_length(note) <= 500),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, checkin_date)
);

-- -----------------------------------------------------------------------------
-- AI usage ledger and response cache (written by the server with the
-- service-role key; users may read their own usage but never write it)
-- -----------------------------------------------------------------------------

create table public.ai_usage (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  created_at    timestamptz not null default now(),
  provider      text not null check (char_length(provider) between 1 and 40),
  model         text not null check (char_length(model) between 1 and 100),
  input_tokens  integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  est_cost_usd  numeric(10, 6) not null default 0 check (est_cost_usd >= 0),
  cached        boolean not null default false,
  kind          text not null default 'chat' check (char_length(kind) between 1 and 40)
);

create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);
create index ai_usage_created_idx on public.ai_usage (created_at);

create table public.ai_cache (
  cache_key  text primary key check (char_length(cache_key) between 1 and 200),
  user_id    uuid not null references auth.users (id) on delete cascade,
  response   text not null,
  model      text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create index ai_cache_user_idx on public.ai_cache (user_id);
create index ai_cache_expires_idx on public.ai_cache (expires_at);

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'programs', 'workout_sessions', 'workout_sets', 'body_metrics',
    'progress_photos', 'saved_meals', 'food_entries', 'user_supplements',
    'daily_logs', 'recovery_checkins'
  ] loop
    execute format(
      'create trigger set_updated_at before insert or update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Row-level security
-- -----------------------------------------------------------------------------

alter table public.profiles          enable row level security;
alter table public.programs          enable row level security;
alter table public.workout_sessions  enable row level security;
alter table public.workout_sets      enable row level security;
alter table public.body_metrics      enable row level security;
alter table public.progress_photos   enable row level security;
alter table public.saved_meals       enable row level security;
alter table public.food_entries      enable row level security;
alter table public.user_supplements  enable row level security;
alter table public.daily_logs        enable row level security;
alter table public.recovery_checkins enable row level security;
alter table public.ai_usage          enable row level security;
alter table public.ai_cache          enable row level security;

-- profiles: keyed by id
create policy profiles_select_own on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy profiles_delete_own on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

-- generic owner policies for tables keyed by user_id
do $$
declare
  t text;
begin
  foreach t in array array[
    'programs', 'workout_sessions', 'body_metrics', 'progress_photos', 'saved_meals',
    'food_entries', 'user_supplements', 'daily_logs', 'recovery_checkins'
  ] loop
    execute format(
      'create policy %1$s_select_own on public.%1$I for select to authenticated
         using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy %1$s_insert_own on public.%1$I for insert to authenticated
         with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy %1$s_update_own on public.%1$I for update to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy %1$s_delete_own on public.%1$I for delete to authenticated
         using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;

-- workout_sets: owner check plus "the parent session is mine" on writes.
-- (The composite foreign key enforces the same rule for every role.)
create policy workout_sets_select_own on public.workout_sets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy workout_sets_insert_own on public.workout_sets
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.workout_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
  );
create policy workout_sets_update_own on public.workout_sets
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.workout_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
  );
create policy workout_sets_delete_own on public.workout_sets
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ai_usage: read-only for the owner (so usage caps cannot be reset from the client)
create policy ai_usage_select_own on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);

-- ai_cache: intentionally no policies — service role only.

-- -----------------------------------------------------------------------------
-- Privileges. Supabase grants table privileges to anon/authenticated by
-- default and relies on RLS as the gate; we additionally strip everything
-- from anon (this app has no public data) and narrow the AI tables.
-- -----------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

revoke insert, update, delete, truncate, references, trigger on public.ai_usage from authenticated;
grant select on public.ai_usage to authenticated;
revoke all on public.ai_cache from authenticated;

grant all on all tables in schema public to service_role;

-- -----------------------------------------------------------------------------
-- New-user trigger: create a default profile row
-- -----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name',
                         new.raw_user_meta_data ->> 'full_name',
                         new.raw_user_meta_data ->> 'name'), 80), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- activate_program(plan): atomically deactivate the current program and
-- insert a new active one. SECURITY INVOKER, so RLS still applies.
-- -----------------------------------------------------------------------------

create or replace function public.activate_program(p_plan jsonb)
returns public.programs
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.programs;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  -- serialize concurrent activations for the same user
  perform pg_advisory_xact_lock(hashtextextended('activate_program:' || v_uid::text, 0));

  update public.programs set is_active = false
   where user_id = v_uid and is_active;

  insert into public.programs (user_id, plan, is_active)
  values (v_uid, p_plan, true)
  returning * into v_row;

  return v_row;
end;
$$;

-- -----------------------------------------------------------------------------
-- delete_my_account(): removes the caller's auth user; every table cascades.
-- Storage objects must be removed through the Storage API first (the client
-- does this), because Supabase blocks direct SQL deletes on storage.objects.
-- -----------------------------------------------------------------------------

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

-- Function privileges: Postgres grants EXECUTE to PUBLIC by default.
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.activate_program(jsonb) from public, anon;
grant execute on function public.activate_program(jsonb) to authenticated;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Rollback: supabase/rollbacks/20261226000001_init.down.sql (not applied by `supabase db push`).
