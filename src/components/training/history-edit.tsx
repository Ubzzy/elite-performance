"use client";

import { Check, Plus, Save, Trash2, X } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Stepper } from "@/components/ui/stepper";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import { newId, nowIso } from "@/lib/data/store";
import { MEASURES, getExercise, setMeasure } from "@/lib/domain/training";
import { fromKg, unitLabels, weightToKg } from "@/lib/domain/units";
import {
  DURATION_LIMITS,
  EXERCISE_NOTE_MAX,
  SESSION_NOTE_MAX,
  SET_EDIT_LIMITS,
  addDraftSet,
  draftChanges,
  draftFrom,
  hasDraftChanges,
  removeDraftSet,
  validateDraft,
  type HistoryDraft,
  type SetEditErrors,
} from "@/lib/training/history-edits";
import { useUnsavedChangesGuard } from "@/lib/training/use-unsaved-guard";
import { groupByExercise, isPerDumbbell, tracksEffort, tracksLoad, weightStep } from "@/lib/training/workout";
import type { ExerciseMeasure, SessionWithSets, UnitSystem, WorkoutSet } from "@/lib/types";
import { cn } from "@/lib/utils";

const LEAVE_MESSAGE = "You have unsaved changes to this workout. Leave without saving?";

/**
 * Edit mode for a logged workout: correct sets (weight, reps, RIR, done),
 * add or delete sets, edit notes, and fix the start time and duration.
 * Writes go straight to the store (saveSession / saveSets / deleteSet).
 */
