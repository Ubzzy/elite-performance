-- Rollback for 20261226000001_init.sql
--
-- DESTROYS ALL APP DATA: drops every app table, function and the sign-up
-- trigger. Auth users stay. Only for tearing down a test or throwaway project.
-- Run the later rollbacks (in reverse filename order) first.

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop function if exists public.delete_my_account();
drop function if exists public.activate_program(jsonb);

drop table if exists public.ai_cache;
drop table if exists public.ai_usage;
drop table if exists public.recovery_checkins;
drop table if exists public.daily_logs;
drop table if exists public.user_supplements;
drop table if exists public.food_entries;
drop table if exists public.saved_meals;
drop table if exists public.progress_photos;
drop table if exists public.body_metrics;
drop table if exists public.workout_sets;
drop table if exists public.workout_sessions;
drop table if exists public.programs;
drop table if exists public.profiles;

drop function if exists public.set_updated_at();
