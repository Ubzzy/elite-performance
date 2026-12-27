"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_SUPPLEMENT_DOSES, SUPPLEMENT_INFO } from "@/lib/domain/supplements";
import type { SupplementKind, UserSupplement } from "@/lib/types";

export type SupplementDraft = Pick<UserSupplement, "kind" | "name" | "dose" | "reminder">;

export const SUPPLEMENT_KINDS: readonly SupplementKind[] = [
  "protein",
  "creatine",
  "electrolytes",
  "caffeine",
  "vitamin_mineral",
  "other",
];

export function defaultDraft(kind: SupplementKind): SupplementDraft {
  return {
    kind,
    name: kind === "other" ? "" : SUPPLEMENT_INFO[kind].title,
    dose: DEFAULT_SUPPLEMENT_DOSES[kind],
    reminder: kind === "creatine",
  };
}

export interface SupplementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Existing supplement when editing. */
  editing: UserSupplement | null;
  initial: SupplementDraft;
  onSave: (draft: SupplementDraft) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export function SupplementDialog(props: SupplementDialogProps) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={props.editing ? "Edit supplement" : "Add supplement"}
      description="Only track what you already take or have chosen to try."
    >
      {props.open ? <SupplementForm {...props} /> : null}
    </Dialog>
  );
}

function SupplementForm({ onOpenChange, editing, initial, onSave, onDelete }: SupplementDialogProps) {
  const id = React.useId();
  const [draft, setDraft] = React.useState<SupplementDraft>(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<"save" | "delete" | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  function changeKind(kind: SupplementKind) {
    setDraft((d) => {
      const prevDefault = defaultDraft(d.kind);
      const next = defaultDraft(kind);
      // Swap in the new defaults only where the user hasn't typed their own.
      return {
        ...d,
        kind,
        name: d.name.trim() === "" || d.name === prevDefault.name ? next.name : d.name,
        dose: d.dose.trim() === "" || d.dose === prevDefault.dose ? next.dose : d.dose,
      };
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) {
      setError("Give it a name, e.g. the product or ingredient.");
      return;
    }
    setError(null);
    setBusy("save");
    try {
      await onSave({ ...draft, name: draft.name.trim().slice(0, 80), dose: draft.dose.trim().slice(0, 120) });
      onOpenChange(false);
    } catch {
      // Caller shows the error.
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!onDelete) return;
    setBusy("delete");
    try {
      await onDelete();
      onOpenChange(false);
    } catch {
      // Caller shows the error.
    } finally {
      setBusy(null);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-kind`}>Type</Label>
        <Select
          id={`${id}-kind`}
          value={draft.kind}
          onChange={(e) => changeKind(e.target.value as SupplementKind)}
          options={SUPPLEMENT_KINDS.map((k) => ({ value: k, label: SUPPLEMENT_INFO[k].title }))}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>Name</Label>
        <Input
          id={`${id}-name`}
          value={draft.name}
          maxLength={80}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-name-err` : undefined}
          data-autofocus
        />
        <FieldError id={`${id}-name-err`}>{error}</FieldError>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-dose`} optional>
          Dose
        </Label>
        <Input
          id={`${id}-dose`}
          value={draft.dose}
          maxLength={120}
          onChange={(e) => setDraft((d) => ({ ...d, dose: e.target.value }))}
          aria-describedby={`${id}-dose-hint`}
        />
        <FieldHint id={`${id}-dose-hint`}>
          A common amount, not a prescription. Follow the label or a professional&apos;s advice.
        </FieldHint>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-transparent bg-surface-2/60 px-4 py-3">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor={`${id}-reminder`}>Gentle reminder</Label>
          <p className="text-xs text-muted">Shows on your dashboard until ticked off. No notifications.</p>
        </div>
        <Switch
          id={`${id}-reminder`}
          checked={draft.reminder}
          onCheckedChange={(v) => setDraft((d) => ({ ...d, reminder: v }))}
        />
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
        {editing && onDelete ? (
          confirmDelete ? (
            <Button
              variant="danger"
              onClick={() => void remove()}
              loading={busy === "delete"}
              disabled={busy !== null}
            >
              Confirm remove
            </Button>
          ) : (
            <Button
              variant="ghost"
              className="text-danger hover:text-danger"
              onClick={() => setConfirmDelete(true)}
            >
              Remove
            </Button>
          )
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={busy === "save"} disabled={busy !== null}>
            {editing ? "Save changes" : "Add supplement"}
          </Button>
        </div>
      </div>
    </form>
  );
}
