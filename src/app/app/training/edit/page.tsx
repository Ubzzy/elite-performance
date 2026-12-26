import type { Metadata } from "next";

import { PlanEditor } from "@/components/plan-editor/plan-editor";
import { TrainingNav } from "@/components/training/training-nav";

export const metadata: Metadata = { title: "Edit plan" };

/** /app/training/edit: hand-edit the active plan (exercises, prescriptions, weekdays). */
export default function Page() {
  return (
    <>
      <TrainingNav />
      <PlanEditor />
    </>
  );
}
