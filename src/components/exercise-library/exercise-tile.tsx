"use client";

import { CalendarDays } from "lucide-react";

import { ExerciseThumb, hasDemo } from "@/components/exercise-demo/exercise-demo";
import { MuscleMap } from "@/components/muscle-map/muscle-map";
import { Badge } from "@/components/ui/badge";
import { muscleLabel, weekdayLabel } from "@/lib/training/labels";
import type { Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";

import { DifficultyBadge, EquipmentBadges } from "./badges";
import type { PlanAppearance } from "./filter";
import { preferredView } from "./view";

export interface ExerciseTileProps {
  exercise: Exercise;
  onOpen: (id: string) => void;
  /** Days this exercise appears in the active plan (empty when it doesn't). */
  appearances?: PlanAppearance[];
  /** Show which plan days it appears on (used in the "In your plan" section). */
  showDays?: boolean;
  /** False when the exercise doesn't fit the user's equipment or preferences. */
  fits?: boolean;
}

/**
 * Library card. The exercise name is the only interactive element; its
 * ::after overlay stretches over the card so the whole card is clickable
 * while screen readers hear just one concise button.
 */
export function ExerciseTile({
  exercise,
  onOpen,
  appearances,
  showDays = false,
  fits = true,
}: ExerciseTileProps) {
  const inPlan = (appearances?.length ?? 0) > 0;
  const view = preferredView(exercise.primaryMuscles);
  return (
    <article
      className={cn(
        "group relative flex h-full gap-3 rounded-xl border border-transparent bg-surface p-3 transition-colors sm:p-4",
        "hover:border-border-strong hover:bg-surface-2",
        "has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-2 has-[button:focus-visible]:outline-ring",
      )}
    >
      <div
        aria-hidden="true"
        className="flex w-16 shrink-0 items-center justify-center self-stretch rounded-lg bg-surface-2 p-1 transition-colors group-hover:bg-surface-3 sm:w-20"
      >
        {hasDemo(exercise.id) ? (
          <ExerciseThumb exerciseId={exercise.id} />
        ) : (
          <MuscleMap
            size="sm"
            view={view}
            interactive={false}
            highlight={{ primary: exercise.primaryMuscles, secondary: exercise.secondaryMuscles }}
            label={`Muscles worked by ${exercise.name}`}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-[0.95rem] font-semibold leading-snug text-foreground">
            <button
              type="button"
              onClick={() => onOpen(exercise.id)}
              aria-haspopup="dialog"
              className="text-left outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
            >
              {exercise.name}
            </button>
          </h3>
          {inPlan ? (
            <Badge variant="accent" className="shrink-0">
              In your plan
            </Badge>
          ) : null}
        </div>

        <p className="text-sm text-muted">
          <span className="sr-only">Primary muscles: </span>
          {exercise.primaryMuscles.map(muscleLabel).join(", ")}
        </p>

        {showDays && appearances && appearances.length > 0 ? (
          <p className="flex items-center gap-1.5 text-xs text-subtle">
            <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="sr-only">In your plan on </span>
            {appearances.map((a) => `${weekdayLabel(a.weekday, "short")} · ${a.title}`).join(", ")}
          </p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          <DifficultyBadge level={exercise.difficulty} />
          <EquipmentBadges exercise={exercise} className="contents" />
          {!fits ? <Badge variant="warning">Not in your setup</Badge> : null}
        </div>
      </div>
    </article>
  );
}
