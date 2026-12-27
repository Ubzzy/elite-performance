"use client";

import { AlertTriangle, CalendarDays, CheckCircle2, Save, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { CoverageChart } from "@/components/training/coverage-chart";
import { ErrorBlock, LoadingBlock } from "@/components/training/page-state";
import { buttonVariants, Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { getExercise } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import { muscleLabel, weekdayLabel } from "@/lib/training/labels";
import {
  SESSION_OVERRUN_MINUTES,
  addExercise,
  insertExercise,
  moveDay,
  moveExercise,
  planWarnings,
  recomputePlan,
  removeExercise,
  samePlanDays,
  swapExercise,
  updatePrescription,
  type PlanWarning,
  type PrescriptionErrors,
  type PrescriptionPatch,
} from "@/lib/training/plan-edits";
import { useUnsavedChangesGuard } from "@/lib/training/use-unsaved-guard";
import { formatMinutes } from "@/lib/training/workout";
import type { Profile, Program, TrainingPlan, Weekday } from "@/lib/types";

import { DayEditor, addButtonId } from "./day-editor";
import { moveButtonId } from "./exercise-editor-row";
import { ExercisePickerDialog, type PickerTarget } from "./exercise-picker-dialog";
import { SessionLengthCard } from "./session-length";

const LEAVE_MESSAGE = "You have unsaved changes to your plan. Leave without saving?";

/** /app/training/edit: loads the active program and opens the editor. */
export function PlanEditor() {
  const store = useStore();
  const { profile } = useDataStore();
  const data = useAsync(() => store.getActiveProgram(), [store]);

  if (data.loading && data.data === undefined) return <LoadingBlock label="Loading your plan" rows={5} />;
  if (data.error)
    return <ErrorBlock title="Couldn't load your plan" error={data.error} onRetry={data.reload} />;
  const program = data.data ?? null;
  if (!program)
    return (
      <EmptyState
        icon={CalendarDays}
        title="No active plan to edit"
        description="Activate a plan first. You can fine-tune its exercises, sets and days afterwards."
        action={
          <Link href="/app/training" className={buttonVariants()}>
            Go to your plan
          </Link>
        }
      />
    );
  return <PlanEditorForm key={program.id} program={program} profile={profile} />;
}

function exerciseName(id: string): string {
  return getExercise(id)?.name ?? id;
}

function warningText(w: PlanWarning, plan: TrainingPlan): string {
  switch (w.kind) {
    case "long_session": {
      const d = plan.days.find((x) => x.key === w.dayKey);
      return `${d?.title ?? "A session"} (${d ? weekdayLabel(d.weekday) : ""}) runs about ${formatMinutes(w.minutes)}, more than ${SESSION_OVERRUN_MINUTES} minutes over your usual ${formatMinutes(w.limit)}.`;
    }
    case "muscle_volume":
      return `${muscleLabel(w.muscle)} gets ${w.sets} working sets a week, above the ${w.limit}-set ceiling we recommend. More isn't always better; recovery suffers.`;
    case "empty_day": {
      const d = plan.days.find((x) => x.key === w.dayKey);
      return `${d?.title ?? "A training day"} has no exercises. Add one before saving.`;
    }
  }
}

/** The editor for a loaded program (exported for tests). */
export function PlanEditorForm({ program, profile }: { program: Program; profile: Profile | null }) {
  const store = useStore();
  const toast = useToast();
  const router = useRouter();
  const [plan, setPlan] = React.useState<TrainingPlan>(program.plan);
  const [errors, setErrors] = React.useState<Record<string, PrescriptionErrors>>({});
  const [picker, setPicker] = React.useState<PickerTarget | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [discardOpen, setDiscardOpen] = React.useState(false);
  const focusAfter = React.useRef<string | null>(null);

  const dirty = !samePlanDays(program.plan, plan);
  useUnsavedChangesGuard(dirty && !saving, LEAVE_MESSAGE);

  const profileMinutes = profile?.sessionMinutes ?? null;
  // Starts at the profile's length; follows the last length fitted here so the
  // over-time checks match what the user just chose. The profile itself is
  // only changed in Settings.
  const [sessionMinutes, setSessionMinutes] = React.useState<number | null>(profileMinutes);
  const warnings = React.useMemo(() => planWarnings(plan, { sessionMinutes }), [plan, sessionMinutes]);
  const blocking = warnings.filter((w) => w.kind === "empty_day");
  const trainingDays = plan.days.filter((d) => d.kind === "training");
  const [firstTrainingKey] = React.useState(() => program.plan.days.find((d) => d.kind === "training")?.key);
  const weeklyMinutes = trainingDays.reduce((sum, d) => sum + d.estimatedMinutes, 0);

  // Move focus after a reorder/removal so keyboard users stay in place.
  React.useEffect(() => {
    const id = focusAfter.current;
    if (!id) return;
    focusAfter.current = null;
    document.getElementById(id)?.focus();
  }, [plan]);

  const announce = (text: string) =>
    // A repeated message isn't re-read by screen readers; alternate a trailing space.
    setAnnouncement((prev) => (prev === text ? `${text} ` : text));

  const apply = (next: TrainingPlan, message?: string) => {
    if (next === plan) return false;
    setPlan(next);
    setErrors({});
    if (message) announce(message);
    return true;
  };

  const dayOf = (key: string) => plan.days.find((d) => d.key === key);

  // ---- handlers -------------------------------------------------------------
  const onMoveExercise = (dayKey: string, index: number, direction: -1 | 1) => {
    const day = dayOf(dayKey);
    const pe = day?.exercises[index];
    if (!day || !pe) return;
    const to = index + direction;
    const count = day.exercises.length;
    const moved = apply(
      moveExercise(plan, dayKey, index, direction),
      `${exerciseName(pe.exerciseId)} moved to position ${to + 1} of ${count} in ${day.title}.`,
    );
    if (!moved) return;
    // Keep focus on the same arrow, or the other one at either end.
    const atEnd = direction === -1 ? to === 0 : to === count - 1;
    const same = direction === -1 ? "up" : "down";
    const other = direction === -1 ? "down" : "up";
    focusAfter.current = moveButtonId(dayKey, to, atEnd ? other : same);
  };

  const onMoveDay = (dayKey: string, weekday: Weekday) => {
    const day = dayOf(dayKey);
    if (!day) return;
    const other = plan.days.find((d) => d.weekday === weekday && d.key !== dayKey);
    const otherText = other
      ? ` ${other.kind === "training" ? other.title : other.kind === "rest" ? "The rest day" : "The recovery day"} moved to ${weekdayLabel(day.weekday)}.`
      : "";
    apply(moveDay(plan, dayKey, weekday), `${day.title} moved to ${weekdayLabel(weekday)}.${otherText}`);
  };

  const onRemove = (dayKey: string, index: number) => {
    const day = dayOf(dayKey);
    const pe = day?.exercises[index];
    if (!day || !pe) return;
    const name = exerciseName(pe.exerciseId);
    if (!apply(removeExercise(plan, dayKey, index), `${name} removed from ${day.title}.`)) return;
    focusAfter.current = addButtonId(dayKey);
    toast.toast({
      title: `${name} removed`,
      tone: "info",
      duration: 6000,
      action: {
        label: "Undo",
        onClick: () => {
          setPlan((current) => insertExercise(current, dayKey, index, pe));
          announce(`${name} restored to ${day.title}.`);
        },
      },
    });
  };

  const onChange = (dayKey: string, index: number, patch: PrescriptionPatch) => {
    const r = updatePrescription(plan, dayKey, index, patch);
    const key = `${dayKey}:${index}`;
    if (!r.ok) {
      setErrors((e) => ({ ...e, [key]: r.errors }));
      return;
    }
    setPlan(r.plan);
    setErrors((e) => {
      if (!(key in e)) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  };

  const onPick = (target: PickerTarget, exerciseId: string) => {
    const name = exerciseName(exerciseId);
    if (target.mode === "swap" && target.index !== undefined) {
      const from = target.currentId ? exerciseName(target.currentId) : "exercise";
      apply(
        swapExercise(plan, target.dayKey, target.index, exerciseId),
        `${from} swapped for ${name} in ${target.dayTitle}.`,
      );
      toast.success(`Swapped to ${name}`);
    } else if (target.mode === "add") {
      apply(addExercise(plan, target.dayKey, exerciseId), `${name} added to the end of ${target.dayTitle}.`);
      toast.success(`${name} added`, `At the end of ${target.dayTitle}.`);
    }
    setPicker(null);
  };

  const onFitSessionLength = (next: TrainingPlan, minutes: number) => {
    const previous = plan;
    const previousMinutes = sessionMinutes;
    if (!apply(next, `Sessions fitted to about ${minutes} minutes. Review the changes, then save.`)) return;
    setSessionMinutes(minutes);
    toast.toast({
      title: `Sessions fitted to about ${minutes} min`,
      tone: "info",
      duration: 6000,
      action: {
        label: "Undo",
        onClick: () => {
          setPlan(previous);
          setSessionMinutes(previousMinutes);
          announce("Session length change undone.");
        },
      },
    });
  };

  async function save() {
    if (blocking.length > 0) {
      toast.error("Add an exercise to every training day", warningText(blocking[0], plan));
      return;
    }
    setSaving(true);
    try {
      await store.updateProgram({ ...program, plan: recomputePlan(plan), customized: true });
      toast.success("Plan saved", "Your next workouts use the edited plan. Logged workouts are unchanged.");
      router.push("/app/training");
    } catch (err) {
      toast.error("Couldn't save your plan", err instanceof Error ? err.message : "Try again.");
      setSaving(false);
    }
  }

  function cancel() {
    if (dirty) setDiscardOpen(true);
    else router.push("/app/training");
  }

  const errorsFor = (dayKey: string): Record<number, PrescriptionErrors> => {
    const out: Record<number, PrescriptionErrors> = {};
    for (const [k, v] of Object.entries(errors)) {
      const [d, i] = k.split(":");
      if (d === dayKey) out[Number(i)] = v;
    }
    return out;
  };

  return (
    <div className="pb-24">
      <PageHeader
        eyebrow="Edit plan"
        title={plan.name}
        description="Reorder, swap or remove exercises, adjust sets, reps, effort and rest, change session length, or move a session to another day. Changes apply to your next workouts; logged workouts stay as they are."
      />

      <div className="sticky top-[calc(3.5rem+var(--safe-top))] z-20 -mx-4 mb-5 border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6 md:top-0 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="tabular min-w-0 text-sm text-muted">
            <span className="font-semibold text-foreground">{trainingDays.length}</span> training days · about{" "}
            <span className="font-semibold text-foreground">{formatMinutes(weeklyMinutes)}</span> a week
            <span className="ml-2 text-xs" role="status">
              {dirty ? "· Unsaved changes" : "· No changes yet"}
            </span>
          </p>
          <div className="ml-auto flex gap-2">
            <Button variant="ghost" onClick={cancel} disabled={saving}>
              <X aria-hidden="true" />
              Cancel
            </Button>
            <Button onClick={save} loading={saving} disabled={!dirty}>
              <Save aria-hidden="true" />
              Save plan
            </Button>
          </div>
        </div>
      </div>

      <section aria-labelledby="plan-checks-heading" className="mb-5">
        <h2 id="plan-checks-heading" className="sr-only">
          Plan checks
        </h2>
        <div aria-live="polite">
          {warnings.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {warnings.map((w) => (
                <li
                  key={`${w.kind}-${"dayKey" in w ? w.dayKey : w.muscle}`}
                  className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-foreground"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                  {warningText(w, plan)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-start gap-2 rounded-lg border border-transparent bg-surface px-3 py-2 text-sm text-muted">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
              Sessions fit your usual length and no muscle is above 22 working sets a week.
            </p>
          )}
        </div>
      </section>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      <SessionLengthCard
        plan={plan}
        experience={profile?.experience ?? "intermediate"}
        targetMinutes={sessionMinutes}
        profileMinutes={profileMinutes}
        onApply={onFitSessionLength}
      />

      <h2 className="mb-3 text-lg font-semibold tracking-tight">Your week</h2>
      <ul className="flex flex-col gap-3">
        {plan.days.map((day) => (
          <DayEditor
            key={day.key}
            day={day}
            defaultOpen={day.key === firstTrainingKey}
            plan={plan}
            sessionMinutes={sessionMinutes}
            overrunLimit={SESSION_OVERRUN_MINUTES}
            errors={errorsFor(day.key)}
            onMoveDay={onMoveDay}
            onMoveExercise={onMoveExercise}
            onSwap={(dayKey, index) => {
              const d = dayOf(dayKey);
              const pe = d?.exercises[index];
              if (d && pe)
                setPicker({ mode: "swap", dayKey, dayTitle: d.title, index, currentId: pe.exerciseId });
            }}
            onRemove={onRemove}
            onAdd={(dayKey) => {
              const d = dayOf(dayKey);
              if (d) setPicker({ mode: "add", dayKey, dayTitle: d.title });
            }}
            onChange={onChange}
          />
        ))}
      </ul>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Weekly muscle coverage</CardTitle>
          <CardDescription>Updates as you edit. Working sets per muscle across the week.</CardDescription>
        </CardHeader>
        <CardContent>
          <CoverageChart volume={plan.weeklyVolume} experience={profile?.experience ?? "intermediate"} />
        </CardContent>
      </Card>

      <p className="mt-4 text-xs text-subtle">
        Want different training days or equipment? Update your profile in{" "}
        <Link href="/app/settings#profile" className="underline underline-offset-2 hover:text-foreground">
          Settings
        </Link>{" "}
        and regenerate. Estimates of session length are approximate.
      </p>

      <ExercisePickerDialog
        target={picker}
        equipment={profile?.equipment ?? []}
        limitations={profile?.limitations ?? []}
        onPick={onPick}
        onClose={() => setPicker(null)}
      />

      <Dialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Discard your changes?"
        description="Your plan stays exactly as it was before you started editing."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDiscardOpen(false);
                setPlan(program.plan);
                router.push("/app/training");
              }}
            >
              Discard changes
            </Button>
          </>
        }
      />
    </div>
  );
}
