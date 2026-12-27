import type { LucideIcon } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  /** Primary/secondary actions (buttons or links). */
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
  /** A small drawing of what the screen will hold, shown in place of the icon. */
  visual?: React.ReactNode;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
  visual,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-14",
        className,
      )}
    >
      {visual ? (
        <div className="mb-1 w-32" aria-hidden="true">
          {visual}
        </div>
      ) : Icon ? (
        <div className="mb-1 flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
          <Icon className="size-6" aria-hidden="true" />
        </div>
      ) : null}
      <h3 className="font-display text-xl font-bold text-foreground">{title}</h3>
      {description ? <div className="max-w-md text-sm leading-relaxed text-muted">{description}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}
