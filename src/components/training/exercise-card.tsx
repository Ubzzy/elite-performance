"use client";

import {
  ArrowLeftRight,
  ChevronDown,
  CircleCheck,
  History,
  NotebookPen,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
} from "lucide-react";

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getExercise } from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import { EXERCISE_NOTE_MAX } from "@/lib/training/history-edits";
import { muscleLabel } from "@/lib/training/labels";
import type { LivePr } from "@/lib/training/live-pr";
import type { SaveStatus } from "@/lib/training/use-workout-sync";
import {
  describeTarget,
  formatRest,
  formatSetResult,
  previousForIndex,
  repsUnit,
  tracksEffort,
  tracksLoad,
  weightStart,
  weightStep,
} from "@/lib/training/workout";
import type { PlannedExercise, ProgressionSuggestion, UnitSystem, WorkoutSet } from "@/lib/types";
import { cn } from "@/lib/utils";

import { SetRow } from "./set-row";

export interface ExerciseCardProps {
  order: number;
  index: number;
  exerciseId: string;
  substitutedFrom: string | null;
  planned: PlannedExercise | null;
  sets: WorkoutSet[];
  /** Previous working sets (undefined while loading). */
  previous: WorkoutSet[] | undefined;
  suggestion: ProgressionSuggestion | null;
  units: UnitSystem;
  statusOf: (id: string) => SaveStatus | undefined;
  /** The exercise holding the next set to do. */
  active?: boolean;
  /** Id of the next set to do in the workout (highlighted). */
  activeSetId?: string | null;
  /** Live records by set id. */
  records?: ReadonlyMap<string, LivePr>;
  /** Standing record before this session; undefined while history loads, null when none. */
  best?: string | null;
  onChangeSet: (set: WorkoutSet, patch: Partial<WorkoutSet>) => void;
  onToggleComplete: (set: WorkoutSet) => void;
  onRemoveSet: (set: WorkoutSet) => void;
  onAddSet: (order: number) => void;
  onSwap: (order: number) => void;
  /** This session's note for the exercise (raw text while typing). */
  note?: string;
  /** The note left for this exercise last time, shown as a hint. */
  previousNote?: string | null;
  /** Short save state for the note, e.g. "Saving…" / "Saved". */
  noteStatus?: string;
  /** Omit to hide the note control. */
  onNoteChange?: (exerciseId: string, text: string) => void;
}

function suggestionView(s: ProgressionSuggestion, units: UnitSystem, unit: "reps" | "min") {
  const reps = `${s.suggestedRepTarget} ${unit}`;
  switch (s.action) {
    case "increase_load":
      return {
        icon: TrendingUp,
        tone: "accent" as const,
        label: `Progress: ${s.suggestedWeightKg !== null ? formatWeight(s.suggestedWeightKg, units) : "add load"} × ${reps}`,
      };
    case "increase_reps":
      return { icon: TrendingUp, tone: "accent" as const, label: `Progress: aim for ${reps}` };
    case "hold":
      return { icon: Repeat, tone: "secondary" as const, label: "Repeat and own it" };
    case "reduce_load":
      return {
        icon: ShieldCheck,
        tone: "secondary" as const,
        label: `Reset for quality reps${s.suggestedWeightKg !== null ? `: ${formatWeight(s.suggestedWeightKg, units)}` : ""}`,
      };
    case "first_session":
    default:
      return { icon: Sparkles, tone: "neutral" as const, label: "First time: find your working weight" };
  }
}

const toneClass = {
  accent: "border-accent/30 bg-accent-soft text-accent",
  secondary: "border-secondary/30 bg-secondary-soft text-secondary",
  neutral: "border-border bg-surface-2 text-muted",
} as const;

