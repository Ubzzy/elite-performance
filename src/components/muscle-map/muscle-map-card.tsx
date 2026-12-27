"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Card } from "@/components/ui/card";
import { volumeFromPlan } from "@/lib/domain/training";
import {
  ACTIVITY_LEVEL_LABELS,
  activityLevel,
  computeMuscleActivity,
  formatSets,
  MUSCLE_NAMES,
  rangeFor,
  sessionsInRange,
  toIntensities,
  undertrained,
  weeklySets,
} from "@/lib/domain/training/muscle-activity";
import type { MuscleGroup, Profile, SessionWithSets, TrainingPlan } from "@/lib/types";
import { MUSCLE_GROUPS } from "@/lib/types";
import { cn } from "@/lib/utils";

import { MuscleMap, MuscleMapLegend } from "./muscle-map";

export interface MuscleMapCardProps {
  /** Recent sessions (any order; unfinished ones are ignored). At least this week, Monday to today. */
  sessions: SessionWithSets[];
  profile: Profile;
  /** The active plan, used as the target for "under-trained". */
  plan: TrainingPlan | null;
  className?: string;
}

const MAP_HREF = "/app/training/muscles";

/**
 * Compact muscle map for dashboards: this week (Monday to today, like the week card), both views, inline legend,
 * under-trained chips. Presentational: pass the data in.
 */
export function MuscleMapCard({ sessions, profile, plan, className }: MuscleMapCardProps) {
  const router = useRouter();
  const model = React.useMemo(() => {
    const range = rangeFor("this_week");
    const activity = computeMuscleActivity(sessions, range);
    const count = sessionsInRange(sessions, range).length;
    const planned = plan
      ? Object.keys(plan.weeklyVolume ?? {}).length
        ? plan.weeklyVolume
        : volumeFromPlan(plan)
      : undefined;
    return {
      range,
      activity,
      count,
      intensities: toIntensities(activity, range.weeks, profile.experience),
      gaps: count ? undertrained(activity, range.weeks, profile.experience, planned).slice(0, 4) : [],
      trained: MUSCLE_GROUPS.filter((m) => activity[m].sets > 0).length,
    };
  }, [sessions, plan, profile.experience]);

  const describe = (m: MuscleGroup) => {
    const a = model.activity[m];
    const level = activityLevel(weeklySets(a.sets, model.range.weeks), m, profile.experience);
    return `${MUSCLE_NAMES[m]}, ${formatSets(a.sets)} ${a.sets === 1 ? "set" : "sets"} this week, ${ACTIVITY_LEVEL_LABELS[level].toLowerCase()}`;
  };

  const headingId = React.useId();

  return (
    <Card role="region" className={cn("flex flex-col gap-4 p-5", className)} aria-labelledby={headingId}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id={headingId} className="text-base font-semibold leading-tight tracking-tight">
            Muscle map
          </h2>
          <p className="text-sm text-muted">
            {model.count === 0
              ? "No workouts yet this week"
              : `This week · ${model.trained} of ${MUSCLE_GROUPS.length} muscles trained`}
          </p>
        </div>
        <Link
          href={MAP_HREF}
          className="inline-flex shrink-0 items-center gap-1 rounded-md text-sm font-medium text-accent-ink hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Open muscle map
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-5">
        <MuscleMap
          size="sm"
          view="both"
          label="Muscle map, this week (Monday to today)"
          intensities={model.intensities}
          describe={describe}
          onSelect={(m) => {
            if (m) router.push(`${MAP_HREF}?muscle=${m}`);
          }}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-3 self-stretch sm:justify-center">
          {model.gaps.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">Under-trained</p>
              <ul className="flex flex-wrap gap-1.5">
                {model.gaps.map((g) => (
                  <li key={g.muscle}>
                    <Link
                      href={`${MAP_HREF}?muscle=${g.muscle}`}
                      className="inline-flex h-7 items-center gap-1.5 rounded-full border border-warning/30 bg-warning-soft px-2.5 text-xs font-medium text-warning transition-colors hover:border-warning/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {MUSCLE_NAMES[g.muscle]}
                      <span className="tabular font-normal opacity-80">
                        {formatSets(Math.round(g.weekly * 10) / 10)}/{formatSets(g.target)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : model.count > 0 ? (
            <p className="text-sm text-muted">
              Nothing under-trained {plan ? "against your plan" : "against a typical week"}.
            </p>
          ) : (
            <p className="text-sm text-muted">Finish a session and the muscles it trained light up here.</p>
          )}
          <MuscleMapLegend compact className="justify-start" />
        </div>
      </div>
    </Card>
  );
}
