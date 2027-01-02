"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { Stepper } from "@/components/ui/stepper";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { assessReadiness } from "@/lib/domain/recovery";
import {
  CHECKIN_SCALES,
  READINESS_LABEL,
  type CheckinDraft,
  type ScaleKey,
} from "@/lib/nutrition-ui/recovery";
import type { RecoveryCheckin } from "@/lib/types";

export interface CheckinFormProps {
  initial: CheckinDraft;
  /** Earlier check-ins, for the live estimate's trend adjustment. */
  recent: RecoveryCheckin[];
  editing: boolean;
  onSubmit: (draft: CheckinDraft) => Promise<void>;
  onCancel?: () => void;
}

const VALUES = ["1", "2", "3", "4", "5"] as const;
type V = (typeof VALUES)[number];

/** A sub-30-second check-in: one stepper, four taps (all required), one switch. */
export function CheckinForm({ initial, recent, editing, onSubmit, onCancel }: CheckinFormProps) {
  const id = React.useId();
  const [draft, setDraft] = React.useState<CheckinDraft>(initial);
  const [noteOpen, setNoteOpen] = React.useState(!!initial.note);
  const [saving, setSaving] = React.useState(false);
  // A new check-in starts with nothing chosen, so an untouched rating is never
  // saved as if it were an answer. Editing starts from the saved answers.
  const [chosen, setChosen] = React.useState<ReadonlySet<ScaleKey>>(
    () => new Set(editing ? CHECKIN_SCALES.map((s) => s.key) : []),
  );
  const complete = chosen.size === CHECKIN_SCALES.length;
  const left = CHECKIN_SCALES.length - chosen.size;

  const preview = assessReadiness(draft, recent);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) return;
    setSaving(true);
    try {
      await onSubmit(draft);
    } catch {
      // Caller shows the error; keep the draft.
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <Stepper
        label="Sleep last night"
        value={draft.sleepHours}
        onValueChange={(v) => setDraft((d) => ({ ...d, sleepHours: v }))}
        step={0.5}
        min={0}
        max={16}
        unit="h"
        size="md"
      />

      {CHECKIN_SCALES.map((scale) => {
        const value = draft[scale.key];
        const picked = chosen.has(scale.key);
        return (
          <div key={scale.key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-muted" aria-hidden="true">
                {scale.label}
              </span>
              <span className="text-sm font-semibold text-foreground" aria-hidden="true">
                {picked ? (
                  scale.labels[value - 1]
                ) : (
                  <span className="font-normal text-subtle">Not chosen</span>
                )}
              </span>
            </div>
            <Segmented<V>
              label={`${scale.label}, 1 ${scale.labels[0]} to 5 ${scale.labels[4]}`}
              block
              value={(picked ? String(value) : "") as V}
              onValueChange={(v) => {
                setDraft((d) => ({ ...d, [scale.key]: Number(v) }));
                setChosen((prev) => new Set(prev).add(scale.key));
              }}
              options={VALUES.map((v, i) => ({
                value: v,
                label: v,
                ariaLabel: `${v}, ${scale.labels[i]}`,
              }))}
            />
            <div className="flex justify-between text-xs text-subtle" aria-hidden="true">
              <span>{scale.labels[0]}</span>
              <span>{scale.labels[4]}</span>
            </div>
          </div>
        );
      })}

      <div className="flex items-center justify-between gap-4 rounded-lg border border-transparent bg-surface-2/60 px-4 py-3">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor={`${id}-pain`}>Pain beyond normal soreness</Label>
          <p className="text-xs text-muted">Sharp, joint or injury-like pain, not usual muscle soreness.</p>
        </div>
        <Switch
          id={`${id}-pain`}
          checked={draft.painFlag}
          onCheckedChange={(v) => setDraft((d) => ({ ...d, painFlag: v }))}
        />
      </div>

      {noteOpen ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-note`} optional>
            Note
          </Label>
          <Textarea
            id={`${id}-note`}
            rows={2}
            maxLength={500}
            value={draft.note ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
            placeholder="Anything worth remembering, e.g. late night, travel"
          />
        </div>
      ) : (
        <div>
          <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setNoteOpen(true)}>
            Add a note (optional)
          </Button>
        </div>
      )}

      <p className="text-sm text-muted" aria-live="polite">
        {complete ? (
          <>
            Estimated readiness:{" "}
            <span className="tabular font-semibold text-foreground">{preview.score}</span> ·{" "}
            {READINESS_LABEL[preview.level]}
          </>
        ) : (
          `Choose ${left === 1 ? "the last rating" : `${left} more ratings`} to see your readiness estimate.`
        )}
      </p>

      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        {onCancel ? (
          <Button variant="ghost" size="lg" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button
          type="submit"
          size="lg"
          block
          loading={saving}
          disabled={!complete}
          className="sm:w-auto sm:flex-1"
        >
          {editing ? "Update check-in" : "Save check-in"}
        </Button>
      </div>
    </form>
  );
}
