"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

import { Wordmark } from "./logo";
import { isActivePath, MOBILE_LABELS, PRIMARY_NAV } from "./nav-config";

/** Sticky top bar on small screens: wordmark + settings. */
export function MobileHeader() {
  const pathname = usePathname();
  const settingsActive = isActivePath(pathname, "/app/settings");
  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md md:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/app" aria-label="ELITE PERFORMANCE dashboard" className="rounded-lg">
          <Wordmark compact />
        </Link>
        <Link
          href="/app/settings"
          aria-label="Settings"
          aria-current={settingsActive ? "page" : undefined}
          className={cn(
            "inline-flex size-11 items-center justify-center rounded-lg transition-colors",
            settingsActive
              ? "bg-accent-soft text-accent"
              : "text-muted hover:bg-surface-2 hover:text-foreground",
          )}
        >
          <Settings className="size-5" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}

/** Fixed bottom tab bar on small screens. */
export function MobileTabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto grid h-[var(--tabbar-height)] max-w-lg grid-cols-5">
        {PRIMARY_NAV.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 flex-1 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium transition-colors",
                  active ? "text-accent" : "text-muted hover:text-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-0 h-0.5 w-8 rounded-full bg-accent transition-opacity",
                    active ? "opacity-100" : "opacity-0",
                  )}
                />
                <Icon className="size-[1.35rem]" aria-hidden="true" />
                {MOBILE_LABELS[item.href] ?? item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
