import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingBlock } from "@/components/training/page-state";
import { TrainingNav } from "@/components/training/training-nav";
import { WorkoutPage } from "@/components/training/workout-page";

export const metadata: Metadata = { title: "Workout" };

/** /app/training/workout?session=<id> (log or review) or ?day=<dayKey> (start new). */
export default function Page() {
  return (
    <>
      <TrainingNav />
      {/* The query string is only known in the browser, so the logger renders inside Suspense. */}
      <Suspense fallback={<LoadingBlock label="Opening your workout" rows={4} />}>
        <WorkoutPage />
      </Suspense>
    </>
  );
}
