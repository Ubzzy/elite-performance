"use client";

import { usePathname, useRouter } from "next/navigation";
import * as React from "react";

import { useDataStore } from "@/lib/data/provider";
import { cn } from "@/lib/utils";

import { AppSkeleton } from "./app-skeleton";
import { DemoBanner } from "./demo-banner";
import { Wordmark } from "./logo";
import { MobileHeader, MobileTabBar } from "./mobile-nav";
import { sceneKind } from "./scene-paths";
import { Sidebar } from "./sidebar";
import { SyncStatus } from "./sync-status";

const ONBOARDING_PATH = "/app/onboarding";
const WORKOUT_PATH = "/app/training/workout";

/**
 * Client-side guard + chrome for /app/*.
 *
 * The guard is a UX convenience, not security: data access is authorized by
 * Supabase row-level security on every query, so a user who bypasses this
 * component still only sees their own rows.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { status, mode, profile, signedOutRedirect, refreshProfile } = useDataStore();
  const pathname = usePathname();
  const router = useRouter();

  const onOnboarding = pathname === ONBOARDING_PATH || pathname.startsWith(`${ONBOARDING_PATH}/`);
  const needsOnboarding = status === "ready" && (!profile || !profile.onboardingComplete);
  const mustRedirectToOnboarding = needsOnboarding && !onOnboarding;

  React.useEffect(() => {
    if (status === "signed_out") router.replace(signedOutRedirect);
  }, [status, signedOutRedirect, router]);

  React.useEffect(() => {
    if (!mustRedirectToOnboarding) return;
    let cancelled = false;
    // Re-read first, in case the profile was just saved elsewhere.
    refreshProfile()
      .catch(() => null)
      .then((p) => {
        if (!cancelled && (!p || !p.onboardingComplete)) router.replace(ONBOARDING_PATH);
      });
    return () => {
      cancelled = true;
    };
  }, [mustRedirectToOnboarding, refreshProfile, router]);

  if (status !== "ready" || mustRedirectToOnboarding) return <AppSkeleton />;

  // Onboarding is a focused flow: no navigation chrome.
  if (onOnboarding) {
    return (
      <div className="min-h-dvh">
        {mode === "demo" ? <DemoBanner /> : null}
        <header className="pt-safe mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Wordmark />
        </header>
        <main id="main-content" className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
          {children}
        </main>
      </div>
    );
  }

  // A running workout gets the whole phone screen: no top bar, tab bar or demo strip.
  const focus = pathname.startsWith(WORKOUT_PATH);
  const scene = sceneKind(pathname);

  return (
    <div className={cn("min-h-dvh", focus && "max-md:[--tabbar-height:0px]")}>
      <Sidebar />
      <div className="relative flex min-h-dvh flex-col md:pl-[var(--sidebar-width)]">
        {/* The dashboard and the training plan draw their scene here, full width behind the header. */}
        {scene ? (
          <div
            id="page-scene"
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 overflow-hidden md:left-[var(--sidebar-width)]",
              scene === "dashboard"
                ? "h-[min(62svh,560px)] lg:h-[600px]"
                : "h-[min(56svh,500px)] lg:h-[480px]",
            )}
          />
        ) : null}
        {focus ? null : <MobileHeader />}
        {mode === "demo" && !focus ? <DemoBanner glass={scene !== null} /> : null}
        <SyncStatus hidden={focus} />
        <main
          id="main-content"
          tabIndex={-1}
          className="relative isolate mx-auto w-full min-w-0 max-w-6xl flex-1 animate-fade-in px-4 pb-[calc(var(--tabbar-height)+var(--safe-bottom)+1.5rem)] pt-6 focus:outline-none sm:px-6 md:pb-12 lg:px-8 lg:pt-10"
        >
          {children}
        </main>
      </div>
      {focus ? null : <MobileTabBar />}
    </div>
  );
}
