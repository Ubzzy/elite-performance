import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { CoachView } from "@/components/coach/coach-view";

export const metadata: Metadata = { title: "AI Coach" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="AI Coach"
        description="Ask about your training, recovery and nutrition. Answers use only your own logged data. General guidance, not medical advice."
      />
      <CoachView />
    </>
  );
}
