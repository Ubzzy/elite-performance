import { Bot } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "AI Coach" };

// Placeholder: replaced by the feature implementation.
export default function Page() {
  return (
    <>
      <PageHeader
        title="AI Coach"
        description="Rule-based insights, plus optional AI answers when you opt in."
      />
      <EmptyState
        icon={Bot}
        title="The coach is being built"
        description="Insights from your own data work without AI. AI answers are optional and only use a summarized context you consent to share."
      />
    </>
  );
}
