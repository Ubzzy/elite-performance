import { Settings } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Settings" };

// Placeholder: replaced by the feature implementation.
export default function Page() {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Profile, units, dashboard modules, privacy, export and deletion."
      />
      <EmptyState
        icon={Settings}
        title="Settings are being built"
        description="You'll be able to edit your profile, choose units, hide dashboard modules, export your data and delete it."
      />
    </>
  );
}
