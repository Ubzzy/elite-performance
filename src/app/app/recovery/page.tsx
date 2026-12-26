import { HeartPulse } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Recovery" };

// Placeholder: replaced by the feature implementation.
export default function Page() {
  return (
    <>
      <PageHeader title="Recovery" description="Daily check-in, readiness estimate and supplements." />
      <EmptyState
        icon={HeartPulse}
        title="Recovery is being built"
        description="A 30-second check-in (sleep, energy, soreness, stress) will feed a readiness estimate and training advice."
      />
    </>
  );
}
