-- Rollback for 20261226000003_dashboard_order.sql
--
-- DATA LOSS: drops each user's saved dashboard order. Hidden modules that only
-- exist since this migration (muscle_map, weekly_summary) are removed from
-- hidden_modules so the original check can return.

alter table public.profiles drop column if exists dashboard_order;

update public.profiles
  set hidden_modules = array_remove(array_remove(hidden_modules, 'muscle_map'), 'weekly_summary')
  where hidden_modules && array['muscle_map', 'weekly_summary']::text[];
alter table public.profiles drop constraint if exists profiles_hidden_modules_check;
alter table public.profiles
  add constraint profiles_hidden_modules_check
    check (hidden_modules <@ array['today_workout', 'readiness', 'nutrition',
      'hydration_supplements', 'strength', 'trend', 'insight']::text[]);
