import type { Metadata } from "next";

import { SupplementsView } from "@/components/supplements/supplements-view";

export const metadata: Metadata = { title: "Supplements" };

export default function Page() {
  return <SupplementsView />;
}
