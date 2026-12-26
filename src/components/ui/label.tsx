import * as React from "react";

import { cn } from "@/lib/utils";

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  /** Appends a muted "(optional)" hint. */
  optional?: boolean;
}

export function Label({ className, optional, children, ...props }: LabelProps) {
  return (
    <label className={cn("text-sm font-medium text-foreground", className)} {...props}>
      {children}
      {optional ? <span className="ml-1 font-normal text-subtle">(optional)</span> : null}
    </label>
  );
}
