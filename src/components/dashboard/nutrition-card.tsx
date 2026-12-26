import { UtensilsCrossed } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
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
      title="Nutrition today"
      icon={UtensilsCrossed}
      link={{ href: "/app/nutrition", label: "Log" }}
      className={className}
    >
      <div className="flex flex-1 flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          {rings.map((r) => (
            <div key={r.key} className="flex flex-col items-center gap-2 text-center">
              <RingProgress
                value={r.value}
                max={r.target}
                tone={r.tone}
                size={92}
                thickness={8}
                label={`${r.label} today`}
                valueText={`${r.value} of ${r.target} ${r.unit}`}
              >
                <span className="tabular text-lg font-bold leading-none">
                  {r.value.toLocaleString("en-US")}
                </span>
                <span className="mt-0.5 text-[10px] text-subtle">
                  / {r.target.toLocaleString("en-US")} {r.unit}
                </span>
              </RingProgress>
              <div>
                <p className="text-xs font-semibold text-foreground">{r.label}</p>
                <p className="tabular text-xs text-muted">
                  {r.remaining >= 0
                    ? `${r.remaining.toLocaleString("en-US")} ${r.unit} left`
                    : `${Math.abs(r.remaining).toLocaleString("en-US")} ${r.unit} over`}
                </p>
              </div>
            </div>
          ))}
        </div>
        {entries.length === 0 ? (
          <p className="text-center text-sm text-muted">
            Nothing logged yet today. Saved meals make it a two-tap job.
          </p>
        ) : null}
        <p className="mt-auto text-center text-[11px] text-subtle">
          Targets are estimates; adjust them in Settings.
        </p>
        {entries.length === 0 ? (
          <Link
            href="/app/nutrition"
            className={buttonVariants({ variant: "secondary", size: "sm", className: "self-center" })}
          >
            Log a meal
          </Link>
        ) : null}
      </div>
    </ModuleCard>
  );
}
