"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useSession } from "@/lib/data/provider";
import { cn } from "@/lib/utils";

import { Wordmark } from "./logo";
import { isActivePath, PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "./nav-config";

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActivePath(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
        active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-foreground",
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {item.label}
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { mode, email, signOut } = useSession();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-width)] flex-col border-r border-border bg-surface md:flex">
      <div className="flex h-16 items-center px-5">
        <Link href="/app" aria-label="ELITE PERFORMANCE dashboard" className="rounded-lg">
          <Wordmark />
        </Link>
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
        <ul className="flex flex-col gap-1">
          {PRIMARY_NAV.map((item) => (
            <li key={item.href}>
              <SidebarLink item={item} pathname={pathname} />
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-[0.7rem] font-semibold uppercase tracking-wider text-subtle">More</p>
          <ul className="flex flex-col gap-1">
            {SECONDARY_NAV.map((item) => (
              <li key={item.href}>
                <SidebarLink item={item} pathname={pathname} />
              </li>
            ))}
          </ul>
        </div>
      </nav>
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-2 rounded-lg px-2 py-1.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">
              {mode === "demo" ? "Demo visitor" : (email ?? "Signed in")}
            </p>
            <p className="text-xs text-subtle">
              {mode === "demo" ? "Data stays in this browser" : "Private account"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label={mode === "demo" ? "Exit demo" : "Sign out"}
            title={mode === "demo" ? "Exit demo" : "Sign out"}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
