"use client";

import { FlaskConical, RotateCcw, UserPlus } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { useDataStore } from "@/lib/data/provider";
import { cn } from "@/lib/utils";

/** Persistent notice that the visitor is looking at sample data. */
export function DemoBanner() {
  const { resetDemo } = useDataStore();
  const toast = useToast();
  const [confirming, setConfirming] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  async function onReset() {
    setBusy(true);
    try {
      await resetDemo();
      setConfirming(false);
      toast.success("Demo reset", "Fresh sample data is loaded.");
    } catch (err) {
      toast.error("Couldn't reset the demo", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div
        role="region"
        aria-label="Demo mode"
        className="border-b border-secondary/25 bg-secondary-soft text-sm text-foreground"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
          <p className="flex min-w-0 flex-1 items-center gap-2">
            <FlaskConical className="size-4 shrink-0 text-secondary" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Demo mode</strong>
              <span className="hidden text-muted sm:inline"> · sample data stored only in this browser</span>
            </span>
          </p>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
              <RotateCcw aria-hidden="true" />
              <span className="sm:hidden">Reset</span>
              <span className="hidden sm:inline">Reset demo</span>
            </Button>
            <Link href="/login" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              <UserPlus aria-hidden="true" />
              <span className="sm:hidden">Sign up</span>
              <span className="hidden sm:inline">Create account</span>
            </Link>
          </div>
        </div>
      </div>
      <Dialog
        open={confirming}
        onOpenChange={(open) => !busy && setConfirming(open)}
        title="Reset the demo?"
        description="This erases everything you changed in demo mode on this browser and reloads the original sample data."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
              Keep my changes
            </Button>
            <Button variant="danger" onClick={() => void onReset()} loading={busy}>
              Reset demo
            </Button>
          </>
        }
      />
    </>
  );
}
