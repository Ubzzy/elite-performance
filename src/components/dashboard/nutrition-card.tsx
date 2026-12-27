import { UtensilsCrossed } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { RingProgress } from "@/components/ui/ring-progress";
import { remainingMacros, sumMacros } from "@/lib/domain/nutrition";
import type { FoodEntry, NutritionTargets } from "@/lib/types";

import { ModuleCard } from "./module-card";

export interface NutritionCardProps {
  entries: FoodEntry[];
  targets: NutritionTargets;
  className?: string;
}

export function NutritionCard({ entries, targets, className }: NutritionCardProps) {
  const eaten = sumMacros(entries);
  const left = remainingMacros(targets, eaten);
  const kcal = Math.round(eaten.calories);
  const protein = Math.round(eaten.proteinG);
  const rings = [
    {
      key: "calories",
      label: "Calories",
      value: kcal,
      target: Math.round(targets.calories),
      unit: "kcal",
      tone: "accent" as const,
      remaining: Math.round(left.calories),
    },
    {
      key: "protein",
      label: "Protein",
      value: protein,
      target: Math.round(targets.proteinG),
      unit: "g",
      tone: "secondary" as const,
      remaining: Math.round(left.proteinG),
    },
  ];
  return (
    <ModuleCard
      title="Nutrition"
      icon={UtensilsCrossed}
      band
      link={{ href: "/app/nutrition#log-food", label: "Log", srLabel: "Log food: open nutrition" }}
      className={className}
    >
      {/* Narrow (two-up on phones): two bars instead of rings. */}
      <div className="flex flex-1 flex-col gap-3 @3xs:hidden">
        {rings.map((r) => (
          <div key={r.key} className="flex flex-col gap-1.5">
            <p className="flex items-baseline justify-between gap-1 text-xs">
              <span className="font-medium text-muted">
                {r.label}
                {r.unit === "g" ? " (g)" : ""}
              </span>
              <span className="tabular text-foreground">
                <span className="font-semibold">{r.value.toLocaleString("en-US")}</span>
                <span className="text-subtle">/{r.target.toLocaleString("en-US")}</span>
              </span>
            </p>
            <Progress
              value={r.value}
              max={r.target}
              tone={r.tone}
              size="sm"
              label={`${r.label} today`}
              valueText={`${r.value.toLocaleString("en-US")} of ${r.target.toLocaleString("en-US")} ${r.unit}`}
            />
          </div>
        ))}
        <p className="mt-auto text-xs text-subtle">
          {entries.length === 0
            ? "Nothing logged yet"
            : `${entries.length === 1 ? "1 item" : `${entries.length} items`}`}{" "}
          · targets est.
        </p>
      </div>
      <div className="hidden flex-1 flex-col gap-4 @3xs:flex">
        <div className="grid grid-cols-2 gap-3">
          {rings.map((r) => {
            const pct = r.target > 0 ? Math.round((r.value / r.target) * 100) : 0;
            return (
              <div key={r.key} className="flex flex-col items-center gap-2 text-center">
                <RingProgress
                  value={r.value}
                  max={r.target}
                  tone={r.tone}
                  size={104}
                  thickness={9}
                  label={`${r.label} today`}
                  valueText={`${r.value.toLocaleString("en-US")} of ${r.target.toLocaleString("en-US")} ${r.unit}, ${pct}% of target`}
                >
                  <span className="tabular font-display text-[1.6rem] leading-none font-bold">
                    {r.value.toLocaleString("en-US")}
                  </span>
                  <span className="tabular mt-1 text-xs text-subtle">
                    / {r.target.toLocaleString("en-US")} {r.unit}
                  </span>
                </RingProgress>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {r.label} <span className="tabular font-medium text-muted">{pct}%</span>
                  </p>
                  <p className="tabular text-xs text-muted">
                    {r.remaining >= 0
                      ? `${r.remaining.toLocaleString("en-US")} ${r.unit} left`
                      : `${Math.abs(r.remaining).toLocaleString("en-US")} ${r.unit} over`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        {entries.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="text-sm text-muted">Nothing logged yet today. Saved meals make it a two-tap job.</p>
            <Link href="/app/nutrition" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Log a meal
            </Link>
          </div>
        ) : (
          <p className="text-center text-xs text-muted">
            {entries.length === 1 ? "1 item" : `${entries.length} items`} logged today
          </p>
        )}
        <p className="mt-auto text-center text-xs text-subtle">
          Targets are estimates; adjust them in Settings.
        </p>
      </div>
    </ModuleCard>
  );
}
