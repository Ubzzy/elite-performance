import { UtensilsCrossed } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Nutrition" };

// Placeholder: replaced by the feature implementation.
export default function Page() {
  return (
    <>
      <PageHeader title="Nutrition" description="Estimated targets, quick logging and saved meals." />
      <EmptyState
        icon={UtensilsCrossed}
        title="Nutrition is being built"
        description="Calorie and macro targets (clearly labelled as estimates), one-tap saved meals and water tracking are on the way."
      />
    </>
  );
}
