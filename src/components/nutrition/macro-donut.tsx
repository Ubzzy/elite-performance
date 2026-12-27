import * as React from "react";

import { grams } from "@/lib/nutrition-ui/entries";
import { macroShare } from "@/lib/nutrition-ui/trends";
import type { Macros } from "@/lib/types";
import { cn } from "@/lib/utils";

const SEGMENTS = [
  { key: "protein", label: "Protein", color: "var(--secondary)", dot: "bg-secondary" },
  { key: "carbs", label: "Carbs", color: "var(--accent-ink)", dot: "bg-accent" },
  { key: "fat", label: "Fat", color: "var(--warning)", dot: "bg-warning" },
] as const;

export interface MacroDonutProps {
  macros: Pick<Macros, "proteinG" | "carbsG" | "fatG">;
  /** "Eaten" for logged food, "Target" for the planned split. */
  caption: string;
  size?: number;
  className?: string;
}

/**
 * Share of calories from protein, carbs and fat as an SVG donut with a
 * legend (renders on the server; no chart library). Shows an empty ring and
 * a hint when nothing has been logged.
 */
export function MacroDonut({ macros, caption, size = 104, className }: MacroDonutProps) {
  const share = macroShare(macros);
  const thickness = 12;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const parts = share
    ? [
        { ...SEGMENTS[0], pct: share.proteinPct, kcal: share.proteinKcal, g: macros.proteinG },
        { ...SEGMENTS[1], pct: share.carbsPct, kcal: share.carbsKcal, g: macros.carbsG },
        { ...SEGMENTS[2], pct: share.fatPct, kcal: share.fatKcal, g: macros.fatG },
      ]
    : [];
  const gap = parts.filter((p) => p.pct > 0).length > 1 ? 2 : 0; // px gap between segments
  let offset = 0;
  const summary = share
    ? `${caption} calories by macro: protein ${share.proteinPct}%, carbs ${share.carbsPct}%, fat ${share.fatPct}%`
    : `${caption}: nothing logged yet`;

  return (
    <figure className={cn("flex items-center gap-4", className)}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={summary}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--surface-3)"
            strokeWidth={thickness}
          />
          {parts.map((p) => {
            const len = (p.pct / 100) * c;
            const dash = Math.max(0, len - gap);
            const el =
              p.pct > 0 ? (
                <circle
                  key={p.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={thickness}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                  className="transition-[stroke-dasharray,stroke-dashoffset] duration-700 ease-out"
                />
              ) : null;
            offset += len;
            return el;
          })}
        </svg>
        <div
          aria-hidden="true"
          className="absolute inset-0 flex flex-col items-center justify-center text-center"
        >
          {share ? (
            <>
              <span className="tabular text-lg font-bold leading-none text-secondary">
                {share.proteinPct}%
              </span>
              <span className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-muted">protein</span>
            </>
          ) : (
            <span className="text-[10px] uppercase tracking-[0.1em] text-subtle">no data</span>
          )}
        </div>
      </div>
      <figcaption className="min-w-0 flex-1">
        <p className="mb-1.5 text-xs font-medium uppercase tracking-[0.1em] text-muted">
          {caption} · % of kcal
        </p>
        {share ? (
          <ul className="flex flex-col gap-1">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn("size-2.5 rounded-full", p.dot)} />
                  {p.label}
                </span>
                <span className="tabular text-muted">
                  <span className="font-semibold text-foreground">{p.pct}%</span> · {grams(p.g)} g
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            Log food to see how your calories split between protein, carbs and fat.
          </p>
        )}
      </figcaption>
    </figure>
  );
}
