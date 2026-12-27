import * as React from "react";

import { cn } from "@/lib/utils";

export interface MiniBar {
  label: string;
  value: number | null;
  /** Visually emphasise (e.g. today / this week). */
  current?: boolean;
  /** Text for screen readers and the native tooltip. */
  title?: string;
}

export interface MiniBarsProps {
  bars: MiniBar[];
  max: number;
  /** Accessible summary. */
  label: string;
  height?: number;
  tone?: "accent" | "secondary";
  className?: string;
}

/**
 * Tiny CSS column chart for dashboards (no chart library, renders on the
 * server). Missing values show as a short dashed stub, not a zero bar.
 */
export function MiniBars({ bars, max, label, height = 56, tone = "secondary", className }: MiniBarsProps) {
  const safeMax = max > 0 ? max : 1;
  return (
    <figure className={cn("flex flex-col gap-1.5", className)}>
      <figcaption className="sr-only">{label}</figcaption>
      <ul className="flex items-end gap-1.5" style={{ height }} aria-label={label}>
        {bars.map((b, i) => {
          const pct = b.value === null ? 0 : Math.max(4, Math.min(100, (b.value / safeMax) * 100));
          return (
            <li key={i} className="flex h-full flex-1 flex-col justify-end" title={b.title}>
              <span className="sr-only">{b.title ?? `${b.label}: ${b.value ?? "no data"}`}</span>
              {b.value === null ? (
                <span
                  aria-hidden="true"
                  className="block h-1 rounded-full border-t border-dashed border-border-strong"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(
                    "block rounded-t-[4px] transition-[height] duration-500",
                    tone === "accent" ? "bg-accent-ink" : "bg-secondary",
                    !b.current && "opacity-55",
                  )}
                  style={{ height: `${pct}%` }}
                />
              )}
            </li>
          );
        })}
      </ul>
      <div aria-hidden="true" className="flex gap-1.5">
        {bars.map((b, i) => (
          <span
            key={i}
            className={cn(
              "flex-1 text-center text-xs font-medium",
              b.current ? "text-foreground" : "text-subtle",
            )}
          >
            {b.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
