import * as React from "react";

import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  /** Buttons or links aligned to the right on wide screens. */
  actions?: React.ReactNode;
  /** Small label above the title, e.g. a date. */
  eyebrow?: React.ReactNode;
  /** Extra classes for the actions container, e.g. to hide it on phones. */
  actionsClassName?: string;
  /** Extra classes for the title, e.g. a smaller size over the dashboard's scene. */
  titleClassName?: string;
  className?: string;
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  actionsClassName,
  titleClassName,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn("mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="flex min-w-0 flex-col gap-1.5">
        {eyebrow ? (
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle [.scene-header_&]:text-foreground">
            {eyebrow}
          </div>
        ) : null}
        <h1
          className={cn(
            "font-display text-[2.25rem] leading-[0.92] font-bold uppercase text-foreground text-balance sm:text-[3rem]",
            titleClassName,
          )}
        >
          {title}
        </h1>
        {description ? (
          <div className="max-w-2xl text-sm leading-relaxed text-muted sm:text-base">{description}</div>
        ) : null}
      </div>
      {actions ? (
        <div className={cn("flex shrink-0 flex-wrap items-center gap-2", actionsClassName)}>{actions}</div>
      ) : null}
    </header>
  );
}