export function ExerciseCard({
  order,
  index,
  exerciseId,
  substitutedFrom,
  planned,
  sets,
  previous,
  suggestion,
  units,
  statusOf,
  active = false,
  activeSetId = null,
  records,
  best,
  onChangeSet,
  onToggleComplete,
  onRemoveSet,
  onAddSet,
  onSwap,
  note = "",
  previousNote = null,
  noteStatus,
  onNoteChange,
}: ExerciseCardProps) {
  const [noteOpen, setNoteOpen] = React.useState(note.trim().length > 0);
  const noteId = React.useId();
  const noteCountId = React.useId();
  const exercise = getExercise(exerciseId);
  const name = exercise?.name ?? exerciseId;
  const original = substitutedFrom ? getExercise(substitutedFrom) : undefined;
  const effort = tracksEffort(exercise);
  const load = tracksLoad(exercise);
  const unit = repsUnit(exercise);
  const target = planned ? describeTarget(planned, exercise) : null;
  const doneCount = sets.filter((s) => s.completed).length;
  const allDone = sets.length > 0 && doneCount === sets.length;
  const anyDone = doneCount > 0;
  const step = weightStep(exercise, units);
  const headingId = `exercise-${order}`;

  let workingIndex = 0;
  const rows = sets.map((s) => {
    const label = s.isWarmup ? "W" : String(++workingIndex);
    const prevSet =
      previous === undefined || s.isWarmup ? null : previousForIndex(previous, workingIndex - 1);
    const prev = previous === undefined ? undefined : prevSet ? formatSetResult(prevSet, units, unit) : null;
    return { set: s, label, prev, prevSet };
  });

  const chip = suggestion && effort ? suggestionView(suggestion, units, unit) : null;
  const ChipIcon = chip?.icon;
  const recordCount = records ? sets.filter((s) => records.has(s.id)).length : 0;

  return (
    <section
      aria-labelledby={headingId}
      data-active={active || undefined}
      className={cn(
        "scroll-mt-40 rounded-2xl border bg-surface p-4 shadow-card transition-[border-color,box-shadow] duration-200 sm:p-5",
        active
          ? "border-accent/50 shadow-[0_0_0_1px_rgb(200_245_59/0.25),0_8px_24px_-12px_rgb(0_0_0/0.6)]"
          : allDone
            ? "border-accent/30"
            : "border-border",
      )}
    >
      <header className="flex items-start gap-3">
        <span
          className={cn(
            "tabular mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold",
            allDone || active ? "bg-accent text-accent-foreground" : "bg-surface-3 text-muted",
          )}
          aria-hidden="true"
        >
          {allDone ? <CircleCheck className="size-4" /> : index + 1}
        </span>
        <div className="min-w-0 flex-1">
          {active ? (
            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wider text-accent">Now</p>
          ) : null}
          <h2 id={headingId} className="text-lg font-semibold leading-tight tracking-tight">
            {name}
            {allDone ? <span className="sr-only"> (all sets done)</span> : null}
            {active ? <span className="sr-only"> (current exercise)</span> : null}
          </h2>
          <p className="mt-0.5 text-xs text-subtle">
            {exercise ? exercise.primaryMuscles.map(muscleLabel).join(", ") : "Custom exercise"}
            {sets.length > 0 ? ` · ${doneCount}/${sets.length} sets` : ""}
          </p>
          {original || recordCount > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {original ? (
                <Badge variant="secondary">
                  <ArrowLeftRight aria-hidden="true" />
                  Swapped from {original.name}
                </Badge>
              ) : null}
              {recordCount > 0 ? (
                <Badge variant="accent">
                  <Trophy aria-hidden="true" />
                  {recordCount === 1 ? "New best today" : `${recordCount} new bests today`}
                </Badge>
              ) : null}
            </div>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-11 shrink-0"
          onClick={() => onSwap(order)}
          disabled={anyDone}
          title={anyDone ? "Swap before you log a set" : undefined}
        >
          <ArrowLeftRight aria-hidden="true" />
          Swap
        </Button>
      </header>

      {target ? (
        <p className="tabular mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
          <span>
            <span className="sr-only">Target: </span>
            <span className="font-semibold text-foreground">{target.volume}</span>
            {target.effort ? <span className="text-muted"> @ {target.effort}</span> : null}
          </span>
          {planned && planned.restSeconds > 0 ? (
            <span className="text-muted">Rest {formatRest(planned.restSeconds)}</span>
          ) : null}
        </p>
      ) : null}
      {planned?.note ? <p className="mt-1 text-xs leading-relaxed text-muted">{planned.note}</p> : null}
      {best !== undefined ? (
        <p className="tabular mt-2 flex items-center gap-1.5 text-xs text-muted">
          <Trophy className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
          <span>
            <span className="font-semibold text-foreground">Your best:</span>{" "}
            {best ?? "no record yet. This session sets the first one."}
          </span>
        </p>
      ) : null}

      {chip && ChipIcon && suggestion ? (
        <div className={cn("mt-3 rounded-xl border px-3 py-2", toneClass[chip.tone])}>
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <ChipIcon className="size-4 shrink-0" aria-hidden="true" />
            {chip.label}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{suggestion.reason}</p>
        </div>
      ) : null}

      {previousNote ? (
        <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-surface-2 px-3 py-2 text-xs leading-relaxed text-muted">
          <History className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold text-foreground">Last time:</span> {previousNote}
          </span>
        </p>
      ) : null}

      {onNoteChange ? (
        <div className="mt-3">
          <Button
            variant="ghost"
            size="sm"
            className="h-11 -ml-2"
            aria-expanded={noteOpen}
            aria-controls={noteId}
            onClick={() => setNoteOpen((o) => !o)}
          >
            <NotebookPen aria-hidden="true" />
            {note.trim() ? "Note" : "Add note"}
            <span className="sr-only"> for {name}</span>
          </Button>
          {noteOpen ? (
            <div className="mt-1 flex flex-col gap-1">
              <label htmlFor={noteId} className="sr-only">
                Note for {name}
              </label>
              <Textarea
                id={noteId}
                rows={2}
                maxLength={EXERCISE_NOTE_MAX}
                value={note}
                placeholder="Seat height, grip, how it felt…"
                aria-describedby={noteCountId}
                onChange={(e) => onNoteChange(exerciseId, e.target.value)}
              />
              <p id={noteCountId} className="flex justify-between text-xs text-subtle">
                <span aria-live="polite">{noteStatus ?? ""}</span>
                <span className="tabular">
                  {note.length}/{EXERCISE_NOTE_MAX}
                </span>
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {exercise && exercise.cues.length > 0 ? (
        <details className="group mt-3 rounded-lg bg-surface-2 px-3 text-sm">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-medium text-foreground">
            Technique cues
            <ChevronDown
              className="size-4 text-muted motion-safe:transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <ul className="list-disc space-y-1 pb-3 pl-5 text-muted">
            {exercise.cues.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </details>
      ) : null}

      {rows.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {rows.map(({ set, label, prev, prevSet }) => (
            <SetRow
              key={set.id}
              set={set}
              label={label}
              previous={prev}
              previousSet={prevSet}
              active={set.id === activeSetId}
              record={records?.get(set.id)}
              units={units}
              weightStep={step}
              weightStart={weightStart(exercise, units)}
              showLoad={load}
              showRir={effort}
              repsUnit={unit}
              status={statusOf(set.id)}
              exerciseName={name}
              onChange={(patch) => onChangeSet(set, patch)}
              onToggleComplete={() => onToggleComplete(set)}
              onRemove={() => onRemoveSet(set)}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-lg border border-dashed border-border-strong px-3 py-4 text-center text-sm text-muted">
          No sets. Add one to log this exercise, or leave it for today.
        </p>
      )}

      <Button variant="ghost" size="md" className="mt-2 w-full" onClick={() => onAddSet(order)}>
        <Plus aria-hidden="true" />
        Add set
      </Button>
    </section>
  );
}
