-- Explicit table privileges.
--
-- Supabase used to grant select/insert/update/delete on every new table in
-- `public` to anon, authenticated and service_role, with row-level security
-- as the only gate. Since mid-2026 new projects (and, from 2026-10-30, new
-- tables in every project) get no automatic grants: a table is reachable
-- through the Data API only after an explicit `grant`. Without these grants
-- every query from the app fails with "permission denied" before RLS runs.
--
-- RLS policies (migration 1) still decide which rows each user can touch.
-- anon gets nothing: the app has no public data.

grant usage on schema public to authenticated, service_role;

-- Owner tables: full CRUD for signed-in users, limited to their rows by RLS.
grant select, insert, update, delete on
  public.profiles,
  public.programs,
  public.workout_sessions,
  public.workout_sets,
  public.body_metrics,
  public.progress_photos,
  public.saved_meals,
  public.food_entries,
  public.user_supplements,
  public.daily_logs,
  public.recovery_checkins
to authenticated;

-- AI usage ledger: users may only read their own rows (RLS); writes are server-only.
grant select on public.ai_usage to authenticated;
-- AI cache: service role only (no grant to authenticated).

-- The server's service-role/secret key bypasses RLS but still needs privileges.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Rollback: supabase/rollbacks/20261226000005_explicit_grants.down.sql (not applied by `supabase db push`).
