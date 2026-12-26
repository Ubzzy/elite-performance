import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ModuleCardProps {
  title: string;
  icon: LucideIcon;
  /** Small link in the header, e.g. "Open". */
  link?: { href: string; label: string };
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
    <Card className={cn("flex flex-col animate-rise", className)}>
      <section aria-labelledby={headingId} className="flex flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
          <div className="flex items-center gap-2.5">
            <span className={cn("flex size-8 items-center justify-center rounded-lg", chip[tone])}>
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <h2 id={headingId} className="text-sm font-semibold tracking-tight text-foreground">
              {title}
            </h2>
          </div>
          {link ? (
            <Link
              href={link.href}
              className="-mr-2 inline-flex h-9 items-center rounded-lg px-2 text-xs font-semibold text-muted hover:bg-surface-2 hover:text-foreground"
            >
              {link.label}
            </Link>
          ) : null}
        </header>
        <div className="flex flex-1 flex-col px-5 pb-5">{children}</div>
      </section>
    </Card>
  );
}
