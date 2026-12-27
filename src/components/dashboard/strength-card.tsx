import { Trophy } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

import { NOTABLE_RECORD_RULES, type RecentRecord } from "@/lib/domain/coach/insights";
import { getExercise } from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import type { UnitSystem } from "@/lib/types";

import { shortDate } from "@/components/charts/theme";

import { ModuleCard } from "./module-card";

export interface StrengthCardProps {
  records: RecentRecord[];
  hasHistory: boolean;
  units: UnitSystem;
  className?: string;
}

export function StrengthCard({ records, hasHistory, units, className }: StrengthCardProps) {
  const top = records.slice(0, 3);
  return (
    <ModuleCard
      title="Records this week"
      icon={Trophy}
      tone="success"
      link={{
        href: "/app/progress?tab=strength",
        label: "History",
        srLabel: "History: open strength progress",
      }}
      className={className}
    >
      {top.length > 0 ? (
        <div className="flex flex-1 flex-col gap-3">
          <ul className="flex flex-col divide-y divide-border">
            {top.map((r) => {
              const name = getExercise(r.record.exerciseId)?.name ?? r.record.exerciseId;
              const e1rm = r.record.kind === "e1rm";
              return (
                <li
                  key={`${r.record.exerciseId}-${r.record.kind}`}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{name}</p>
                    <p className="text-xs text-muted">
                      {e1rm && r.record.weightKg !== null
                        ? `${formatWeight(r.record.weightKg, units)} × ${r.record.reps}`
                        : `${r.record.reps} reps`}{" "}
                      · {shortDate(r.record.achievedOn)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tabular text-sm font-semibold text-foreground">
                      <span className="sr-only">{e1rm ? "Estimated 1RM " : "Best "}</span>
                      {e1rm ? formatWeight(r.record.value, units) : `${r.record.value} reps`}
                    </p>
                    <p className="tabular text-xs font-medium text-success">
                      <span className="sr-only">up </span>+
                      {e1rm
                        ? formatWeight(r.record.value - r.previous, units)
                        : `${r.record.value - r.previous}`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-auto pt-3 text-xs text-subtle">
            {records.length > 3 ? `${records.length} this week. ` : ""}A record counts when your estimated 1RM
            beats your earlier best by {Math.round(NOTABLE_RECORD_RULES.minE1rmGain * 1000) / 10}% or more
            (estimates use the Epley formula).
          </p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-start gap-3">
          <p className="text-sm text-muted">
            {hasHistory
              ? "No notable records yet this week. Steady, repeatable sessions are what set up the next one."
              : "Personal bests show up here once you've repeated an exercise a couple of times."}
          </p>
          <Link href="/app/training" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Open training
          </Link>
        </div>
      )}
    </ModuleCard>
  );
}
