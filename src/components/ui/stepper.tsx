"use client";

import { Minus, Plus } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export interface StepperProps {
  /** null = empty field. */
  value: number | null;
  onValueChange: (value: number | null) => void;
  /** Visible or screen-reader label. */
  label: string;
  /** Hide the visible label (still announced). */
  hideLabel?: boolean;
  step?: number;
  min?: number;
  max?: number;
  /** Unit suffix shown inside the field, e.g. "kg". */
  unit?: string;
  placeholder?: string;
  /** Decimal places kept when stepping (default inferred from step). */
  precision?: number;
  size?: "md" | "lg";
  disabled?: boolean;
  id?: string;
  className?: string;
}

function decimalsOf(n: number): number {
  const s = String(n);
  const i = s.indexOf(".");
  return i === -1 ? 0 : s.length - i - 1;
}

/**
 * Number input flanked by large − / + buttons, built for logging sets in a gym:
 * 44–56px targets, numeric keyboard on mobile, arrow keys step on desktop.
 */
/**
 * The number a stepper's text stands for: a number, null for an empty field,
 * or undefined while the text is still incomplete ("-", ".").
 */
export function draftValue(text: string): number | null | undefined {
  const t = text.trim();
  if (t === "") return null;
  if (t === "." || t === "-" || t === "-.") return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

export function Stepper({
  value,
  onValueChange,
  label,
  hideLabel = false,
  step = 1,
  min = 0,
  max = 9999,
  unit,
  placeholder = "–",
  precision,
  size = "lg",
  disabled = false,
  id,
  className,
}: StepperProps) {
  const autoId = React.useId();
  const inputId = id ?? `stepper-${autoId}`;
  const places = precision ?? decimalsOf(step);
  const [draft, setDraft] = React.useState<string>(value == null ? "" : String(value));
  const [lastValue, setLastValue] = React.useState(value);

  // Keep the text in sync when the value changes from outside (derived state).
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value == null ? "" : String(value));
  }

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const round = (n: number) => Number(n.toFixed(places));

  function commit(next: number | null) {
    const v = next == null ? null : round(clamp(next));
    setDraft(v == null ? "" : String(v));
    setLastValue(v);
    onValueChange(v);
  }

  function bump(direction: 1 | -1) {
    if (value == null) {
      commit(direction === 1 ? Math.max(min, 0) : min);
      return;
    }
    commit(value + direction * step);
  }

  const btn = cn(
    "inline-flex shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 text-foreground",
    "transition-colors hover:bg-surface-3 active:bg-surface-3 disabled:opacity-40 disabled:pointer-events-none",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    size === "lg" ? "size-14 [&_svg]:size-6" : "size-11 [&_svg]:size-5",
  );

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className={cn("text-sm font-medium text-muted", hideLabel && "sr-only")}>
        {label}
      </label>
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          className={btn}
          onClick={() => bump(-1)}
          disabled={disabled || (value != null && value <= min)}
          aria-label={`Decrease ${label} by ${step}`}
          aria-controls={inputId}
        >
          <Minus aria-hidden="true" />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            id={inputId}
            type="text"
            inputMode={places > 0 ? "decimal" : "numeric"}
            autoComplete="off"
            enterKeyHint="done"
            value={draft}
            placeholder={placeholder}
            disabled={disabled}
            role="spinbutton"
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value ?? undefined}
            aria-valuetext={value == null ? "empty" : unit ? `${value} ${unit}` : String(value)}
            onChange={(e) => {
              const text = e.target.value.replace(",", ".");
              if (!/^-?\d*\.?\d*$/.test(text)) return;
              setDraft(text);
              // Save as you type, so the value is kept even if the field never
              // loses focus (on iPhone, tapping a button doesn't blur an input).
              // The text stays as typed; blur only tidies it.
              const parsed = draftValue(text);
              if (parsed === undefined) return;
              const v = parsed === null ? null : round(clamp(parsed));
              if (v === value) return;
              setLastValue(v);
              onValueChange(v);
            }}
            onBlur={() => {
              const parsed = draftValue(draft);
              commit(parsed === undefined ? null : parsed);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") {
                e.preventDefault();
                bump(1);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                bump(-1);
              } else if (e.key === "Enter") {
                (e.target as HTMLInputElement).blur();
              }
            }}
            className={cn(
              "tabular w-full rounded-lg border border-border bg-surface-2 text-center font-semibold text-foreground",
              "placeholder:text-subtle hover:border-border-strong focus-visible:border-accent focus-visible:outline-none",
              "focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50",
              size === "lg" ? "h-14 text-xl" : "h-11 text-base",
              unit && "pr-10",
            )}
          />
          {unit ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted"
            >
              {unit}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className={btn}
          onClick={() => bump(1)}
          disabled={disabled || (value != null && value >= max)}
          aria-label={`Increase ${label} by ${step}`}
          aria-controls={inputId}
        >
          <Plus aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
