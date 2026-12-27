import { WifiOff } from "lucide-react";
import type { Metadata } from "next";

import { Wordmark } from "@/components/app/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { RetryButton } from "./retry-button";

export const metadata: Metadata = { title: "Offline", robots: { index: false, follow: false } };

/**
 * Shown by the service worker for a page that isn't stored on this device yet.
 * Plain links (not client navigation) so the worker serves the stored pages.
 */
export default function OfflinePage() {
  return (
    <main
      id="main-content"
      className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center"
    >
      <Wordmark />
      <div className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
        <WifiOff className="size-7" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[2.25rem] leading-[1.02] font-bold uppercase">
          You&apos;re offline
        </h1>
        <p className="max-w-md text-muted">
          This page isn&apos;t saved on this device yet. Your workout, plan and dashboard still open without a
          signal, and sets you log are kept here until you&apos;re back online.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <a href="/app/training" className={cn(buttonVariants())}>
          Open my plan
        </a>
        <a href="/app" className={cn(buttonVariants({ variant: "secondary" }))}>
          Dashboard
        </a>
        <RetryButton />
      </div>
    </main>
  );
}
