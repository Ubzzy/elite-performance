-- Rollback for 20261227000006_widen_set_value.sql
--
-- Puts the 0–100 limit back. Added NOT VALID so the rollback can't fail on sets
-- already saved above 100 while the wider limit was in place: those rows stay
-- as they are, and new or edited sets must be 0–100 again. Lower the app's
-- SET_VALUE_MAX back to 100 before running this.

alter table public.workout_sets drop constraint if exists workout_sets_reps_check;
alter table public.workout_sets
  add constraint workout_sets_reps_check check (reps is null or reps between 0 and 100) not valid;
