"use client";

import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Stepper } from "@/components/ui/stepper";
import { useStore } from "@/lib/data/provider";
import { MEASURES, getExercise, setMeasure } from "@/lib/domain/training";
import { validateSetEdit } from "@/lib/training/history-edits";
import {
  conflictsFor,
  enqueue,
  pendingFor,
  refusedFor,
  PENDING_KEY,
  resolveConflict,
  type PendingEntry,
} from "@/lib/training/pending-queue";
import { syncBannerKind } from "@/lib/training/sync-banner";
import { flushWithLock } from "@/lib/training/sync-runner";
import { browserStorage } from "@/lib/training/use-workout-sync";
import type { WorkoutSession, WorkoutSet } from "@/lib/types";
import { cn } from "@/lib/utils";

const RETRY_MS = 30_000;

interface Summary {
  pending: number;
  conflicts: PendingEntry[];
  refused: PendingEntry[];
  online: boolean;
}

/**
 * Keeps unsynced workout changes moving outside the workout screen: sends them
 * when the connection returns, when the app comes back to the foreground and
 * every 30 seconds while any wait. Shows a quiet line while changes wait, and
 * asks the user to choose when a change clashes with one made on another
 * device. The workout screen has its own offline indicator, so only a clash
 * shows there.
 */
export function SyncStatus({ hidden }: { hidden: boolean }) {
  const store = useStore();
  const userId = store.userId;
  const [summary, setSummary] = React.useState<Summary>({
    pending: 0,
    conflicts: [],
    refused: [],
    online: true,
  });
  const [reviewing, setReviewing] = React.useState(false);
  const [fixing, setFixing] = React.useState(false);

  const refresh = React.useCallback(() => {
    const s = browserStorage();
    setSummary({
      pending: pendingFor(s, userId).length,
      conflicts: conflictsFor(s, userId),
      refused: refusedFor(s, userId),
      online: typeof navigator === "undefined" || navigator.onLine !== false,
    });
  }, [userId]);

  const flush = React.useCallback(async () => {
    const s = browserStorage();
    if (pendingFor(s, userId).length === 0 || navigator.onLine === false) {
      refresh();
      return;
    }
    try {
      await flushWithLock(s, store, userId);
    } catch {
      /* stays queued; retried later */
    }
    refresh();
  }, [store, userId, refresh]);

  React.useEffect(() => {
    if (store.mode !== "supabase") return;
    // First pass right after mount; flush() also refreshes the summary.
    const first = setTimeout(() => void flush(), 0);
    const onVisible = () => {
      if (document.visibilityState === "visible") void flush();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === PENDING_KEY) refresh();
    };
    window.addEventListener("online", flush);
    window.addEventListener("offline", refresh);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => void flush(), RETRY_MS);
    return () => {
      window.removeEventListener("online", flush);
      window.removeEventListener("offline", refresh);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [store.mode, flush, refresh]);

  if (store.mode !== "supabase") return null;
  const { pending, conflicts, refused, online } = summary;
  const waiting = pending - conflicts.length - refused.length;
  const kind = syncBannerKind({
    conflicts: conflicts.length,
    refused: refused.length,
    waiting,
    online,
    hidden,
  });

  return (
    <>
      {kind ? (
        <div
          role="status"
          className={cn(
            "flex min-h-10 items-center gap-2 px-4 text-sm sm:px-6",
            kind === "conflict" || kind === "refused"
              ? "bg-warning-soft text-foreground"
              : "bg-surface text-muted",
          )}
        >
          {kind === "conflict" ? (
            <>
              <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                {conflicts.length === 1
                  ? "A change you made offline clashes with one from another device."
                  : `${conflicts.length} changes you made offline clash with ones from another device.`}
              </span>
              <Button size="sm" variant="secondary" onClick={() => setReviewing(true)}>
                Review
              </Button>
            </>
          ) : kind === "refused" ? (
            <>
              <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                {refused.length === 1
                  ? "A set wasn't saved because a number is out of range. It's kept on this device."
                  : `${refused.length} sets weren't saved because a number is out of range. They're kept on this device.`}
              </span>
              <Button size="sm" variant="secondary" onClick={() => setFixing(true)}>
                Fix
              </Button>
            </>
          ) : kind === "offline" ? (
            <>
              <CloudOff className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                Offline
                {waiting > 0
                  ? `: ${waiting} ${waiting === 1 ? "change" : "changes"} saved on this device`
                  : ""}
              </span>
            </>
          ) : (
            <>
              <RefreshCw className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                {waiting} {waiting === 1 ? "change" : "changes"} waiting to sync
              </span>
              <Button size="sm" variant="ghost" onClick={() => void flush()}>
                Sync now
              </Button>
            </>
          )}
        </div>
      ) : null}
      <RefusedDialog
        open={fixing && kind === "refused"}
        onOpenChange={setFixing}
        refused={refused}
        onSave={(fixed) => {
          enqueue(browserStorage(), { kind: "set", set: fixed });
          refresh();
          void flush();
        }}
      />
      <ConflictDialog
        open={reviewing && conflicts.length > 0}
        onOpenChange={setReviewing}
        conflicts={conflicts}
        onResolve={(key, keep) => {
          resolveConflict(browserStorage(), key, keep);
          refresh();
          if (keep === "mine") void flush();
        }}
      />
    </>
  );
}

