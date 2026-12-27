"use client";

import { ArrowLeftRight, Plus, Search } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getExercise, substitutesFor } from "@/lib/domain/training";
import { LIMITATION_TEXT, equipmentLabel, muscleLabel } from "@/lib/training/labels";
import { searchExercises, type ExerciseMatch } from "@/lib/training/plan-edits";
import type { Equipment, Exercise, Limitation } from "@/lib/types";

export interface PickerTarget {
  mode: "swap" | "add";
  dayKey: string;
  dayTitle: string;
  /** Exercise index being swapped (swap mode). */
  index?: number;
  /** Exercise id being swapped (swap mode). */
  currentId?: string;
  /** Replaces the dialog's title, e.g. when adding to a running workout. */
  title?: string;
  /** Replaces the line under the title. */
  note?: string;
  /** Exercises to leave out of the results, e.g. those already in the workout. */
  exclude?: readonly string[];
}

function equipmentText(e: Exercise): string {
  return e.equipment.length > 0 ? e.equipment.map(equipmentLabel).join(", ") : "No equipment";
}

function OptionButton({
  exercise,
  icon: Icon,
  caveat,
  onPick,
}: {
  exercise: Exercise;
  icon: typeof Plus;
  caveat?: string;
  onPick: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(exercise.id)}
      className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-transparent bg-surface-2 px-4 py-2 text-left transition-colors hover:border-border-strong hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-foreground">{exercise.name}</span>
        <span className="block text-xs text-subtle">
          {exercise.primaryMuscles.map(muscleLabel).join(", ")} · {equipmentText(exercise)}
        </span>
        {caveat ? <span className="mt-0.5 block text-xs text-warning">{caveat}</span> : null}
      </span>
    </button>
  );
}

function caveatFor(m: ExerciseMatch): string | undefined {
  if (m.allowed) return undefined;
  const parts: string[] = [];
  if (m.missingEquipment.length > 0)
    parts.push(`Needs ${m.missingEquipment.map(equipmentLabel).join(", ").toLowerCase()}`);
  if (m.conflicts.length > 0)
    parts.push(
      `Flagged: ${m.conflicts
        .map((c) => LIMITATION_TEXT[c]?.label ?? c)
        .join(", ")
        .toLowerCase()}`,
    );
  return parts.join(" · ");
}

/**
 * Pick an exercise for the plan editor: suggested swaps (same pattern and
 * muscles, filtered by equipment and movement preferences) plus a search of
 * the whole library. Exercises that don't fit are listed last and flagged.
 */
export function ExercisePickerDialog({
  target,
  equipment,
  limitations,
  onPick,
  onClose,
}: {
  target: PickerTarget | null;
  equipment: Equipment[];
  limitations: Limitation[];
  onPick: (target: PickerTarget, exerciseId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const [lastTarget, setLastTarget] = React.useState(target);
  if (target !== lastTarget) {
    setLastTarget(target);
    setQuery("");
  }
  const searchId = React.useId();
  const resultsId = React.useId();
  const current = target?.currentId ? getExercise(target.currentId) : undefined;
  const suggestions =
    target?.mode === "swap" && target.currentId
      ? substitutesFor(target.currentId, { equipment, limitations, limit: 6 })
      : [];
  const suggestedIds = new Set(suggestions.map((e) => e.id));
  const results = target
    ? searchExercises(query, {
        equipment,
        limitations,
        exclude: [
          ...(target.currentId ? [target.currentId] : []),
          ...(target.exclude ?? []),
          ...(query.trim() ? [] : suggestedIds),
        ],
        limit: query.trim() ? 25 : 15,
      })
    : [];
  const pick = (id: string) => {
    if (target) onPick(target, id);
  };

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(o) => !o && onClose()}
      title={
        target?.title ??
        (target?.mode === "swap"
          ? `Swap ${current?.name ?? "exercise"}`
          : `Add an exercise to ${target?.dayTitle ?? "this day"}`)
      }
      description={
        target?.note ??
        (target?.mode === "swap"
          ? "Sets, reps, effort and rest stay the same. Suggestions fit your equipment and the movements you'd like to avoid."
          : "It's added at the end of the day with a starting prescription you can adjust.")
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      {suggestions.length > 0 ? (
        <section aria-labelledby={`${searchId}-suggested`} className="mb-4">
          <h3 id={`${searchId}-suggested`} className="mb-2 text-sm font-semibold text-foreground">
            Suggested swaps
          </h3>
          <ul className="flex flex-col gap-2">
            {suggestions.map((e) => (
              <li key={e.id}>
                <OptionButton exercise={e} icon={ArrowLeftRight} onPick={pick} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={searchId} className="text-sm font-semibold text-foreground">
          Search the exercise library
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
            aria-hidden="true"
          />
          <Input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, muscle or equipment"
            autoComplete="off"
            className="pl-9"
            aria-controls={resultsId}
            data-autofocus={target?.mode === "add" ? true : undefined}
          />
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {query.trim() ? `${results.length} ${results.length === 1 ? "exercise" : "exercises"} found` : ""}
      </p>
      <ul id={resultsId} className="mt-3 flex flex-col gap-2">
        {results.map((m) => (
          <li key={m.exercise.id}>
            <OptionButton
              exercise={m.exercise}
              icon={target?.mode === "swap" ? ArrowLeftRight : Plus}
              caveat={caveatFor(m)}
              onPick={pick}
            />
          </li>
        ))}
        {results.length === 0 ? (
          <li className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">
            No exercises match &ldquo;{query}&rdquo;. Try a muscle (e.g. &ldquo;glutes&rdquo;) or equipment
            (e.g. &ldquo;dumbbell&rdquo;).
          </li>
        ) : null}
      </ul>
    </Dialog>
  );
}
