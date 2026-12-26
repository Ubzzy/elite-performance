-- Rollback for 20261226000004_profile_program_extensions.sql
--
-- DATA LOSS: drops priority muscles, program pause/customized flags, per-exercise
-- session notes, hip measurements and food provenance (source, food_ref,
-- portion_grams). Export or back up first.
-- Rows that use values added in migration 4 are mapped back before the older
-- checks return: goals strength/general_fitness become performance/recomposition,
-- supplement kinds caffeine/vitamin_mineral become other.

update public.user_supplements set kind = 'other' where kind in ('caffeine', 'vitamin_mineral');
alter table public.user_supplements drop constraint if exists user_supplements_kind_check;
alter table public.user_supplements add constraint user_supplements_kind_check
  check (kind in ('protein', 'creatine', 'electrolytes', 'other'));

alter table public.food_entries
  drop column if exists portion_grams,
  drop column if exists food_ref,
  drop column if exists source;

alter table public.body_metrics drop column if exists hips_cm;

alter table public.workout_sessions drop column if exists exercise_notes;

alter table public.programs drop column if exists customized;
alter table public.programs drop column if exists paused_at;

alter table public.profiles drop column if exists priority_muscles;

update public.profiles set goal = 'performance' where goal = 'strength';
update public.profiles set goal = 'recomposition' where goal = 'general_fitness';
alter table public.profiles drop constraint if exists profiles_goal_check;
alter table public.profiles add constraint profiles_goal_check
  check (goal in ('fat_loss', 'muscle_gain', 'recomposition', 'performance'));
