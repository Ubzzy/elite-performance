import { Skeleton } from "@/components/ui/skeleton";
import { DASHBOARD_MODULES, type DashboardModule } from "@/lib/types";
import { cn } from "@/lib/utils";

import { DASHBOARD_GRID, moduleSpans } from "./layout";

/** Approximate final heights per module so the page doesn't jump when data arrives. */
const HEIGHT: Record<DashboardModule, string> = {
  today_workout: "h-[30rem] sm:h-96 lg:h-[22rem]",
  readiness: "h-80 lg:h-[22rem]",
  weekly_summary: "h-[42rem] lg:h-[25rem]",
  muscle_map: "h-96",
  nutrition: "h-80",
  hydration_supplements: "h-80",
  strength: "h-72",
  trend: "h-64",
  insight: "h-72",
};

/**
 * Loading placeholder in the same grid and order as the real dashboard (the
 * visible modules are known from the profile before the data loads).
 */
export function DashboardSkeleton({ modules = DASHBOARD_MODULES }: { modules?: readonly DashboardModule[] }) {
  const spans = moduleSpans(modules);
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        Loading your dashboard…
      </span>
      <div className={DASHBOARD_GRID}>
        {modules.map((m) => (
          <div key={m} className={cn("min-w-0", spans.get(m))}>
            <div
              className={cn(
                "flex flex-col gap-4 rounded-xl border border-transparent bg-surface p-5",
                HEIGHT[m],
              )}
            >
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-8" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="flex-1" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