function RefusedDialog({
  open,
  onOpenChange,
  refused,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  refused: PendingEntry[];
  onSave: (fixed: WorkoutSet) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Fix the sets that weren't saved"
      description="Each one is kept on this device. Change the number that's out of range and save it."
      size="md"
    >
      <ul className="flex flex-col gap-4">
        {refused.map((entry) =>
          entry.op.kind === "set" ? (
            <RefusedSet key={`${entry.key}:${entry.rev}`} set={entry.op.set} onSave={onSave} />
          ) : (
            <li key={entry.key} className="rounded-lg bg-surface-2 p-3 text-sm">
              A workout&apos;s details weren&apos;t saved. Open the workout and change its time or note to
              save it again.
            </li>
          ),
        )}
      </ul>
    </Dialog>
  );
}

function RefusedSet({ set, onSave }: { set: WorkoutSet; onSave: (fixed: WorkoutSet) => void }) {
  const exercise = getExercise(set.exerciseId);
  const name = exercise?.name ?? set.exerciseId;
  const [amount, setAmount] = React.useState<number | null>(set.reps);
  const [weightKg, setWeightKg] = React.useState<number | null>(set.weightKg);
  const measure = MEASURES[setMeasure(exercise, amount)];
  const fixed: WorkoutSet = { ...set, reps: amount, weightKg };
  const errors = validateSetEdit(fixed);
  const weightBad = !!validateSetEdit(set).weightKg;
  const ok = Object.keys(errors).length === 0;
  return (
    <li className="flex flex-col gap-3 rounded-lg bg-surface-2 p-3">
      <p className="text-sm font-semibold">
        {name}, set {set.setNumber}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Stepper
          size="md"
          label={`${measure.label}, ${name} set ${set.setNumber}`}
          unit={measure.unit}
          value={amount}
          min={0}
          max={measure.logMax}
          onValueChange={setAmount}
        />
        {weightBad ? (
          <Stepper
            size="md"
            label={`Weight in kg, ${name} set ${set.setNumber}`}
            unit="kg"
            value={weightKg}
            min={0}
            max={1000}
            precision={2}
            onValueChange={setWeightKg}
          />
        ) : null}
      </div>
      {!ok ? (
        <p className="text-sm text-warning" role="status">
          {errors.reps ?? errors.weightKg ?? errors.rir}
        </p>
      ) : null}
      <div>
        <Button size="sm" disabled={!ok} onClick={() => onSave(fixed)}>
          Save this set
        </Button>
      </div>
    </li>
  );
}

function describe(value: WorkoutSession | WorkoutSet): string {
  if ("setNumber" in value) {
    const name = getExercise(value.exerciseId)?.name ?? value.exerciseId;
    const load = value.weightKg !== null ? `${value.weightKg} kg` : "no weight";
    const reps = value.reps !== null ? `${value.reps} reps` : "no reps";
    return `${name}, set ${value.setNumber}: ${load} × ${reps}${value.completed ? ", done" : ", not done"}`;
  }
  return `${value.title}${value.completedAt ? ", finished" : ", in progress"}${value.notes ? `, note: ${value.notes}` : ""}`;
}

function ConflictDialog({
  open,
  onOpenChange,
  conflicts,
  onResolve,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  conflicts: PendingEntry[];
  onResolve: (key: string, keep: "mine" | "theirs") => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Choose which version to keep"
      description="These were changed on this device while offline and on another device too. Nothing has been overwritten."
      size="md"
    >
      <ul className="flex flex-col gap-4">
        {conflicts.map((entry) => {
          const mine =
            entry.op.kind === "session" ? entry.op.session : entry.op.kind === "set" ? entry.op.set : null;
          if (!mine || !entry.conflict) return null;
          return (
            <li key={entry.key} className="flex flex-col gap-2 rounded-lg bg-surface-2 p-3">
              <p className="text-sm">
                <span className="font-semibold">This device:</span> {describe(mine)}
              </p>
              <p className="text-sm">
                <span className="font-semibold">Other device:</span> {describe(entry.conflict.server)}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => onResolve(entry.key, "mine")}>
                  Keep this device&apos;s
                </Button>
                <Button size="sm" variant="secondary" onClick={() => onResolve(entry.key, "theirs")}>
                  Keep the other
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
