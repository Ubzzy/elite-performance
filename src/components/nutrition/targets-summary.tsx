"use client";

import { Info } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { RingProgress } from "@/components/ui/ring-progress";
import type { CalculatedTargets } from "@/lib/domain/nutrition";
import { formatVolume, formatWeight } from "@/lib/domain/units";
import { grams, kcal } from "@/lib/nutrition-ui/entries";
import type { Macros, NutritionOverrides, UnitSystem } from "@/lib/types";

import { MacroDonut } from "./macro-donut";

const OVERRIDE_LABEL: Record<keyof NutritionOverrides, string> = {
  calories: "calories",
  proteinG: "protein",
  carbsG: "carbohydrate",
  fatG: "fat",
  fiberG: "fibre",
  waterMl: "water",
};

export interface TargetsSummaryProps {
  targets: CalculatedTargets;
  /** Null when tracking is off: only the targets are shown. */
  consumed: Macros | null;
  overrides: NutritionOverrides;
  units: UnitSystem;
  actions?: ReactNode;
}

function leftText(target: number, eaten: number, unit: string, fmt: (n: number) => string): string {
  const diff = target - eaten;
  return diff >= 0 ? `${fmt(diff)} ${unit} left` : `${fmt(-diff)} ${unit} over`;
}

export function TargetsSummary({ targets, consumed, overrides, units, actions }: TargetsSummaryProps) {
  const custom = (Object.keys(OVERRIDE_LABEL) as (keyof NutritionOverrides)[]).filter(
    (k) => typeof overrides[k] === "number",
  );
  const bars = [
    {
      key: "carbs",
      label: "Carbs",
      target: targets.carbsG,
      eaten: consumed?.carbsG ?? 0,
      tone: "accent" as const,
    },
    { key: "fat", label: "Fat", target: targets.fatG, eaten: consumed?.fatG ?? 0, tone: "warning" as const },
    {
      key: "fiber",
      label: "Fibre",
      target: targets.fiberG,
      eaten: consumed?.fiberG ?? 0,
      tone: "success" as const,
    },
  ];

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>{consumed ? "Today's targets" : "Your estimated daily targets"}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">
              <Info aria-hidden="true" />
              Calculated estimate · not medical advice
            </Badge>
            {custom.length > 0 ? <Badge variant="secondary">Custom targets</Badge> : null}
          </div>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <RingProgress
              value={consumed?.calories ?? 0}
              max={targets.calories}
              size={124}
              thickness={10}
              tone="accent"
              label="Calories"
              valueText={
                consumed
                  ? `${kcal(consumed.calories)} of ${kcal(targets.calories)} kcal`
                  : `Target ${kcal(targets.calories)} kcal`
              }
            >
              <span className="tabular font-display text-[1.6rem] font-bold leading-none">
                {consumed ? kcal(consumed.calories) : kcal(targets.calories)}
              </span>
              <span className="mt-1 text-xs text-muted">
                {consumed ? `of ${kcal(targets.calories)}` : "kcal"}
              </span>
            </RingProgress>
            <div>
              <p className="text-sm font-semibold">Calories</p>
              {consumed ? (
                <p className="text-xs text-muted">
                  {leftText(targets.calories, consumed.calories, "kcal", kcal)}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col items-center gap-2 text-center">
            <RingProgress
              value={consumed?.proteinG ?? 0}
              max={targets.proteinG}
              size={124}
              thickness={10}
              tone="secondary"
              label="Protein"
              valueText={
                consumed
                  ? `${grams(consumed.proteinG)} of ${grams(targets.proteinG)} g`
                  : `Target ${grams(targets.proteinG)} g`
              }
            >
              <span className="tabular font-display text-[1.6rem] font-bold leading-none">
                {consumed ? grams(consumed.proteinG) : grams(targets.proteinG)}
                <span className="text-sm font-medium text-muted">g</span>
              </span>
              <span className="mt-1 text-xs text-muted">
                {consumed ? `of ${grams(targets.proteinG)} g` : "protein"}
              </span>
            </RingProgress>
            <div>
              <p className="text-sm font-semibold">Protein</p>
              {consumed ? (
                <p className="text-xs text-muted">
                  {leftText(targets.proteinG, consumed.proteinG, "g", grams)}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 sm:items-center">
          <MacroDonut macros={consumed ?? targets} caption={consumed ? "Eaten" : "Target"} />
          <ul className="flex flex-col gap-3">
            {bars.map((b) => (
              <li key={b.key} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">{b.label}</span>
                  <span className="tabular text-muted">
                    {consumed ? `${grams(b.eaten)} / ` : ""}
                    {grams(b.target)} g
                  </span>
                </div>
                {consumed ? (
                  <Progress
                    value={b.eaten}
                    max={b.target}
                    tone={b.tone}
                    label={b.label}
                    valueText={`${grams(b.eaten)} of ${grams(b.target)} g`}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>

        <details className="group rounded-lg border border-transparent bg-surface-2/60 px-4 py-3 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-foreground marker:text-muted">
            How these were calculated
          </summary>
          <div className="mt-2 flex flex-col gap-2 pb-1 text-muted">
            {targets.basis.method === "mifflin_st_jeor" ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <dt>Resting energy (BMR)</dt>
                <dd className="tabular text-foreground">{kcal(targets.basis.bmr)} kcal</dd>
                <dt>Daily energy use (TDEE)</dt>
                <dd className="tabular text-foreground">{kcal(targets.basis.tdee)} kcal</dd>
                <dt>Goal adjustment</dt>
                <dd className="tabular text-foreground">
                  {targets.basis.adjustmentPct > 0 ? "+" : ""}
                  {targets.basis.adjustmentPct}%
                </dd>
                <dt>Reference weight</dt>
                <dd className="tabular text-foreground">
                  {formatWeight(targets.basis.referenceWeightKg, units)}
                </dd>
                <dt>Water</dt>
                <dd className="tabular text-foreground">{formatVolume(targets.waterMl, units)}</dd>
              </dl>
            ) : (
              <p>
                Generic starting values (about {kcal(targets.basis.tdee)} kcal per day) because your profile
                is missing age, height or weight.
              </p>
            )}
            <p>
              BMR uses the Mifflin–St Jeor equation, multiplied by your activity level for TDEE, then adjusted
              for your goal. Protein, fat and water scale with your reference weight; carbs fill the remaining
              calories.
            </p>
            {targets.basis.floorApplied ? (
              <p className="text-warning">
                A minimum-calorie floor was applied to keep the deficit sensible.
              </p>
            ) : null}
            {targets.basis.notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
            {custom.length > 0 ? (
              <p>You set custom values for {custom.map((k) => OVERRIDE_LABEL[k]).join(", ")}.</p>
            ) : null}
            <p>
              These are starting estimates to adjust over a few weeks, not a medical prescription. If you have
              a health condition, are pregnant or have a history of disordered eating, talk to a doctor or
              registered dietitian.
            </p>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
