import type { Metadata } from "next";

import { ExerciseLibrary } from "@/components/training/exercise-library";

export const metadata: Metadata = { title: "Exercise library" };

export default function Page() {
  return <ExerciseLibrary />;
}
