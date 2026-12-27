"use client";

import { Check } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { PlanChange, Recommendation } from "@/lib/domain/coach/week";

function changeKey(c: PlanChange): string {
  return `${c.dayKey}:${c.exerciseIndex}:${c.exerciseId}`;
}

/**
 * Shows exactly what a suggestion would change in the plan, one row per
 * exercise, each with its own checkbox. Nothing is saved until Apply.
 */
export function ApplyChangesDialog({
  recommendation,
  busy,
  onCancel,
  onApply,
}: {
  recommendation: Recommendation | null;
  busy: boolean;
  onCancel: () => void;
  onApply: (chosen: PlanChange[]) => void;
}) {
  const [off, setOff] = React.useState<Set<string>>(new Set());
  const [shownFor, setShownFor] = React.useState<string | null>(null);
  const id = recommendation?.id ?? null;
  // Fresh selection each time a suggestion is opened (derived state, no effect).
  if (id !== shownFor) {
    setShownFor(id);
    setOff(new Set());
  }
  const changes = recommendation?.changes ?? [];
  const chosen = changes.filter((c) => !off.has(changeKey(c)));

  return (
    <Dialog
      open={!!recommendation}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title={recommendation?.title ?? "Review the change"}
      description="This changes your plan from your next workout on. Logged workouts stay as they are, and you can undo it from the weekly review."
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => onApply(chosen)} loading={busy} disabled={chosen.length === 0}>
            <Check aria-hidden="true" />
            {chosen.length === changes.length
              ? "Apply to my plan"
              : `Apply ${chosen.length} of ${changes.length}`}
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted">{recommendation?.reason}</legend>
        {changes.map((c) => {
          const key = changeKey(c);
          const checked = !off.has(key);
          return (
            <label
              key={key}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-transparent bg-surface-2/60 px-4 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-[var(--color-accent)]"
                checked={checked}
                onChange={(e) =>
                  setOff((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-foreground">{c.exerciseName}</span>
                <span className="text-xs text-muted">{c.dayTitle}</span>
              </span>
              <span className="tabular shrink-0 text-sm text-foreground">
                <span className="sr-only">
                  from {c.from} to {c.to} sets
                </span>
                <span aria-hidden="true">
                  {c.from} → <span className="font-semibold">{c.to}</span> sets
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>
    </Dialog>
  );
}
