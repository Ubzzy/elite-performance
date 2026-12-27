import Link from "next/link";

import type { Readiness } from "@/lib/types";
import { cn } from "@/lib/utils";

const LEVEL = {
  train: { label: "Ready to train", tone: "text-success" },
  reduce: { label: "Train lighter", tone: "text-warning" },
  recover: { label: "Prioritise recovery", tone: "text-danger" },
} as const;

export interface StatusBandProps {
  readiness: Readiness | null;
  /** Today's intake against target; omit when nutrition tracking is off. */
  food?: { calories: number; caloriesTarget: number; protein: number; proteinTarget: number } | null;
  className?: string;
}

function Cell({
  href,
  label,
  children,
  note,
  noteClass,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
  note: string;
  noteClass?: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 py-2 first:pl-0 last:pr-0 hover:bg-surface-3/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="text-[0.7rem] font-medium text-subtle">{label}</span>
      <span className="tabular truncate font-display text-[1.5rem] leading-none font-bold text-foreground">
        {children}
      </span>
      <span className={cn("truncate text-[0.7rem]", noteClass ?? "text-subtle")}>{note}</span>
    </Link>
  );
}

/** One slim row under today's session: readiness, calories and protein, each linking to its page. */
export function StatusBand({ readiness, food, className }: StatusBandProps) {
  return (
    <div
      role="group"
      aria-label="Today's status"
      className={cn("flex divide-x divide-border/80 border-t border-border/80 pt-1", className)}
    >
      <Cell
        href="/app/recovery"
        label="Readiness"
        note={readiness ? `${LEVEL[readiness.level].label} · est.` : "Check in"}
        noteClass={readiness ? LEVEL[readiness.level].tone : "text-accent-ink"}
      >
        {readiness ? readiness.score : "–"}
        {readiness ? <span className="text-sm font-medium text-subtle">/100</span> : null}
      </Cell>
      {food ? (
        <>
          <Cell
            href="/app/nutrition#log-food"
            label="Calories"
            note={`of ${food.caloriesTarget.toLocaleString("en-US")} kcal`}
          >
            {food.calories.toLocaleString("en-US")}
          </Cell>
          <Cell href="/app/nutrition#log-food" label="Protein" note={`of ${food.proteinTarget} g`}>
            {food.protein}
            <span className="text-sm font-medium text-subtle">g</span>
          </Cell>
        </>
      ) : null}
    </div>
  );
}
