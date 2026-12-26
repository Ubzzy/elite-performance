-- Profile, program and logging extensions: more goals, priority muscles, program pause/customization,
-- per-exercise session notes, hip measurement, food provenance, more supplement kinds.

-- Goals
alter table public.profiles drop constraint if exists profiles_goal_check;
alter table public.profiles add constraint profiles_goal_check
  check (goal in ('fat_loss', 'muscle_gain', 'recomposition', 'strength', 'performance', 'general_fitness'));

-- Priority muscles (must be known muscle-group ids)
alter table public.profiles
  add column if not exists priority_muscles text[] not null default '{}'
    check (priority_muscles <@ array['chest', 'upper_chest', 'front_delts', 'side_delts', 'rear_delts',
      'lats', 'upper_back', 'traps', 'biceps', 'triceps', 'forearms', 'abs', 'obliques', 'lower_back',
      'quads', 'hamstrings', 'glutes', 'calves', 'abductors', 'adductors']::text[]
      and cardinality(priority_muscles) <= 4);

-- Programs: pause and customization flags
alter table public.programs add column if not exists paused_at timestamptz;
alter table public.programs add column if not exists customized boolean not null default false;

-- Sessions: per-exercise notes
alter table public.workout_sessions
  add column if not exists exercise_notes jsonb not null default '{}'::jsonb
    check (jsonb_typeof(exercise_notes) = 'object' and pg_column_size(exercise_notes) <= 16384);

-- Body metrics: hips
alter table public.body_metrics
  add column if not exists hips_cm numeric(5, 1) check (hips_cm is null or hips_cm between 40 and 250);

-- Food provenance
alter table public.food_entries
  add column if not exists source text check (source is null or source in ('database', 'label', 'estimate', 'user')),
  add column if not exists food_ref text check (food_ref is null or char_length(food_ref) <= 64),
  add column if not exists portion_grams numeric(7, 1) check (portion_grams is null or portion_grams between 0 and 5000);

-- Supplement kinds
alter table public.user_supplements drop constraint if exists user_supplements_kind_check;
alter table public.user_supplements add constraint user_supplements_kind_check
  check (kind in ('protein', 'creatine', 'electrolytes', 'caffeine', 'vitamin_mineral', 'other'));

-- Rollback: supabase/rollbacks/20261226000004_profile_program_extensions.down.sql (not applied by `supabase db push`).
