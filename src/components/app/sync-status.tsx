"use client";

import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useStore } from "@/lib/data/provider";
import { getExercise } from "@/lib/domain/training";
import {
  conflictsFor,
  pendingFor,
  PENDING_KEY,
  resolveConflict,
  type PendingEntry,
} from "@/lib/training/pending-queue";
import { flushWithLock } from "@/lib/training/sync-runner";
import { browserStorage } from "@/lib/training/use-workout-sync";
import type { WorkoutSession, WorkoutSet } from "@/lib/types";
import { cn } from "@/lib/utils";

const RETRY_MS = 30_000;

interface Summary {
  pending: number;
  conflicts: PendingEntry[];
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
  const [summary, setSummary] = React.useState<Summary>({ pending: 0, conflicts: [], online: true });
  const [reviewing, setReviewing] = React.useState(false);

  const refresh = React.useCallback(() => {
    const s = browserStorage();
    setSummary({
      pending: pendingFor(s, userId).length,
      conflicts: conflictsFor(s, userId),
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
  const { pending, conflicts, online } = summary;
  const waiting = pending - conflicts.length;

  return (
    <>
      {conflicts.length > 0 || (!hidden && (waiting > 0 || !online)) ? (
        <div
          role="status"
          className={cn(
            "flex min-h-10 items-center gap-2 px-4 text-sm sm:px-6",
            conflicts.length > 0 ? "bg-warning-soft text-foreground" : "bg-surface text-muted",
          )}
        >
          {conflicts.length > 0 ? (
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
          ) : !online ? (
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
