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
  /** Colour of the small icon beside the label. */
  tone?: "accent" | "secondary" | "warning" | "success";
  /** The hero module: a lighter surface so it reads first. */
  hero?: boolean;
  /** On phones, drop the card and show the module as a scoreboard band with a coloured top rule. */
  band?: boolean;
  className?: string;
  children: React.ReactNode;
}

const chip = {
  accent: "text-accent",
  secondary: "text-secondary",
  warning: "text-warning",
  success: "text-success",
} as const;

const bandRule = {
  accent: "max-sm:border-accent",
  secondary: "max-sm:border-secondary",
  warning: "max-sm:border-warning",
  success: "max-sm:border-success",
} as const;

/** Consistent shell for every dashboard module. */
export function ModuleCard({
  title,
  icon: Icon,
  link,
  tone = "accent",
  hero = false,
  band = false,
  className,
  children,
}: ModuleCardProps) {
  const headingId = React.useId();
  return (
    <Card
      className={cn(
        "flex h-full min-w-0 flex-col",
        hero && "bg-surface-2",
        band && ["max-sm:rounded-none max-sm:border-t-2 max-sm:bg-transparent", bandRule[tone]],
        className,
      )}
    >
      <section aria-labelledby={headingId} className="@container/card flex flex-1 flex-col">
        <header
          className={cn(
            "flex items-center justify-between gap-2 px-5 pt-5 pb-2 @max-3xs/card:px-4 @max-3xs/card:pt-4",
            band && "max-sm:px-0 max-sm:pt-3",
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Icon className={cn("size-4 shrink-0", chip[tone])} aria-hidden="true" />
            <h2
              id={headingId}
              className="truncate text-xs font-semibold uppercase tracking-[0.12em] text-muted"
            >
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
        <div
          className={cn(
            "@container flex flex-1 flex-col px-5 pb-5 @max-3xs/card:px-4 @max-3xs/card:pb-4",
            band && "max-sm:px-0 max-sm:pb-1",
          )}
        >
          {children}
        </div>
      </section>
    </Card>
  );
}
