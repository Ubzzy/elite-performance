import * as React from "react";

import { cn } from "@/lib/utils";

export interface ProgressProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  value: number;
  max?: number;
  /** Accessible name, e.g. "Protein". Required unless aria-labelledby is given. */
  label?: string;
  /** Human-readable value, e.g. "120 of 160 g". */
  valueText?: string;
  tone?: "accent" | "secondary" | "success" | "warning" | "danger";
  size?: "sm" | "md" | "lg";
}

const toneClass = {
  accent: "bg-accent-ink",
  secondary: "bg-secondary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
} as const;

const sizeClass = { sm: "h-1.5", md: "h-2.5", lg: "h-3.5" } as const;

export function Progress({
  value,
  max = 100,
  label,
  valueText,
  tone = "accent",
  size = "md",
  className,
  ...props
}: ProgressProps) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const pct = (clamped / safeMax) * 100;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={Math.round(clamped * 100) / 100}
      aria-valuetext={valueText}
      className={cn("w-full overflow-hidden rounded-full bg-surface-3", sizeClass[size], className)}
      {...props}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500 ease-out", toneClass[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
