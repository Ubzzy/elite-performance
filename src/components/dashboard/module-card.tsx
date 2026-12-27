import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import { useInScene } from "./scene";

export interface ModuleCardProps {
  title: string;
  icon: LucideIcon;
  /** The one header action, e.g. "Plan". `srLabel` gives it a fuller accessible name. */
  link?: { href: string; label: string; srLabel?: string };
  /** Colour of the small icon beside the label. */
  tone?: "accent" | "secondary" | "warning" | "success";
  /** The hero module: a lighter surface so it reads first. */
  hero?: boolean;
  className?: string;
  children: React.ReactNode;
}

const chip = {
  accent: "text-accent-ink",
  secondary: "text-secondary",
  warning: "text-warning",
  success: "text-success",
} as const;

/** Consistent shell for every dashboard module. */
export function ModuleCard({
  title,
  icon: Icon,
  link,
  tone = "accent",
  hero = false,
  className,
  children,
}: ModuleCardProps) {
  const headingId = React.useId();
  // Over the dashboard's scene: glass panes on an 8-point rhythm, and the hero
  // drops its small label (its title already says what it is).
  const glass = useInScene();
  return (
    <Card
      className={cn(
        "flex h-full min-w-0 flex-col",
        glass
          ? hero
            ? "glass-hero relative rounded-2xl"
            : "glass-panel rounded-2xl"
          : hero && "bg-surface-2",
        className,
      )}
    >
      <section aria-labelledby={headingId} className="@container/card flex flex-1 flex-col">
        <header
          className={cn(
            "flex items-center justify-between gap-2 px-5 pt-5 pb-2 @max-3xs/card:px-4 @max-3xs/card:pt-4",
            glass && "px-6 pt-6 @max-3xs/card:px-4 @max-3xs/card:pt-4",
            // The hero's one link sits in its corner, so the title starts at the top.
            glass && hero && "absolute top-3 right-4 z-10 p-0 @max-3xs/card:p-0",
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Icon
              className={cn("size-4 shrink-0", chip[tone], glass && hero && "hidden")}
              aria-hidden="true"
            />
            <h2
              id={headingId}
              className={cn(
                "truncate text-xs font-semibold uppercase tracking-[0.12em] text-muted",
                glass && hero && "sr-only",
              )}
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
            glass && "px-6 pb-6 @max-3xs/card:px-4 @max-3xs/card:pb-4",
            glass && hero && "pt-6",
          )}
        >
          {children}
        </div>
      </section>
    </Card>
  );
}
