import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingBlock } from "@/components/training/page-state";
import { HistoryView } from "@/components/training/history-view";
import { TrainingNav } from "@/components/training/training-nav";

export const metadata: Metadata = { title: "Workout history" };

/** /app/training/history (list) and ?session=<id> (read-only detail). */
export default function Page() {
  return (
    <>
      <TrainingNav />
      <Suspense fallback={<LoadingBlock label="Loading your workouts" rows={5} />}>
        <HistoryView />
      </Suspense>
    </>
  );
}
