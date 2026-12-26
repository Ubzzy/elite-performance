-- Dashboard customization: user-chosen module order.
-- Modules not listed keep their default position, so the empty default means
-- "use the app's default order".
alter table public.profiles
  add column if not exists dashboard_order text[] not null default '{}'
    check (dashboard_order <@ array['today_workout', 'readiness', 'nutrition',
      'hydration_supplements', 'strength', 'trend', 'insight', 'muscle_map', 'weekly_summary']::text[]);

-- New modules introduced with the visual redesign.
alter table public.profiles drop constraint if exists profiles_hidden_modules_check;
alter table public.profiles
  add constraint profiles_hidden_modules_check
    check (hidden_modules <@ array['today_workout', 'readiness', 'nutrition',
      'hydration_supplements', 'strength', 'trend', 'insight', 'muscle_map', 'weekly_summary']::text[]);

-- Rollback: supabase/rollbacks/20261226000003_dashboard_order.down.sql (not applied by `supabase db push`).
