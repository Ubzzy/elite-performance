import { CalendarRange, ChevronRight, Dumbbell } from "lucide-react";
import Link from "next/link";

import { WeekStrip } from "@/components/review/week-strip";
import { buttonVariants } from "@/components/ui/button";
import type { WeekSnapshot } from "@/lib/domain/coach/week";
import { cn } from "@/lib/utils";

import { plural } from "./format";
import { ModuleCard } from "./module-card";

export interface WeekCardProps {
  snapshot: WeekSnapshot;
  /** Any completed session in the loaded history. */
  hasHistory: boolean;
  className?: string;
}

function signedSets(diff: number): string {
  if (diff === 0) return "same as";
  return `${diff > 0 ? "+" : "−"}${Math.abs(diff)} vs`;
}

/**
 * The dashboard's compact week: Monday-to-Sunday strip, sessions against the
 * plan and working sets against the same days last week. The detail lives in
 * the weekly review.
 */
export function WeekCard({ snapshot, hasHistory, className }: WeekCardProps) {
  const { days, tally, previous, complete } = snapshot;
  const link = { href: "/app/review", label: "Review", srLabel: "Review: open your weekly review" };

  if (!hasHistory && tally.completed === 0) {
    return (
      <ModuleCard title="This week" icon={CalendarRange} link={link} className={className}>
        <div className="flex flex-col gap-3">
          <WeekStrip days={days} />
          <p className="text-sm text-muted">Log your first workout and your week fills in here.</p>
          <Link
            href="/app/training"
            className={buttonVariants({ variant: "secondary", size: "sm", className: "w-fit" })}
          >
            <Dumbbell aria-hidden="true" />
            Open training
          </Link>
        </div>
      </ModuleCard>
    );
  }

  const sessionsLine =
    tally.planned > 0
      ? `${tally.completed} of ${tally.planned} planned`
      : plural(tally.completed, "session");
  const parts: string[] = [];
  if (!complete && tally.remaining > 0) parts.push(`${tally.remaining} to go`);
  if (tally.missed > 0) parts.push(`${tally.missed} missed`);
  if (tally.skipped > 0) parts.push(`${tally.skipped} skipped`);
  if (tally.unfinished > 0) parts.push(`${tally.unfinished} not finished`);
  if (complete && parts.length === 0 && tally.planned > 0 && tally.completed >= tally.planned) {
    parts.push("All planned sessions done");
  }
  const status = parts.length > 0 ? parts.join(" · ") : null;

  return (
    <ModuleCard title="This week" icon={CalendarRange} className={className}>
      <div className="flex flex-col gap-4">
        <WeekStrip days={days} />
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="min-w-0">
            <dt className="text-xs text-muted">Sessions</dt>
            <dd className="tabular font-semibold text-foreground">
              {sessionsLine}
              {status ? (
                <span
                  className={cn(
                    "block text-xs font-normal",
                    tally.missed > 0 ? "text-warning" : "text-muted",
                  )}
                >
                  {status}
                </span>
              ) : null}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted">Working sets</dt>
            <dd className="tabular font-semibold text-foreground">
              {tally.sets.toLocaleString("en-US")}
              {previous.hasData ? (
                <span className="block text-xs font-normal text-muted">
                  {signedSets(tally.sets - previous.sets)} same days last week
                </span>
              ) : null}
            </dd>
          </div>
        </dl>
        <Link
          href="/app/review"
          className="-mx-2 -mb-2 flex min-h-11 items-center justify-between rounded-lg px-2 text-sm font-semibold text-accent-ink transition-colors hover:bg-surface-2"
        >
          {complete ? "Review the week and plan the next" : "See how the week is going"}
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </ModuleCard>
  );
}
