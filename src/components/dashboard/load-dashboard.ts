import type { DataStore } from "@/lib/data/store";
import { loadCoachContext, localIsoDate, type CoachContextData } from "@/lib/domain/coach/context";
import type { DailyLog, Profile, UserSupplement } from "@/lib/types";

export interface DashboardData {
  /** Context without profile-derived fields; those come from the live profile. */
  context: Omit<CoachContextData, "profile" | "targets">;
  supplements: UserSupplement[];
  todayLog: DailyLog;
  /** The moment the data was loaded; the dashboard's notion of "now". */
  loadedAt: Date;
}

/** One parallel read of everything the dashboard shows. */
export async function loadDashboard(store: DataStore, profile: Profile): Promise<DashboardData> {
  const loadedAt = new Date();
  const today = localIsoDate(loadedAt);
  const [context, supplements, todayLog] = await Promise.all([
    loadCoachContext(store, profile, loadedAt),
    store.listSupplements(),
    store.getDailyLog(today),
  ]);
  const { profile: _profile, targets: _targets, ...rest } = context;
  void _profile;
  void _targets;
  return { context: rest, supplements, todayLog, loadedAt };
}