export function SessionEditor({
  original,
  units,
  onSaved,
  onCancel,
}: {
  original: SessionWithSets;
  units: UnitSystem;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const store = useStore();
  const toast = useToast();
  const [draft, setDraft] = React.useState<HistoryDraft>(() => draftFrom(original));
  const [openedAt] = React.useState(() => new Date());
  const [saving, setSaving] = React.useState(false);
  const [showErrors, setShowErrors] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  const initial = React.useMemo(() => draftFrom(original), [original]);

  const errors = validateDraft(draft, openedAt);
  const changes = draftChanges(original, draft, "", openedAt);
  const dirty =
    hasDraftChanges(changes) ||
    draft.startLocal !== initial.startLocal ||
    draft.durationMinutes !== initial.durationMinutes;
  useUnsavedChangesGuard(dirty && !saving, LEAVE_MESSAGE);

  const finished = original.session.completedAt !== null;
  const groups = groupByExercise(draft.sets);
  const timeId = React.useId();
  const sessionNoteId = React.useId();

  const patchSet = (id: string, patch: Partial<WorkoutSet>) =>
    setDraft((d) => ({ ...d, sets: d.sets.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  const setNote = (exerciseId: string, text: string) =>
    setDraft((d) => ({
      ...d,
      session: { ...d.session, exerciseNotes: { ...d.session.exerciseNotes, [exerciseId]: text } },
    }));

  async function save() {
    const now = new Date();
    const v = validateDraft(draft, now);
    if (v.count > 0) {
      setShowErrors(true);
      toast.error(
        "Check the highlighted fields",
        `${v.count} ${v.count === 1 ? "value needs" : "values need"} fixing.`,
      );
      return;
    }
    const c = draftChanges(original, draft, nowIso(), now);
    if (!hasDraftChanges(c)) {
      onCancel();
      return;
    }
    setSaving(true);
    try {
      if (c.session) await store.saveSession(c.session);
      if (c.upserts.length > 0) await store.saveSets(c.upserts);
      for (const id of c.deletes) await store.deleteSet(id);
      toast.success("Workout updated", "Volume and records now use the corrected sets.");
      onSaved();
    } catch (err) {
      toast.error("Couldn't save your changes", err instanceof Error ? err.message : "Try again.");
      setSaving(false);
    }
  }

  const visibleErrors = showErrors ? errors : { sets: {}, timing: {}, count: 0 };

  return (
    <div className="pb-8">
      <div className="sticky top-[calc(3.5rem+var(--safe-top))] z-20 -mx-4 mb-5 border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6 md:top-0 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-foreground">Editing workout</p>
          <span className="text-xs text-muted" role="status">
            {dirty ? "Unsaved changes" : "No changes yet"}
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="ghost" onClick={onCancel} disabled={saving}>
              <X aria-hidden="true" />
              Cancel
            </Button>
            <Button onClick={save} loading={saving} disabled={!dirty}>
              <Save aria-hidden="true" />
              Save changes
            </Button>
          </div>
        </div>
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      {finished ? (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle>Time</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={timeId}>Start time</Label>
              <Input
                id={timeId}
                type="datetime-local"
                value={draft.startLocal}
                onChange={(e) => setDraft((d) => ({ ...d, startLocal: e.target.value }))}
                aria-invalid={visibleErrors.timing.start ? true : undefined}
                aria-describedby={visibleErrors.timing.start ? `${timeId}-error` : undefined}
              />
              <FieldError id={`${timeId}-error`}>{visibleErrors.timing.start}</FieldError>
            </div>
            <div className="flex flex-col gap-1.5">
              <Stepper
                size="md"
                label="Duration (minutes)"
                unit="min"
                value={draft.durationMinutes}
                step={5}
                min={DURATION_LIMITS.min}
                max={DURATION_LIMITS.max}
                onValueChange={(v) => setDraft((d) => ({ ...d, durationMinutes: v }))}
              />
              <FieldError>{visibleErrors.timing.duration}</FieldError>
            </div>
            <p className="text-xs text-subtle sm:col-span-2">
              The end time is the start time plus the duration, so it can never come before the start.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {groups.length === 0 ? (
        <p className="mb-4 rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">
          This workout has no sets left. Save to keep it empty, or cancel to undo.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {groups.map((g) => {
            const ex = getExercise(g.exerciseId);
            const name = ex?.name ?? g.exerciseId;
            const headingId = `edit-ex-${g.order}`;
            const noteId = `edit-note-${g.order}`;
            let n = 0;
            return (
              <li key={g.order}>
                <Card>
                  <section aria-labelledby={headingId}>
                    <CardHeader>
                      <CardTitle>
                        <span id={headingId}>{name}</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      <ul className="flex flex-col gap-3">
                        {g.sets.map((s) => {
                          const label = s.isWarmup ? "Warm-up set" : `Set ${++n}`;
                          return (
                            <EditSetRow
                              key={s.id}
                              set={s}
                              label={label}
                              exerciseName={name}
                              units={units}
                              showLoad={tracksLoad(ex)}
                              perDumbbell={isPerDumbbell(ex)}
                              showRir={tracksEffort(ex)}
                              repsUnit={setMeasure(ex, s.reps)}
                              step={weightStep(ex, units)}
                              errors={visibleErrors.sets[s.id]}
                              onChange={(patch) => patchSet(s.id, patch)}
                              onDelete={() => {
                                setDraft((d) => ({ ...d, sets: removeDraftSet(d.sets, s.id) }));
                                setAnnouncement(`${label} of ${name} deleted. Cancel to undo.`);
                              }}
                            />
                          );
                        })}
                      </ul>
                      <Button
                        variant="outline"
                        size="md"
                        className="w-full sm:w-auto sm:self-start"
                        onClick={() => {
                          setDraft((d) => ({
                            ...d,
                            sets: addDraftSet(d.sets, g.order, { newId, nowIso: nowIso() }),
                          }));
                          setAnnouncement(`Set added to ${name}.`);
                        }}
                      >
                        <Plus aria-hidden="true" />
                        Add set
                        <span className="sr-only"> to {name}</span>
                      </Button>
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor={noteId} optional>
                          Note for {name}
                        </Label>
                        <Textarea
                          id={noteId}
                          rows={2}
                          maxLength={EXERCISE_NOTE_MAX}
                          value={draft.session.exerciseNotes[g.exerciseId] ?? ""}
                          onChange={(e) => setNote(g.exerciseId, e.target.value)}
                        />
                      </div>
                    </CardContent>
                  </section>
                </Card>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-4 flex flex-col gap-1.5">
        <Label htmlFor={sessionNoteId} optional>
          Session note
        </Label>
        <Textarea
          id={sessionNoteId}
          rows={3}
          maxLength={SESSION_NOTE_MAX}
          value={draft.session.notes ?? ""}
          onChange={(e) => setDraft((d) => ({ ...d, session: { ...d.session, notes: e.target.value } }))}
        />
      </div>
    </div>
  );
}

function EditSetRow({
  set,
  label,
  exerciseName,
  units,
  showLoad,
  perDumbbell = false,
  showRir,
  repsUnit,
  step,
  errors,
  onChange,
  onDelete,
}: {
  set: WorkoutSet;
  label: string;
  exerciseName: string;
  units: UnitSystem;
  showLoad: boolean;
  /** A dumbbell in each hand: the weight is per dumbbell. */
  perDumbbell?: boolean;
  showRir: boolean;
  repsUnit: ExerciseMeasure;
  step: number;
  errors?: SetEditErrors;
  onChange: (patch: Partial<WorkoutSet>) => void;
  onDelete: () => void;
}) {
  const weightUnit = unitLabels(units).weight;
  const who = `${label.toLowerCase()} of ${exerciseName}`;
  const errorList = errors ? Object.values(errors).filter(Boolean) : [];
  return (
    <li
      className={cn(
        "rounded-xl border p-3",
        set.completed ? "border-border bg-surface-2/40" : "border-dashed border-border-strong",
        errorList.length > 0 && "border-danger/60",
      )}
    >
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-foreground">{label}</span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-pressed={set.completed}
            onClick={() => onChange({ completed: !set.completed })}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              set.completed
                ? "border-accent/40 bg-accent-soft text-accent-ink"
                : "border-border bg-surface-2 text-muted hover:text-foreground",
            )}
          >
            <Check className="size-4" aria-hidden="true" />
            Done
            <span className="sr-only"> ({who})</span>
          </button>
          <Button variant="ghost" size="icon" onClick={onDelete} aria-label={`Delete ${who}`}>
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div
        className={cn(
          "mt-2 grid gap-3",
          showLoad && showRir ? "sm:grid-cols-3" : "sm:grid-cols-2",
          "grid-cols-1",
        )}
      >
        {showLoad ? (
          <Stepper
            size="md"
            label={`Weight${perDumbbell ? " per dumbbell" : ""} for ${who}`}
            hideLabel
            unit={perDumbbell ? `${weightUnit} each` : weightUnit}
            value={set.weightKg === null ? null : Number(fromKg(set.weightKg, units).toFixed(2))}
            step={step}
            min={0}
            max={units === "imperial" ? 2200 : SET_EDIT_LIMITS.weightKg.max}
            precision={2}
            onValueChange={(v) =>
              onChange({ weightKg: v === null ? null : weightToKg(v, units, set.weightKg) })
            }
          />
        ) : null}
        <Stepper
          size="md"
          label={`${MEASURES[repsUnit].label} for ${who}`}
          hideLabel
          unit={MEASURES[repsUnit].unit}
          value={set.reps}
          min={SET_EDIT_LIMITS.reps.min}
          max={MEASURES[repsUnit].logMax}
          onValueChange={(v) => onChange({ reps: v })}
        />
        {showRir ? (
          <Stepper
            size="md"
            label={`Reps in reserve for ${who}`}
            hideLabel
            unit="RIR"
            value={set.rir}
            min={SET_EDIT_LIMITS.rir.min}
            max={5}
            onValueChange={(v) => onChange({ rir: v })}
          />
        ) : null}
      </div>
      {errorList.length > 0 ? (
        <ul role="alert" className="mt-2 flex flex-col gap-0.5 text-sm text-danger">
          {errorList.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
