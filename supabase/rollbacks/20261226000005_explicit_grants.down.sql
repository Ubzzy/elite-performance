-- Rollback for 20261226000005_explicit_grants.sql
--
-- Removes the explicit grants. On a project without Supabase's old automatic
-- grants this makes every app table unreachable through the Data API.

revoke select, insert, update, delete on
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
from authenticated;
revoke select on public.ai_usage from authenticated;
