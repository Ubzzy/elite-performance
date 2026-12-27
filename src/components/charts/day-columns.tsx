"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export interface DayColumn {
  /** Stable key, e.g. an ISO date. */
  key: string;
  /** Short label under the column, e.g. "Mon". */
  label: string;
  /** Optional second line, e.g. the day of the month. */
  sublabel?: string;
  /** Bar magnitude (0 = no bar). */
  value: number;
  /** Text above the bar (defaults to the value; hidden when the value is 0). */
  valueLabel?: string;
  /** Emphasise (e.g. today). */
  current?: boolean;
  /** How a zero column looks: an outlined "planned" stub or a quiet "rest" dot. */
  empty?: "planned" | "rest";
  /** Complete description for screen readers (also the button's name). */
  description: string;
  /** Visual tooltip shown on hover, focus or tap. */
  tooltip: React.ReactNode;
}

export interface DayColumnsProps {
  columns: DayColumn[];
  /** Accessible summary of the whole chart. */
  label: string;
  /** Plot height in px (bars only, labels excluded). */
  height?: number;
  /** Scale maximum (defaults to the largest value). */
  max?: number;
  tone?: "accent" | "secondary";
  className?: string;
}

/**
 * A row of day columns built from buttons, so every bar is reachable by
 * keyboard and has a tooltip on hover, focus or tap (Escape closes a pinned
 * tooltip). No chart library: it renders on the server too, so there is no
 * layout shift on hydration.
 */
export function DayColumns({
  columns,
  label,
  height = 132,
  max,
  tone = "accent",
  className,
}: DayColumnsProps) {
  const [pinned, setPinned] = React.useState<string | null>(null);
  const scale = Math.max(max ?? 0, ...columns.map((c) => c.value), 1);
  const n = columns.length;

  return (
    <figure className={cn("flex flex-col", className)}>
      <figcaption className="sr-only">{label}</figcaption>
      <ol
        className="grid gap-1.5 sm:gap-2"
        style={{ gridTemplateColumns: `repeat(${Math.max(n, 1)}, minmax(0, 1fr))` }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && pinned) {
            e.stopPropagation();
            setPinned(null);
          }
        }}
      >
        {columns.map((c, i) => {
          const pct = c.value > 0 ? Math.max(6, Math.min(100, (c.value / scale) * 100)) : 0;
          const open = pinned === c.key;
          const align = i < 2 ? "left-0" : i >= n - 2 ? "right-0" : "left-1/2 -translate-x-1/2";
          return (
            <li key={c.key} className="group relative flex min-w-0 flex-col items-stretch">
              <button
                type="button"
                aria-label={c.description}
                aria-expanded={open}
                onClick={() => setPinned(open ? null : c.key)}
                onBlur={() => setPinned((p) => (p === c.key ? null : p))}
                className={cn(
                  "flex flex-col items-center justify-end rounded-lg px-0.5 pt-1 transition-colors",
                  "hover:bg-surface-2/70 focus-visible:bg-surface-2/70",
                  open && "bg-surface-2/70",
                )}
                style={{ height: height + 22 }}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "tabular mb-1 text-xs font-semibold leading-4",
                    c.current ? "text-foreground" : "text-muted",
                    c.value === 0 && "invisible",
                  )}
                >
                  {c.valueLabel ?? c.value}
                </span>
                <span aria-hidden="true" className="flex w-full justify-center" style={{ height }}>
                  <span className="flex h-full w-full max-w-10 flex-col justify-end">
                    {c.value > 0 ? (
                      <span
                        className={cn(
                          "block w-full rounded-t-md transition-[height] duration-500 ease-out",
                          tone === "accent" ? "bg-accent-ink" : "bg-secondary",
                          !c.current && "opacity-70",
                        )}
                        style={{ height: `${pct}%` }}
                      />
                    ) : c.empty === "planned" ? (
                      <span className="block h-2 w-full rounded-t-md border border-b-0 border-dashed border-border-strong" />
                    ) : (
                      <span className="mx-auto mb-0.5 block size-1.5 rounded-full bg-surface-3" />
                    )}
                  </span>
                </span>
              </button>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1.5 flex flex-col items-center border-t pt-1.5 text-xs leading-4",
                  c.current ? "border-accent font-semibold text-foreground" : "border-border text-subtle",
                )}
              >
                <span>{c.label}</span>
                {c.sublabel ? <span className="tabular text-subtle">{c.sublabel}</span> : null}
              </span>
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute bottom-full z-20 mb-1 w-48 rounded-lg border border-border-strong bg-surface-2 px-3 py-2 text-xs shadow-pop",
                  "invisible opacity-0 transition-opacity duration-150",
                  "group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100",
                  open && "visible opacity-100",
                  align,
                )}
              >
                {c.tooltip}
              </div>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
