"use client";

import { ArrowRight, Timer } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { getExercise } from "@/lib/domain/training";
import { weekdayLabel } from "@/lib/training/labels";
import { SESSION_LENGTH_PRESETS, fitSessionLength, sessionLengthChanges } from "@/lib/training/plan-edits";
import { formatMinutes } from "@/lib/training/workout";
import type { Experience, TrainingPlan } from "@/lib/types";

type Preset = `${(typeof SESSION_LENGTH_PRESETS)[number]}`;

const PRESET_OPTIONS = SESSION_LENGTH_PRESETS.map((m) => ({ value: `${m}` as Preset, label: `${m} min` }));

/** The preset closest to `minutes` (ties go to the shorter one). */
function nearestPreset(minutes: number | null): Preset {
  if (!minutes) return "60";
  let best: number = SESSION_LENGTH_PRESETS[0];
  for (const m of SESSION_LENGTH_PRESETS) if (Math.abs(m - minutes) < Math.abs(best - minutes)) best = m;
  return `${best}` as Preset;
}

export interface SessionLengthCardProps {
  plan: TrainingPlan;
  experience: Experience;
  /** The session length the editor currently checks against (profile value, or the last one applied). */
  targetMinutes: number | null;
  /** The profile's usual session length, for the note about new plans. */
  profileMinutes: number | null;
  onApply: (next: TrainingPlan, minutes: number) => void;
}

/**
 * Choose a session length and preview how every training session changes
 * before re-fitting the plan to it. Nothing is stored until the plan is saved.
 */
export function SessionLengthCard({
  plan,
  experience,
  targetMinutes,
  profileMinutes,
  onApply,
}: SessionLengthCardProps) {
  const [choice, setChoice] = React.useState<Preset>(() => nearestPreset(targetMinutes));
  const minutes = Number(choice);
  const next = React.useMemo(
    () => fitSessionLength(plan, minutes, { experience }),
    [plan, minutes, experience],
  );
  const changes = React.useMemo(() => (next === plan ? [] : sessionLengthChanges(plan, next)), [plan, next]);
  const changed = changes.filter(
    (c) => c.afterMinutes !== c.beforeMinutes || c.setsAfter !== c.setsBefore || c.removed.length > 0,
  );
  const previewId = "plan-edit-session-length-preview";

  return (
    <Card className="mb-5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Timer className="size-5 text-muted" aria-hidden="true" />
          Session length
        </CardTitle>
        <CardDescription>
          Fit every training session to a new length. Your exercises stay; sets are trimmed or added with the
          same rules your plan was built with, and the extra time goes to muscles below their weekly range.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Segmented<Preset>
          label="Session length"
          options={PRESET_OPTIONS}
          value={choice}
          onValueChange={setChoice}
          className="flex w-full flex-wrap sm:inline-flex sm:w-auto"
        />

        <div id={previewId} aria-live="polite" className="text-sm">
          {next === plan ? (
            <p className="text-muted">
              Your sessions already fit about {formatMinutes(minutes)}. Nothing to change.
            </p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label={`Changes at ${minutes} minutes`}>
              {changed.map((c) => (
                <li key={c.dayKey} className="rounded-lg border border-transparent bg-surface px-3 py-2">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-foreground">
                      {c.title}
                      <span className="font-normal text-muted"> · {weekdayLabel(c.weekday)}</span>
                    </span>
                    <span className="tabular ml-auto inline-flex items-center gap-1.5 text-muted">
                      about {formatMinutes(c.beforeMinutes)}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                      <span className="sr-only">to</span>
                      <span className="font-semibold text-foreground">{formatMinutes(c.afterMinutes)}</span>
                    </span>
                  </p>
                  <p className="tabular mt-0.5 text-xs text-muted">
                    {c.setsBefore} → {c.setsAfter} working sets
                    {c.removed.length > 0
                      ? ` · drops ${c.removed.map((id) => getExercise(id)?.name ?? id).join(", ")}`
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={next === plan}
            aria-describedby={previewId}
            onClick={() => onApply(next, minutes)}
          >
            Fit sessions to {minutes} min
          </Button>
          {profileMinutes !== null && profileMinutes !== minutes ? (
            <p className="text-xs text-subtle">
              Your profile still says {formatMinutes(profileMinutes)}; change it in Settings if new plans
              should use this length too.
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
