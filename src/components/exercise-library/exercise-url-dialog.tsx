"use client";

import { useSearchParams } from "next/navigation";

import { ExerciseDetailDialog } from "@/components/training/exercise-detail-dialog";

import type { PlanAppearance } from "./filter";

export const EXERCISE_PARAM = "exercise";

export interface ExerciseUrlDialogProps {
  /**
   * Optimistic id while a URL update is in flight: a string opens that
   * exercise, null closes the dialog, undefined defers to the URL.
   */
  pendingId: string | null | undefined;
  onShow: (id: string | null) => void;
  usage: Map<string, PlanAppearance[]>;
}

/**
 * Exercise dialog driven by `?exercise=<id>`. It reads search params, so it
 * must render inside a <Suspense> boundary (Cache Components).
 */
export function ExerciseUrlDialog({ pendingId, onShow, usage }: ExerciseUrlDialogProps) {
  const searchParams = useSearchParams();
  const fromUrl = searchParams.get(EXERCISE_PARAM);
  const exerciseId = pendingId !== undefined ? pendingId : fromUrl || null;
  return (
    <ExerciseDetailDialog
      exerciseId={exerciseId}
      onOpenChange={(open) => {
        if (!open) onShow(null);
      }}
      onSelectExercise={onShow}
      planAppearances={exerciseId ? (usage.get(exerciseId) ?? []) : undefined}
    />
  );
}
