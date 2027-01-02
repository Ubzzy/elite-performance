"use client";

import { RotateCcw, UserPlus } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { useDataStore } from "@/lib/data/provider";
import { cn } from "@/lib/utils";

/** Persistent notice that the visitor is looking at sample data. */
export function DemoBanner({ glass = false }: { glass?: boolean }) {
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
        className={cn(
          "border-b border-border/60 text-sm",
          glass
            ? "on-scene relative z-10 bg-background/35 backdrop-blur-md backdrop-saturate-150"
            : "bg-surface",
        )}
      >
        <div className="mx-auto flex h-10 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <p className="flex min-w-0 flex-1 items-center gap-2 text-muted">
            <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-secondary" />
            <span className="truncate">
              <strong className="font-semibold text-foreground">Demo mode</strong>
              <span className="hidden sm:inline"> · sample data stored only in this browser</span>
            </span>
          </p>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="-my-1 inline-flex h-10 items-center gap-1.5 rounded-md px-2 font-medium text-muted hover:text-foreground"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Reset<span className="hidden sm:inline"> demo</span>
          </button>
          <Link
            href="/login"
            className="-my-1 -mr-2 inline-flex h-10 items-center gap-1.5 rounded-md px-2 font-semibold text-accent-ink hover:text-accent-hover"
          >
            <UserPlus className="size-4" aria-hidden="true" />
            <span className="sm:hidden">Sign up</span>
            <span className="hidden sm:inline">Create account</span>
          </Link>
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
