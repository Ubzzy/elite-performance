"use client";

import { BookOpen, CalendarDays, History, PersonStanding } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/app/training", label: "Plan", icon: CalendarDays },
  { href: "/app/training/library", label: "Library", icon: BookOpen },
  { href: "/app/training/muscles", label: "Muscles", icon: PersonStanding },
  { href: "/app/training/history", label: "History", icon: History },
] as const;

/** Secondary navigation for the training section (links styled as tabs). */
export function TrainingNav({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Training sections" className={cn("mb-6 border-b border-border", className)}>
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/app/training"
              ? pathname === href || pathname === "/app/training/workout" || pathname === "/app/training/edit"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  active
                    ? "border-accent text-foreground"
                    : "border-transparent text-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
