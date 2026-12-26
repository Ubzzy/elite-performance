import { Dumbbell } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Training" };

// Placeholder: replaced by the feature implementation.
export default function Page() {
  return (
    <>
      <PageHeader
        title="Training"
        description="Your personalized plan, today's session and exercise history."
      />
      <EmptyState
        icon={Dumbbell}
        title="Training is being built"
        description="Your weekly plan, fast set logging with previous performance and progression suggestions will live here."
      />
    </>
  );
}
