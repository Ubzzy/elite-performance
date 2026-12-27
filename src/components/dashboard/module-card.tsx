import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ModuleCardProps {
  title: string;
  icon: LucideIcon;
  /** The one header action, e.g. "Plan". `srLabel` gives it a fuller accessible name. */
  link?: { href: string; label: string; srLabel?: string };
  /** Accent colour for the icon chip. */
  tone?: "accent" | "secondary" | "warning" | "success";
  className?: string;
  children: React.ReactNode;
}

const chip = {
  accent: "bg-accent-soft text-accent",
  secondary: "bg-secondary-soft text-secondary",
  warning: "bg-warning-soft text-warning",
  success: "bg-success-soft text-success",
} as const;

/** Consistent shell for every dashboard module. */
export function ModuleCard({
  title,
  icon: Icon,
  link,
  tone = "accent",
  className,
  children,
}: ModuleCardProps) {
  const headingId = React.useId();
  return (
    <Card className={cn("flex h-full min-w-0 flex-col", className)}>
      <section aria-labelledby={headingId} className="@container/card flex flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 px-5 pt-5 pb-3 @max-3xs/card:px-4 @max-3xs/card:pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", chip[tone])}>
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <h2 id={headingId} className="truncate text-sm font-semibold tracking-tight text-foreground">
              {title}
            </h2>
          </div>
          {link ? (
            <Link
              href={link.href}
              aria-label={link.srLabel}
              className="-mr-2 inline-flex h-9 shrink-0 items-center gap-0.5 rounded-lg pr-1 pl-2 text-xs font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
            >
              <span className="@max-3xs/card:sr-only">{link.label}</span>
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </header>
        <div className="@container flex flex-1 flex-col px-5 pb-5 @max-3xs/card:px-4 @max-3xs/card:pb-4">
          {children}
        </div>
      </section>
    </Card>
  );
}
