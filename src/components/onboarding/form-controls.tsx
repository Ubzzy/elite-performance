"use client";

import { Check } from "lucide-react";
import * as React from "react";

import { FieldError, FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Small form controls shared by onboarding and settings. They wrap native
 * inputs (checkboxes, radios, text) so keyboard and screen-reader behaviour
 * comes from the browser: Tab moves between groups, Space toggles a chip,
 * arrow keys move within a radio group.
 */

const focusRing =
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

export function ToggleChip({
  checked,
  onCheckedChange,
  children,
  description,
  className,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: React.ReactNode;
  description?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
        focusRing,
        checked
          ? "border-accent bg-accent-soft text-foreground"
          : "border-border bg-surface-2 text-muted hover:border-border-strong hover:text-foreground",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onCheckedChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-4 shrink-0 items-center justify-center rounded border",
          checked ? "border-accent bg-accent text-accent-foreground" : "border-border-strong",
        )}
      >
        {checked ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      <span className="flex flex-col">
        <span>{children}</span>
        {description ? <span className="text-xs font-normal text-muted">{description}</span> : null}
      </span>
    </label>
  );
}

export interface RadioCardOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

export function RadioCards<T extends string>({
  name,
  legend,
  options,
  value,
  onValueChange,
  columns = 2,
  error,
  hint,
  hideLegend = false,
}: {
  name: string;
  legend: string;
  options: RadioCardOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  columns?: 1 | 2;
  error?: string;
  /** Short helper text under the legend, linked with aria-describedby. */
  hint?: React.ReactNode;
  hideLegend?: boolean;
}) {
  const errorId = React.useId();
  const hintId = React.useId();
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={describedBy}>
      <legend className={cn("mb-2 text-sm font-medium text-foreground", hideLegend && "sr-only")}>
        {legend}
      </legend>
      {hint ? (
        <p id={hintId} className="-mt-2 text-xs text-muted">
          {hint}
        </p>
      ) : null}
      <div className={cn("grid gap-2", columns === 2 && "sm:grid-cols-2")}>
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                focusRing,
                checked
                  ? "border-accent bg-accent-soft"
                  : "border-border bg-surface-2 hover:border-border-strong",
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onValueChange(o.value)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border",
                  checked ? "border-accent" : "border-border-strong",
                )}
              >
                {checked ? <span className="size-2 rounded-full bg-accent" /> : null}
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-foreground">{o.label}</span>
                {o.description ? <span className="text-sm text-muted">{o.description}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
      <FieldError id={errorId}>{error}</FieldError>
    </fieldset>
  );
}

/** Text input for a number, with an optional unit suffix, hint and inline error. */
export function NumberField({
  id,
  label,
  value,
  onChange,
  unit,
  hint,
  error,
  optional,
  decimal = true,
  placeholder,
  className,
  hideLabel,
  describedBy: extraDescribedBy,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  decimal?: boolean;
  placeholder?: string;
  className?: string;
  hideLabel?: boolean;
  /** Ids of other elements that explain this field (shared notes, for example). */
  describedBy?: string;
}) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint ? hintId : null, extraDescribedBy ?? null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id} optional={optional} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          inputMode={decimal ? "decimal" : "numeric"}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn("tabular", unit && "pr-12")}
        />
        {unit ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted"
          >
            {unit}
          </span>
        ) : null}
      </div>
      <FieldHint id={hintId}>{hint}</FieldHint>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}

/** A labelled group (fieldset) with a legend and optional hint/error. */
export function FieldGroup({
  legend,
  hint,
  error,
  optional,
  children,
  className,
}: {
  legend: string;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const hintId = React.useId();
  const errorId = React.useId();
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <fieldset className={cn("flex flex-col gap-2", className)} aria-describedby={describedBy}>
      <legend className="mb-1 text-sm font-medium text-foreground">
        {legend}
        {optional ? <span className="ml-1 font-normal text-subtle">(optional)</span> : null}
      </legend>
      {hint ? (
        <p id={hintId} className="-mt-1 text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {children}
      <FieldError id={errorId}>{error}</FieldError>
    </fieldset>
  );
}

/** Toggle `item` in a list, keeping it duplicate-free. */
export function toggleIn<T>(list: readonly T[], item: T, on: boolean): T[] {
  const without = list.filter((x) => x !== item);
  return on ? [...without, item] : without;
}
