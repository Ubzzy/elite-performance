"use client";

import { Disc3 } from "lucide-react";
import * as React from "react";

import { Chip } from "@/components/exercise-library/filter-panel";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  BAR_CHOICES,
  PLATE_CHOICES,
  describeSide,
  formatPlate,
  loadSetup,
  platesFor,
  saveSetup,
  type Load,
  type PlateResult,
  type PlateSetup,
} from "@/lib/training/plates";
import type { UnitSystem } from "@/lib/types";

const unitText = (u: UnitSystem) => (u === "imperial" ? "lb" : "kg");

/** One line under the weight field: the plates per side, or why there are none. */
function summary(result: PlateResult, u: string): string {
  switch (result.kind) {
    case "empty":
      return "Enter a weight to see the plates";
    case "below-bar":
      return `Lighter than the ${formatPlate(result.bar)} ${u} bar`;
    case "bar-only":
      return `Just the ${formatPlate(result.bar)} ${u} bar`;
    case "exact":
      return `Per side: ${describeSide(result.load.perSide)}`;
    case "inexact":
      return `Can't load ${formatPlate(result.target)} ${u} exactly`;
  }
}

/**
 * Plate calculator for barbell sets: a quiet line under the weight field and
 * a dialog with the plates per side, the nearest loadable weights when the
 * exact one isn't possible, and the bar and plates on hand (remembered on
 * this device, per unit). Works offline; nothing is saved to the account.
 */
export function PlateLine({
  weight,
  units,
  exerciseName,
  onUseWeight,
}: {
  /** The set's weight in the display unit, or null. */
  weight: number | null;
  units: UnitSystem;
  exerciseName: string;
  /** Sets the set's weight (display unit) to a loadable value. */
  onUseWeight: (weight: number) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [setup, setSetup] = React.useState<PlateSetup>(() => loadSetup(units));
  const [setupUnits, setSetupUnits] = React.useState(units);
  if (setupUnits !== units) {
    // Units changed in Settings: use that unit's own bar and plates.
    setSetupUnits(units);
    setSetup(loadSetup(units));
  }
  const u = unitText(units);
  const result = platesFor(weight, setup);
  const update = (next: PlateSetup) => {
    setSetup(next);
    saveSetup(units, next);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-1.5 text-sm text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        aria-haspopup="dialog"
      >
        <Disc3 className="size-4 shrink-0" aria-hidden="true" />
        <span>{summary(result, u)}</span>
        <span className="sr-only">. Open the plate calculator for {exerciseName}</span>
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={weight ? `Plates for ${formatPlate(weight)} ${u}` : "Plate calculator"}
        description={`${exerciseName}, on a ${formatPlate(setup.bar)} ${u} bar.`}
        size="sm"
        footer={
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Done
          </Button>
        }
      >
        <div className="flex flex-col gap-5">
          <PlateResultView
            result={result}
            u={u}
            onUse={(w) => {
              onUseWeight(w);
              setOpen(false);
            }}
          />
          <SetupEditor setup={setup} units={units} onChange={update} />
        </div>
      </Dialog>
    </>
  );
}

function PlateResultView({
  result,
  u,
  onUse,
}: {
  result: PlateResult;
  u: string;
  onUse: (w: number) => void;
}) {
  if (result.kind === "empty")
    return <p className="text-sm text-muted">Enter the set&apos;s weight first.</p>;
  if (result.kind === "below-bar")
    return (
      <p className="text-sm">
        That&apos;s lighter than the {formatPlate(result.bar)} {u} bar, so it can&apos;t be loaded on it. Use
        a lighter bar below, or dumbbells.
      </p>
    );
  if (result.kind === "bar-only") return <p className="text-sm">No plates: just the bar.</p>;
  if (result.kind === "exact") return <LoadView load={result.load} u={u} />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {formatPlate(result.target)} {u} can&apos;t be made exactly with the plates you have. The nearest
        loads:
      </p>
      {[result.below, result.above].map((load, i) =>
        load ? (
          <div key={i} className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 p-3">
            <div className="min-w-0">
              <p className="tabular font-semibold">
                {formatPlate(load.total)} {u} {i === 0 ? "(lighter)" : "(heavier)"}
              </p>
              <p className="text-sm text-muted">
                {load.perSide.length ? `Per side: ${describeSide(load.perSide)}` : "Just the bar"}
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => onUse(load.total)}>
              Use {formatPlate(load.total)}
            </Button>
          </div>
        ) : null,
      )}
    </div>
  );
}

function LoadView({ load, u }: { load: Load; u: string }) {
  const max = Math.max(...load.perSide, 1);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Per side, heaviest first:{" "}
        <span className="font-semibold text-foreground">
          {describeSide(load.perSide)} {u}
        </span>
      </p>
      {/* A drawing of one side of the bar; the text above carries the same information. */}
      <div aria-hidden="true" className="flex h-24 items-center">
        <div className="h-3 w-10 rounded-l bg-border-strong" />
        <div className="h-8 w-2 bg-border-strong" />
        {load.perSide.map((p, i) => (
          <div
            key={i}
            className="ml-0.5 flex items-center justify-center rounded-sm bg-accent-ink text-[10px] font-bold text-background"
            style={{ height: `${36 + (p / max) * 60}%`, width: "1.6rem" }}
          >
            {formatPlate(p)}
          </div>
        ))}
        <div className="h-3 flex-1 rounded-r bg-border-strong" />
      </div>
    </div>
  );
}

function SetupEditor({
  setup,
  units,
  onChange,
}: {
  setup: PlateSetup;
  units: UnitSystem;
  onChange: (s: PlateSetup) => void;
}) {
  const id = React.useId();
  const u = unitText(units);
  const bars = [...new Set([...BAR_CHOICES[units], setup.bar])].sort((a, b) => b - a);
  return (
    <details className="group rounded-lg bg-surface-2 p-3">
      <summary className="cursor-pointer text-sm font-medium">Bar and plates you have</summary>
      <div className="mt-3 flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-bar`}>Bar</Label>
          <Select
            id={`${id}-bar`}
            value={String(setup.bar)}
            onChange={(e) => onChange({ ...setup, bar: Number(e.target.value) })}
            options={bars.map((b) => ({ value: String(b), label: `${formatPlate(b)} ${u}` }))}
          />
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-sm font-medium">Plates ({u})</legend>
          <div className="flex flex-wrap gap-1.5">
            {PLATE_CHOICES[units].map((p) => {
              const on = setup.plates.includes(p);
              return (
                <Chip
                  key={p}
                  pressed={on}
                  onPressedChange={(next) =>
                    onChange({
                      ...setup,
                      plates: next
                        ? [...setup.plates, p].sort((a, b) => b - a)
                        : setup.plates.filter((x) => x !== p),
                    })
                  }
                >
                  {formatPlate(p)}
                </Chip>
              );
            })}
          </div>
        </fieldset>
        <p className="text-xs text-subtle">Saved on this device only.</p>
      </div>
    </details>
  );
}
