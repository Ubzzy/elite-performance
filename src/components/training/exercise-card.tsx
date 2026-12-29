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
  X,
} from "lucide-react";

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MEASURES, getExercise } from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import { EXERCISE_NOTE_MAX } from "@/lib/training/history-edits";
import { muscleLabel } from "@/lib/training/labels";
import type { LivePr } from "@/lib/training/live-pr";
import type { SaveStatus } from "@/lib/training/use-workout-sync";
import {
  describeTarget,
  formatRest,
  formatSetResult,
  isPerDumbbell,
  previousForIndex,
  repsUnit,
  tracksEffort,
  tracksLoad,
  weightStart,
  weightStep,
} from "@/lib/training/workout";
import type {
  ExerciseMeasure,
  PlannedExercise,
  ProgressionSuggestion,
  UnitSystem,
  WorkoutSet,
} from "@/lib/types";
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
  /** Set for an exercise added during this workout: it can be removed until a set is logged. */
  onRemoveExercise?: (order: number) => void;
  /** Added during this workout, not part of the plan. */
  added?: boolean;
  /** This session's note for the exercise (raw text while typing). */
  note?: string;
  /** The note left for this exercise last time, shown as a hint. */
  previousNote?: string | null;
  /** Short save state for the note, e.g. "Saving…" / "Saved". */
  noteStatus?: string;
  /** Omit to hide the note control. */
  onNoteChange?: (exerciseId: string, text: string) => void;
}

function suggestionView(
  s: ProgressionSuggestion,
  units: UnitSystem,
  unit: ExerciseMeasure,
  perDumbbell: boolean,
) {
  const reps = `${s.suggestedRepTarget} ${MEASURES[unit].unit}`;
  const each = perDumbbell ? " each" : "";
  switch (s.action) {
    case "increase_load":
      return {
        icon: TrendingUp,
        tone: "accent" as const,
        label: `Progress: ${s.suggestedWeightKg !== null ? `${formatWeight(s.suggestedWeightKg, units)}${each}` : "add load"} × ${reps}`,
      };
    case "increase_reps":
      return { icon: TrendingUp, tone: "accent" as const, label: `Progress: aim for ${reps}` };
    case "hold":
      return { icon: Repeat, tone: "secondary" as const, label: "Repeat and own it" };
    case "reduce_load":
      return {
        icon: ShieldCheck,
        tone: "secondary" as const,
        label: `Reset for quality reps${s.suggestedWeightKg !== null ? `: ${formatWeight(s.suggestedWeightKg, units)}${each}` : ""}`,
      };
    case "first_session":
    default:
      return { icon: Sparkles, tone: "neutral" as const, label: "First time: find your working weight" };
  }
}

