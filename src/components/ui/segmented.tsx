"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  /** Accessible name when label is an icon. */
  ariaLabel?: string;
  disabled?: boolean;
}

export interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Accessible name for the group. */
  label: string;
  size?: "sm" | "md" | "lg";
  block?: boolean;
  className?: string;
}

const sizeClass = {
  sm: "h-9 text-xs px-3",
  md: "h-11 text-sm px-3.5",
  lg: "h-12 text-base px-4",
} as const;

/**
 * Radio-group style segmented control. Arrow keys move and select, Home/End
 * jump to the ends; only the selected option is in the tab order.
 */
export function Segmented<T extends string>({
  options,
  value,
  onValueChange,
  label,
  size = "md",
  block = false,
  className,
}: SegmentedProps<T>) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  const selectedIndex = options.findIndex((o) => o.value === value);
  const tabStop =
    selectedIndex >= 0 && !options[selectedIndex]?.disabled ? selectedIndex : (enabled[0] ?? -1);

  function move(from: number, delta: number | "first" | "last") {
    if (enabled.length === 0) return;
    let next: number;
    if (delta === "first") next = enabled[0];
    else if (delta === "last") next = enabled[enabled.length - 1];
    else {
      const pos = enabled.indexOf(from);
      const base = pos === -1 ? 0 : pos;
      next = enabled[(base + delta + enabled.length) % enabled.length];
    }
    const option = options[next];
    if (!option) return;
    onValueChange(option.value);
    refs.current[next]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        e.preventDefault();
        move(index, 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        e.preventDefault();
        move(index, -1);
        break;
      case "Home":
        e.preventDefault();
        move(index, "first");
        break;
      case "End":
        e.preventDefault();
        move(index, "last");
        break;
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex gap-1 rounded-xl border border-border bg-surface-2 p-1",
        block && "flex w-full",
        className,
      )}
    >
      {options.map((option, index) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.ariaLabel}
            disabled={option.disabled}
            tabIndex={index === tabStop ? 0 : -1}
            onClick={() => onValueChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors duration-150",
              "disabled:cursor-not-allowed disabled:opacity-40",
              "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
              sizeClass[size],
              block && "flex-1",
              checked
                ? "bg-accent text-accent-foreground shadow-sm"
                : "text-muted hover:bg-surface-3 hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
