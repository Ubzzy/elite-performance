import type { Metadata } from "next";
import { Suspense } from "react";

import { MusclePage, MusclePageSkeleton } from "@/components/muscle-map/muscle-page";
import { TrainingNav } from "@/components/training/training-nav";

export const metadata: Metadata = {
  title: "Muscle map",
  description: "Interactive front and back muscle map of your weekly training volume.",
};

/** /app/training/muscles, with ?range=this_week|last_7|last_30 and ?muscle=<id>. */
export default function Page() {
  return (
    <>
      <TrainingNav />
      <Suspense fallback={<MusclePageSkeleton />}>
        <MusclePage />
      </Suspense>
    </>
  );
}
