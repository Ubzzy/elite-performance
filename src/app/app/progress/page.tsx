import { LineChart } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Progress" };

// Placeholder: replaced by the feature implementation.
export default function Page() {
  return (
    <>
      <PageHeader title="Progress" description="Strength, body measurements and consistency over time." />
      <EmptyState
        icon={LineChart}
        title="Progress is being built"
        description="Strength trends, personal records, body measurements and muscle-group coverage will appear here."
      />
    </>
  );
}
