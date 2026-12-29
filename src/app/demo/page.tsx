import type { Metadata } from "next";

import { DemoLauncher } from "@/components/marketing/demo-launcher";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Demo",
  description: `Explore ${APP_NAME} with sample data stored only in your browser.`,
  robots: { index: false },
};

export default function DemoPage() {
  return (
    <main id="main-content" className="flex min-h-dvh items-center justify-center px-4">
      <DemoLauncher />
    </main>
  );
}
