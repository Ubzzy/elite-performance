"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

import { Wordmark } from "./logo";
import { isActivePath, MOBILE_COACH, MOBILE_TABS } from "./nav-config";
import { sceneKind } from "./scene-paths";

/** Sticky top bar on small screens: wordmark, coach and settings. */
export function MobileHeader() {
  const pathname = usePathname();
  const settingsActive = isActivePath(pathname, "/app/settings");
  const coachActive = isActivePath(pathname, MOBILE_COACH.href);
  const CoachIcon = MOBILE_COACH.icon;
  return (
    <header
      className={cn(
        "pt-safe sticky top-0 z-30 backdrop-blur-md md:hidden",
        // Over a scene the bar is dark glass, so the photo runs behind it. It stays dark enough
        // to read once the page scrolls past the photo, also on the light theme's paper.
        sceneKind(pathname) ? "on-scene bg-background/70 backdrop-saturate-150" : "bg-background/90",
      )}
    >
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/app" className="rounded-lg">
          <Wordmark compact />
        </Link>
        <div className="flex items-center gap-1">
          <Link
            href={MOBILE_COACH.href}
            aria-current={coachActive ? "page" : undefined}
            className={cn(
              "inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
              coachActive
                ? "bg-surface-2 text-accent-ink"
                : "text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <CoachIcon className="size-5" aria-hidden="true" />
            {MOBILE_COACH.label}
          </Link>
          <Link
            href="/app/settings"
            aria-label="Settings"
            aria-current={settingsActive ? "page" : undefined}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-lg transition-colors",
              settingsActive
                ? "bg-surface-2 text-accent-ink"
                : "text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <Settings className="size-5" aria-hidden="true" />
          </Link>
        </div>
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
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/95 backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto grid h-[var(--tabbar-height)] max-w-lg grid-cols-5">
        {MOBILE_TABS.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                  active ? "text-foreground" : "text-subtle hover:text-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -top-px h-[3px] w-10 rounded-b-full bg-accent transition-opacity",
                    active ? "opacity-100" : "opacity-0",
                  )}
                />
                <Icon className={cn("size-[1.35rem]", active && "text-accent-ink")} aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
