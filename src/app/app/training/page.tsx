import type { Metadata } from "next";

import { PlanView } from "@/components/training/plan-view";

export const metadata: Metadata = { title: "Training" };

export default function TrainingPage() {
  return <PlanView />;
}
