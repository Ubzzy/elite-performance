import type { Metadata } from "next";

import { ReviewView } from "@/components/review/review-view";

export const metadata: Metadata = { title: "Weekly review" };

/** /app/review: one screen for how the week went and what to change next week. */
export default function Page() {
  return <ReviewView />;
}
