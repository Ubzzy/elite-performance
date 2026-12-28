"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { startDemo } from "@/lib/data/demo-mode";
import { cn } from "@/lib/utils";

/** Turns on demo mode, seeds sample data in this browser, then opens the app. */
export function DemoLauncher() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    startDemo()
      .then(() => {
        if (!cancelled) router.replace("/app");
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Something went wrong while preparing the demo.");
      });
    return () => {
      cancelled = true;
    };
  }, [router, attempt]);

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 text-center" role="alert">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
          <AlertTriangle className="size-7" aria-hidden="true" />
        </div>
        <h1 className="font-display text-[1.875rem] leading-[1.02] font-bold">
          Couldn&apos;t start the demo
        </h1>
        <p className="max-w-sm text-muted">
          {error} The demo stores sample data in this browser, so it needs local storage to be available
          (private browsing modes can block it).
        </p>
        <div className="flex gap-2">
          <Button
            onClick={() => {
              setError(null);
              setAttempt((a) => a + 1);
            }}
          >
            Try again
          </Button>
          <Link href="/" className={cn(buttonVariants({ variant: "secondary" }))}>
            Back home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center" role="status" aria-live="polite">
      <Loader2 className="size-8 animate-spin text-accent-ink" aria-hidden="true" />
      <h1 className="text-xl font-semibold">Preparing the demo…</h1>
      <p className="max-w-sm text-sm text-muted">
        Loading clearly labelled sample data into this browser. None of it is sent to a server.
      </p>
    </div>
  );
}
