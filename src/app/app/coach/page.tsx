import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { CoachView } from "@/components/coach/coach-view";

export const metadata: Metadata = { title: "Coach" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Coach"
        description="Ask about your training, recovery and nutrition. Answers use only your own logged data. General guidance, not medical advice."
      />
      <CoachView />
    </>
  );
}
