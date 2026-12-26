import { LayoutDashboard } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/app/page-header";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

// Placeholder: replaced by the feature implementation.
export default function Page() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Your day at a glance: today's session, recovery, nutrition and progress."
      />
      <EmptyState
        icon={LayoutDashboard}
        title="The dashboard is being built"
        description="Soon this will show today's workout or rest-day advice, your readiness, protein and calorie progress, and one useful coaching insight."
        action={
          <Link href="/app/recovery" className={cn(buttonVariants({ variant: "secondary" }))}>
            Open recovery
          </Link>
        }
      />
    </>
  );
}
