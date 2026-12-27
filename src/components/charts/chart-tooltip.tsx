"use client";

import * as React from "react";
import type { TooltipContentProps } from "recharts";

export interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: TooltipContentProps<number, string>["payload"];
  /** Formats the x label (e.g. a date). */
  labelFormatter?: (label: string) => React.ReactNode;
  /** Formats each value; receives the series key. */
  valueFormatter?: (value: number, key: string) => React.ReactNode;
  /** Extra lines under the values, from the hovered row. */
  footer?: (row: Record<string, unknown>) => React.ReactNode;
}

/** Dark, compact tooltip shared by every chart. */
export function ChartTooltip({
  active,
  label,
  payload,
  labelFormatter,
  valueFormatter,
  footer,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = (payload[0]?.payload ?? {}) as Record<string, unknown>;
  return (
    <div className="min-w-36 rounded-lg border border-border-strong bg-surface-2 px-3 py-2 text-xs shadow-pop">
      {label !== undefined ? (
        <p className="mb-1.5 font-medium text-muted">
          {labelFormatter ? labelFormatter(String(label)) : String(label)}
        </p>
      ) : null}
      <ul className="flex flex-col gap-1">
        {payload.map((p) => {
          const key = String(p.dataKey ?? p.name ?? "");
          const value = typeof p.value === "number" ? p.value : Number(p.value);
          if (!Number.isFinite(value)) return null;
          return (
            <li key={key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted">
                <span
                  aria-hidden="true"
                  className="inline-block size-2 rounded-full"
                  style={{ background: p.color ?? "var(--accent-ink)" }}
                />
                {p.name}
              </span>
              <span className="tabular font-semibold text-foreground">
                {valueFormatter ? valueFormatter(value, key) : value}
              </span>
            </li>
          );
        })}
      </ul>
      {footer ? <div className="mt-1.5 border-t border-border pt-1.5 text-subtle">{footer(row)}</div> : null}
    </div>
  );
}
