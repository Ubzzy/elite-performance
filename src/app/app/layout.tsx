import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AppShell } from "@/components/app/app-shell";
import { AppSkeleton } from "@/components/app/app-skeleton";
import { APP_NAME } from "@/lib/brand";
import { DataStoreProvider } from "@/lib/data/provider";

export const metadata: Metadata = {
  title: { template: `%s · ${APP_NAME}`, default: "Dashboard" },
  // Personal app screens have nothing for search engines.
  robots: { index: false, follow: false },
};

/**
 * /app/* is client-rendered against the DataStore. The provider lives here,
 * not in the root layout, so marketing pages stay fully static. The Suspense
 * boundary gives the static shell a skeleton while client-only state resolves.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <DataStoreProvider>
      <Suspense fallback={<AppSkeleton />}>
        <AppShell>{children}</AppShell>
      </Suspense>
    </DataStoreProvider>
  );
}
