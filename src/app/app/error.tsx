"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error && typeof error === "object" && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center" role="alert">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
        <AlertTriangle className="size-7" aria-hidden="true" />
      </div>
      <h1 className="font-display text-[1.875rem] leading-[1.02] font-bold">Something went wrong</h1>
      <p className="text-muted">
        This screen hit an unexpected error. Your saved data is safe. Try again, or head back to the
        dashboard.
      </p>
      {digest ? <p className="tabular text-xs text-subtle">Reference: {digest}</p> : null}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>
          <RotateCcw aria-hidden="true" />
          Try again
        </Button>
        <Link href="/app" className={cn(buttonVariants({ variant: "secondary" }))}>
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
