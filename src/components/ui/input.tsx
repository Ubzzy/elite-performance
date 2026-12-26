import * as React from "react";

import { cn } from "@/lib/utils";

export const fieldBase = [
  "w-full rounded-lg border border-border bg-surface-2 px-3.5 text-base text-foreground sm:text-sm",
  "placeholder:text-subtle transition-[border-color,box-shadow] duration-150",
  "hover:border-border-strong focus-visible:border-accent focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-accent/40",
  "disabled:cursor-not-allowed disabled:opacity-50",
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:ring-danger/40",
].join(" ");

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  ref?: React.Ref<HTMLInputElement>;
};

export function Input({ className, type = "text", ...props }: InputProps) {
  return <input type={type} className={cn(fieldBase, "h-11", className)} {...props} />;
}

/** Inline error text for a field; link it with aria-describedby. */
export function FieldError({ id, children }: { id?: string; children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="text-sm text-danger">
      {children}
    </p>
  );
}

/** Helper text under a field; link it with aria-describedby. */
export function FieldHint({ id, children }: { id?: string; children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="text-xs text-muted">
      {children}
    </p>
  );
}
