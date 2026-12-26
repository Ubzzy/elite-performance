import type { Metadata } from "next";

import { DemoLauncher } from "@/components/marketing/demo-launcher";

export const metadata: Metadata = {
  title: "Demo",
  description: "Explore ELITE PERFORMANCE with sample data stored only in your browser.",
  robots: { index: false },
};

export default function DemoPage() {
  return (
    <main id="main-content" className="flex min-h-dvh items-center justify-center px-4">
      <DemoLauncher />
    </main>
  );
}
