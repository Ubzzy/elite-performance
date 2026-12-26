import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export interface StatProps {
  label: string;
  value: React.ReactNode;
  /** Unit shown after the value, e.g. "kg". */
  unit?: string;
  /** Change text, e.g. "+2.5 kg vs last week". */
  delta?: string;
  /** Direction drives the arrow; tone drives the colour (up is not always good). */
  trend?: "up" | "down" | "flat";
  tone?: "positive" | "negative" | "neutral";
  hint?: React.ReactNode;
  className?: string;
}

const toneClass = {
  positive: "text-success",
  negative: "text-danger",
  neutral: "text-muted",
} as const;

export function Stat({ label, value, unit, delta, trend, tone = "neutral", hint, className }: StatProps) {
  const Arrow = trend === "up" ? ArrowUpRight : trend === "down" ? ArrowDownRight : ArrowRight;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
      <div className="flex flex-col gap-1">
        <span className="tabular text-2xl font-semibold tracking-tight text-foreground">
          {value}
          {unit ? <span className="ml-1 text-sm font-medium text-muted">{unit}</span> : null}
        </span>
        {delta ? (
          <span className={cn("inline-flex items-center gap-1 text-xs font-medium", toneClass[tone])}>
            {trend ? <Arrow className="size-3.5" aria-hidden="true" /> : null}
            {delta}
          </span>
        ) : null}
        {hint ? <span className="text-xs text-subtle">{hint}</span> : null}
      </div>
    </div>
  );
}

/** Responsive grid for a row of <Stat>s. */
export function StatGroup({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3", className)}>{children}</div>;
}
