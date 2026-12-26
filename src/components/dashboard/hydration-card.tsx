"use client";

import { Check, Droplets, Pill, Plus } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import { formatVolume } from "@/lib/domain/units";
import type { DailyLog, UnitSystem, UserSupplement } from "@/lib/types";
import { cn } from "@/lib/utils";

import { ModuleCard } from "./module-card";

const STEP_ML = 250;

export interface HydrationCardProps {
  initialLog: DailyLog;
  supplements: UserSupplement[];
  waterTargetMl: number;
  units: UnitSystem;
  className?: string;
}

/**
 * Water and supplements for today. Updates are optimistic and saved in order
 * (each save carries the full day), so quick taps never lose an update.
 */
export function HydrationCard({
  initialLog,
  supplements,
  waterTargetMl,
  units,
  className,
}: HydrationCardProps) {
  const store = useStore();
  const toast = useToast();
  const [log, setLog] = React.useState(initialLog);
  const chain = React.useRef<Promise<unknown>>(Promise.resolve());
  const lastSaved = React.useRef(initialLog);

  function commit(next: DailyLog) {
    setLog(next);
    chain.current = chain.current.then(async () => {
      try {
        lastSaved.current = await store.saveDailyLog(next);
      } catch {
        setLog(lastSaved.current);
        toast.error("Couldn't save", "Check your connection and try again.");
      }
    });
  }

  const pct = waterTargetMl > 0 ? Math.round((log.waterMl / waterTargetMl) * 100) : 0;
  const reminders = supplements.filter((s) => s.reminder && !log.supplementsTaken.includes(s.id));

  return (
    <ModuleCard title="Water & supplements" icon={Droplets} tone="secondary" className={className}>
      <div className="flex flex-1 flex-col gap-5">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-end justify-between gap-3">
            <p className="tabular text-2xl font-bold tracking-tight">
              {formatVolume(log.waterMl, units)}
              <span className="ml-1.5 text-sm font-medium text-muted">
                of {formatVolume(waterTargetMl, units)}
              </span>
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => commit({ ...log, waterMl: log.waterMl + STEP_ML })}
              aria-label={`Add ${formatVolume(STEP_ML, units)} of water`}
            >
              <Plus aria-hidden="true" />
              {formatVolume(STEP_ML, units)}
            </Button>
          </div>
          <Progress
            value={log.waterMl}
            max={waterTargetMl}
            tone="secondary"
            label="Water today"
            valueText={`${formatVolume(log.waterMl, units)} of ${formatVolume(waterTargetMl, units)}`}
          />
          <p className="text-xs text-muted">
            {pct >= 100
              ? "Target reached. Nice work."
              : "A glass with each meal and one around training gets most of the way."}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted">Supplements</p>
            <Link href="/app/supplements" className="text-xs font-semibold text-muted hover:text-foreground">
              Manage
            </Link>
          </div>
          {supplements.length === 0 ? (
            <p className="text-sm text-muted">
              None set up. Supplements are optional; food and sleep come first.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {supplements.map((s) => {
                const taken = log.supplementsTaken.includes(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-pressed={taken}
                      onClick={() =>
                        commit({
                          ...log,
                          supplementsTaken: taken
                            ? log.supplementsTaken.filter((x) => x !== s.id)
                            : [...log.supplementsTaken, s.id],
                        })
                      }
                      className={cn(
                        "flex min-h-11 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                        taken
                          ? "border-success/30 bg-success-soft"
                          : "border-border bg-surface-2/60 hover:border-border-strong",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-md border",
                          taken ? "border-success bg-success text-background" : "border-border-strong",
                        )}
                      >
                        {taken ? <Check className="size-4" /> : <Pill className="size-3.5 text-subtle" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{s.name}</span>
                        <span className="block text-xs text-muted">{s.dose}</span>
                      </span>
                      <span className="text-xs text-muted">{taken ? "Taken" : "Tap when taken"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {reminders.length > 0 ? (
            <p className="text-xs text-subtle">
              Gentle reminder: {reminders.map((s) => s.name).join(" and ")}, whenever suits you today.
            </p>
          ) : null}
        </div>
      </div>
    </ModuleCard>
  );
}
