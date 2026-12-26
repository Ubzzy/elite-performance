import type { Metadata } from "next";
import { Suspense } from "react";

import { ProgressView } from "@/components/progress/progress-view";
import { TabSkeleton } from "@/components/progress/shared";

export const metadata: Metadata = { title: "Progress" };

/** Tabs and the date range live in the query string (?tab=body&range=12w), so the route stays static. */
export default function Page() {
  return (
    <Suspense fallback={<TabSkeleton />}>
      <ProgressView />
    </Suspense>
  );
}
