"use client";

import { ArrowLeftRight, Undo2 } from "lucide-react";
import * as React from "react";

import { ExerciseThumb, hasDemo } from "@/components/exercise-demo/exercise-demo";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useDataStore } from "@/lib/data/provider";
import { getExercise, substitutesFor } from "@/lib/domain/training";
import { equipmentLabel, muscleLabel } from "@/lib/training/labels";

export interface SwapTarget {
  order: number;
  /** Exercise currently in the slot. */
  currentId: string;
  /** Exercise the plan called for (substitutes are based on this). */
  originalId: string;
}

export function SwapDialog({
  target,
  onClose,
  onSwap,
}: {
  target: SwapTarget | null;
  onClose: () => void;
  onSwap: (target: SwapTarget, newExerciseId: string) => Promise<void>;
}) {
  const { profile } = useDataStore();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const original = target ? getExercise(target.originalId) : undefined;
  const options = target
    ? substitutesFor(target.originalId, {
        equipment: profile?.equipment ?? [],
        limitations: profile?.limitations ?? [],
        limit: 8,
      }).filter((e) => e.id !== target.currentId)
    : [];
  const swapped = target && target.currentId !== target.originalId;

  async function choose(id: string) {
    if (!target) return;
    setBusyId(id);
    try {
      await onSwap(target, id);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(o) => !o && !busyId && onClose()}
      title="Swap exercise"
      description={
        original
          ? `Alternatives to ${original.name} that fit your equipment and the movements you'd like to avoid.`
          : undefined
      }
      footer={
        <Button variant="secondary" onClick={onClose} disabled={!!busyId}>
          Cancel
        </Button>
      }
    >
      <ul className="flex flex-col gap-2">
        {swapped && original ? (
          <li>
            <button
              type="button"
              disabled={!!busyId}
              onClick={() => choose(original.id)}
              className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-accent/30 bg-accent-soft px-4 py-2 text-left transition-colors hover:border-accent/60 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Undo2 className="size-4 shrink-0 text-accent-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Back to {original.name}</span>
                <span className="block text-xs text-muted">The exercise your plan called for</span>
              </span>
            </button>
          </li>
        ) : null}
        {options.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              disabled={!!busyId}
              aria-busy={busyId === e.id || undefined}
              onClick={() => choose(e.id)}
              className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-transparent bg-surface-2 px-4 py-2 text-left transition-colors hover:border-border-strong hover:bg-surface-3 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {hasDemo(e.id) ? (
                <span className="w-14 shrink-0 rounded-md bg-surface-3/60" aria-hidden="true">
                  <ExerciseThumb exerciseId={e.id} />
                </span>
              ) : (
                <ArrowLeftRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{e.name}</span>
                <span className="block text-xs text-subtle">
                  {e.primaryMuscles.map(muscleLabel).join(", ")} ·{" "}
                  {e.equipment.length > 0 ? e.equipment.map(equipmentLabel).join(", ") : "No equipment"}
                </span>
              </span>
              {busyId === e.id ? <span className="text-xs text-muted">Swapping…</span> : null}
            </button>
          </li>
        ))}
        {options.length === 0 && !swapped ? (
          <li className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">
            No alternatives match your equipment and preferences. You can add equipment in Settings.
          </li>
        ) : null}
      </ul>
      <p className="mt-3 text-xs text-subtle">
        The swap is saved with this workout, so your history shows what you actually did.
      </p>
    </Dialog>
  );
}