const toneText = {
  accent: "text-accent-ink",
  secondary: "text-secondary",
  neutral: "text-muted",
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
  onRemoveExercise,
  added = false,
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
    const prev =
      previous === undefined ? undefined : prevSet ? formatSetResult(prevSet, units, exercise) : null;
    return { set: s, label, prev, prevSet };
  });

  const chip = suggestion && effort ? suggestionView(suggestion, units, unit, isPerDumbbell(exercise)) : null;
  const ChipIcon = chip?.icon;
  const recordCount = records ? sets.filter((s) => records.has(s.id)).length : 0;

  // Only the current exercise is open by default; others fold to one line.
  const [openOverride, setOpenOverride] = React.useState<boolean | null>(null);
  const expanded = openOverride ?? active;
  // Sets other than the current one fold to slim rows. The set just logged keeps
  // its reps-in-reserve picker under its row.
  const [openSetId, setOpenSetId] = React.useState<string | null>(null);
  const [recentId, setRecentId] = React.useState<string | null>(null);
  const isOpenSet = (s: WorkoutSet) => s.id === activeSetId || s.id === openSetId;
  const muscles = exercise ? exercise.primaryMuscles.map(muscleLabel).join(", ") : "Custom exercise";
  const hasDetails =
    !!planned?.note ||
    best !== undefined ||
    !!chip ||
    !!previousNote ||
    !!onNoteChange ||
    !!exercise?.cues.length;

  const indexChip = (
    <span
      className={cn(
        "tabular inline-flex size-8 shrink-0 items-center justify-center rounded-md font-display text-base font-bold",
        allDone
          ? "bg-success text-background"
          : active
            ? "bg-accent text-accent-foreground"
            : "bg-surface-3 text-muted",
      )}
      aria-hidden="true"
    >
      {allDone ? <CircleCheck className="size-4" /> : index + 1}
    </span>
  );

  if (!expanded) {
    return (
      <section aria-labelledby={headingId} className="scroll-mt-40 rounded-lg bg-surface">
        <h2 id={headingId} className="m-0">
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setOpenOverride(true)}
            className="flex min-h-16 w-full items-center gap-3 rounded-lg px-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {indexChip}
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block truncate font-display text-xl leading-tight font-bold",
                  allDone ? "text-muted" : "text-foreground",
                )}
              >
                {name}
              </span>
              <span className="block truncate text-xs text-subtle">
                {added ? "Added today · " : ""}
                {target ? `${target.volume} · ` : ""}
                {sets.length > 0 ? `${doneCount}/${sets.length} sets` : "No sets"}
                {recordCount > 0 ? ` · ${recordCount === 1 ? "new best" : `${recordCount} new bests`}` : ""}
              </span>
            </span>
            {allDone ? <span className="sr-only">(all sets done)</span> : null}
            <ChevronDown className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </button>
        </h2>
      </section>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      data-active={active || undefined}
      className={cn("scroll-mt-40 rounded-xl p-4 sm:p-5", active ? "bg-surface-2" : "bg-surface")}
    >
      <header className="flex items-start gap-3">
        {indexChip}
        <div className="min-w-0 flex-1">
          {active ? (
            <p className="mb-1 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-accent-ink">
              Now
            </p>
          ) : null}
          <h2
            id={headingId}
            className="font-display text-[2.125rem] leading-[0.92] font-bold uppercase sm:text-[2.5rem]"
          >
            {name}
            {allDone ? <span className="sr-only"> (all sets done)</span> : null}
            {active ? <span className="sr-only"> (current exercise)</span> : null}
          </h2>
          <p className="tabular mt-1.5 flex flex-wrap gap-x-2 text-xs text-muted">
            {target ? (
              <span>
                <span className="sr-only">Target: </span>
                <span className="font-semibold text-foreground">{target.volume}</span>
                {target.effort ? ` @ ${target.effort}` : ""}
              </span>
            ) : null}
            {planned && planned.restSeconds > 0 ? <span>Rest {formatRest(planned.restSeconds)}</span> : null}
            <span className="text-subtle">{muscles}</span>
          </p>
          {original || recordCount > 0 || added ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {added ? (
                <Badge variant="neutral">
                  <Plus aria-hidden="true" />
                  Added today
                </Badge>
              ) : null}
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
        <div className="-mr-2 -mt-1 flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onSwap(order)}
            disabled={allDone}
            aria-label={anyDone ? `Swap the remaining sets of ${name}` : `Swap ${name}`}
            title={allDone ? "All sets are logged" : anyDone ? "Swap the sets left" : "Swap exercise"}
          >
            <ArrowLeftRight aria-hidden="true" />
          </Button>
          {onRemoveExercise && !anyDone ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onRemoveExercise(order)}
              aria-label={`Remove ${name} from this workout`}
              title="Remove from this workout"
            >
              <X aria-hidden="true" />
            </Button>
          ) : null}
          {!active ? (
            <Button
              variant="ghost"
              size="icon"
              aria-expanded
              aria-label={`Fold ${name}`}
              onClick={() => setOpenOverride(false)}
            >
              <ChevronDown className="rotate-180" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </header>

      {rows.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-1.5">
          {rows.map(({ set, label, prev, prevSet }) => (
            <SetRow
              key={set.id}
              set={set}
              label={label}
              previous={prev}
              previousSet={prevSet}
              active={set.id === activeSetId}
              compact={!isOpenSet(set)}
              rirInline={set.id === recentId && set.completed}
              onExpand={() => setOpenSetId(set.id)}
              record={records?.get(set.id)}
              units={units}
              weightStep={step}
              weightStart={weightStart(exercise, units)}
              showLoad={load}
              plates={!!exercise?.equipment.includes("barbell")}
              perDumbbell={isPerDumbbell(exercise)}
              showRir={effort}
              repsUnit={unit}
              legacyRepsBelow={exercise?.legacyRepsBelow}
              status={statusOf(set.id)}
              exerciseName={name}
              onChange={(patch) => onChangeSet(set, patch)}
              onToggleComplete={() => {
                if (!set.completed) setRecentId(set.id);
                if (openSetId === set.id) setOpenSetId(null);
                onToggleComplete(set);
              }}
              onRemove={() => onRemoveSet(set)}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-md border border-dashed border-border-strong px-3 py-4 text-center text-sm text-muted">
          No sets. Add one to log this exercise, or leave it for today.
        </p>
      )}

      <Button variant="ghost" size="md" className="mt-1.5 w-full" onClick={() => onAddSet(order)}>
        <Plus aria-hidden="true" />
        Add set
      </Button>

      {hasDetails ? (
        <details className="group mt-2 border-t border-border/70 pt-1 text-sm" open={noteOpen || undefined}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-muted hover:text-foreground">
            {chip && ChipIcon ? (
              <ChipIcon className={cn("size-4 shrink-0", toneText[chip.tone])} aria-hidden="true" />
            ) : (
              <NotebookPen className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium text-foreground">
                {chip ? "Tip, notes and technique" : "Notes and technique"}
              </span>
              {chip ? <span className="text-subtle"> · {chip.label}</span> : null}
            </span>
            <ChevronDown
              className="size-4 shrink-0 motion-safe:transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="flex flex-col gap-3 pb-2 pt-1">
            {chip && suggestion ? (
              <p className="text-xs leading-relaxed text-muted">{suggestion.reason}</p>
            ) : null}
            {planned?.note ? <p className="text-xs leading-relaxed text-muted">{planned.note}</p> : null}
            {best !== undefined ? (
              <p className="tabular flex items-center gap-1.5 text-xs text-muted">
                <Trophy className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-foreground">Your best:</span>{" "}
                  {best ?? "no record yet. This session sets the first one."}
                </span>
              </p>
            ) : null}
            {previousNote ? (
              <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                <History className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-foreground">Last time:</span> {previousNote}
                </span>
              </p>
            ) : null}
            {exercise && exercise.cues.length > 0 ? (
              <div>
                <h3 className="text-xs font-semibold text-foreground">Technique cues</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
                  {exercise.cues.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {onNoteChange ? (
              <div className="flex flex-col gap-1">
                <label htmlFor={noteId} className="text-xs font-semibold text-foreground">
                  Note for {name}
                </label>
                <Textarea
                  id={noteId}
                  rows={2}
                  maxLength={EXERCISE_NOTE_MAX}
                  value={note}
                  placeholder="Seat height, grip, how it felt…"
                  aria-describedby={noteCountId}
                  onFocus={() => setNoteOpen(true)}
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
        </details>
      ) : null}
    </section>
  );
}
