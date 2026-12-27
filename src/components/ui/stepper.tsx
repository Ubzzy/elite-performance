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
  /** Value an empty field jumps to on its first + (default: the minimum). */
  emptyStart?: number;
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
  emptyStart,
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

  // The latest value, for repeats started by a held button.
  const valueRef = React.useRef(value);
  React.useLayoutEffect(() => {
    valueRef.current = value;
  });

  function bump(direction: 1 | -1) {
    const current = valueRef.current;
    let next: number;
    if (current == null) next = direction === 1 ? (emptyStart ?? Math.max(min, 0)) : min;
    else next = current + direction * step;
    const v = round(clamp(next));
    valueRef.current = v;
    commit(v);
  }

  // Press and hold − / + to repeat: a short pause, then faster steps.
  const repeat = React.useRef<{ timer: ReturnType<typeof setTimeout> | null; count: number }>({
    timer: null,
    count: 0,
  });
  const stopRepeat = React.useCallback(() => {
    if (repeat.current.timer) clearTimeout(repeat.current.timer);
    repeat.current = { timer: null, count: 0 };
  }, []);
  React.useEffect(() => stopRepeat, [stopRepeat]);

  function startRepeat(direction: 1 | -1) {
    stopRepeat();
    bump(direction);
    const tick = () => {
      repeat.current.count += 1;
      bump(direction);
      // Slow enough to stop on a target: about 4 steps a second at first,
      // then 7 a second after the first 10.
      const delay = repeat.current.count > 10 ? 140 : 240;
      repeat.current.timer = setTimeout(tick, delay);
    };
    repeat.current.timer = setTimeout(tick, 450);
  }

  function pointerDown(e: React.PointerEvent<HTMLButtonElement>, direction: 1 | -1) {
    if (e.button !== 0) return;
    e.preventDefault();
    startRepeat(direction);
  }

  const btn = cn(
    "inline-flex shrink-0 touch-manipulation select-none items-center justify-center rounded-md bg-surface-3 text-foreground",
    "transition-colors hover:bg-border-strong active:bg-border-strong disabled:opacity-40 disabled:pointer-events-none",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    size === "lg" ? "size-16 [&_svg]:size-6" : "size-11 [&_svg]:size-5",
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
          onPointerDown={(e) => pointerDown(e, -1)}
          onPointerUp={stopRepeat}
          onPointerLeave={stopRepeat}
          onPointerCancel={stopRepeat}
          onContextMenu={(e) => e.preventDefault()}
          // Keyboard (Enter / Space) arrives as a click with detail 0; pointer
          // presses were already handled on pointer down.
          onClick={(e) => {
            if (e.detail === 0) bump(-1);
          }}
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
            // Select the number on focus, so typing replaces it.
            onFocus={(e) => e.currentTarget.select()}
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
              "tabular w-full rounded-md border border-field-border bg-background/50 text-center font-display font-semibold text-foreground",
              "placeholder:text-subtle hover:border-muted focus-visible:border-accent focus-visible:outline-none",
              "focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50",
              size === "lg" ? "h-16 text-[2.125rem]" : "h-11 text-[1.375rem]",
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
          onPointerDown={(e) => pointerDown(e, 1)}
          onPointerUp={stopRepeat}
          onPointerLeave={stopRepeat}
          onPointerCancel={stopRepeat}
          onContextMenu={(e) => e.preventDefault()}
          // Keyboard (Enter / Space) arrives as a click with detail 0; pointer
          // presses were already handled on pointer down.
          onClick={(e) => {
            if (e.detail === 0) bump(1);
          }}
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
