import * as React from "react";

import { cn } from "@/lib/utils";

export interface RingProgressProps {
  value: number;
  max?: number;
  /** Outer diameter in px. */
  size?: number;
  /** Stroke width in px. */
  thickness?: number;
  tone?: "accent" | "secondary" | "success" | "warning" | "danger";
  /** Accessible name, e.g. "Protein". */
  label: string;
  /** Human-readable value, e.g. "120 of 160 g". */
  valueText?: string;
  /** Centre content (defaults to the rounded percentage). */
  children?: React.ReactNode;
  className?: string;
}

const toneVar = {
  accent: "var(--accent-ink)",
  secondary: "var(--secondary)",
  success: "var(--success)",
  warning: "var(--warning)",
  danger: "var(--danger)",
} as const;

/** SVG ring for macros, readiness and other "part of a whole" values. */
export function RingProgress({
  value,
  max = 100,
  size = 96,
  thickness = 8,
  tone = "accent",
  label,
  valueText,
  children,
  className,
}: RingProgressProps) {
  const safeMax = max > 0 ? max : 1;
  const ratio = Math.min(Math.max(value / safeMax, 0), 1);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={Math.round(Math.min(Math.max(value, 0), safeMax) * 100) / 100}
      aria-valuetext={valueText}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth={thickness}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={toneVar[tone]}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div
        className="absolute inset-0 flex flex-col items-center justify-center text-center"
        aria-hidden="true"
      >
        {children ?? <span className="tabular text-lg font-semibold">{Math.round(ratio * 100)}%</span>}
      </div>
    </div>
  );
}
