import { Compass } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Set up your plan" };

// Placeholder: replaced by the feature implementation.
export default function Page() {
  return (
    <>
      <PageHeader
        title="Set up your plan"
        description="A few questions so your training and nutrition fit you."
      />
      <EmptyState
        icon={Compass}
        title="Onboarding is being built"
        description="Goal, experience, schedule, equipment and any movements to avoid, then your first plan is generated."
      />
    </>
  );
}
