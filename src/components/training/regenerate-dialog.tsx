"use client";

import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

export type RegenerateMode = "regenerate" | "restart" | "update";

const COPY: Record<RegenerateMode, { title: string; description: string; confirm: string }> = {
  regenerate: {
    title: "Regenerate your plan?",
    description:
      "We'll build a fresh week from your current profile: goal, schedule, session length, equipment and movements to avoid.",
    confirm: "Regenerate",
  },
  restart: {
    title: "Restart your program?",
    description:
      "We'll build a fresh plan from your current profile and start it this week. If the program is paused, restarting also resumes it.",
    confirm: "Restart program",
  },
  update: {
    title: "Update your plan?",
    description: "Your profile changed, so we'll build a new plan that matches it.",
    confirm: "Update my plan",
  },
};

/**
 * Confirmation before replacing the active plan with a newly generated one.
 * When the current plan was edited by hand, it warns that those edits will be
 * replaced and offers "Keep my edited plan" as the safe choice.
 */
export function RegenerateDialog({
  open,
  onOpenChange,
  mode,
  customized,
  busy,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: RegenerateMode;
  customized: boolean;
  busy: boolean;
  onConfirm: () => void;
}) {
  const copy = COPY[mode];
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !busy && onOpenChange(o)}
      title={customized ? "Replace your edited plan?" : copy.title}
      description={copy.description}
      size="sm"
      footer={
        customized ? (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Keep my edited plan
            </Button>
            <Button variant="danger" onClick={onConfirm} loading={busy}>
              Replace my edits
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={onConfirm} loading={busy}>
              {copy.confirm}
            </Button>
          </>
        )
      }
    >
      {customized ? (
        <p className="mb-3 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span>
            You&apos;ve edited this plan by hand. A new plan replaces your manual edits: exercise choices,
            sets, reps, rest and day changes.
          </span>
        </p>
      ) : null}
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
        <li>Your workout history, sets and personal records are kept.</li>
        <li>The current plan is archived and the new one becomes active.</li>
        {mode !== "update" ? (
          <li>Changed your schedule or equipment? Update your profile in Settings first.</li>
        ) : null}
      </ul>
    </Dialog>
  );
}
