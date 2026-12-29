import * as React from "react";

import { FieldError } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** A real checkbox with its wording beside it; the whole line is the tap target. */
export function CheckboxField({
  id,
  checked,
  onCheckedChange,
  error,
  disabled,
  children,
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  error?: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-11 items-start gap-3 py-1.5">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onCheckedChange(e.target.checked)}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--accent)]",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        />
        <label htmlFor={id} className="cursor-pointer text-sm leading-relaxed text-foreground">
          {children}
        </label>
      </div>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}
