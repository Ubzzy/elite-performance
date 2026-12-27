-- Lets one set store up to 1000 in workout_sets.reps (was 100).
--
-- The column holds what each exercise counts: reps, seconds held, minutes or
-- metres. 100 is fine for reps but cuts off a 2-minute plank, a 40-minute walk
-- or a 200 m carry. After this is applied, the app's SET_VALUE_MAX
-- (src/lib/domain/training/measures.ts) can be raised to match.
--
-- Safe on existing data: every stored value is already within 0–100.

alter table public.workout_sets drop constraint if exists workout_sets_reps_check;
alter table public.workout_sets
  add constraint workout_sets_reps_check check (reps is null or reps between 0 and 1000);
