import { Skeleton } from "@/components/ui/skeleton";

import { LogoMark } from "./logo";

/** Full-screen placeholder shown while the data store and profile resolve. */
export function AppSkeleton() {
  return (
    <div className="min-h-dvh bg-background" aria-busy="true">
      <span className="sr-only" role="status">
        Loading your training data…
      </span>
      <aside className="fixed inset-y-0 left-0 hidden w-[var(--sidebar-width)] flex-col gap-3 border-r border-border bg-surface p-4 md:flex">
        <div className="mb-4 flex items-center gap-2.5">
          <LogoMark />
          <Skeleton className="h-4 w-24" />
        </div>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </aside>
      <div className="md:pl-[var(--sidebar-width)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-9 w-64" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Skeleton className="h-40 md:col-span-2" />
            <Skeleton className="h-40" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
