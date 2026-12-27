"use client";

import { BellRing, Minus, Pause, Play, Plus, SkipForward, Timer, X } from "lucide-react";
import * as React from "react";

import type { RestTimer } from "@/lib/training/use-rest-timer";
import { formatClock } from "@/lib/training/workout";

/**
 * Sticky rest countdown above the mobile tab bar. The visible clock is a
 * role="timer" (not announced every second); a separate polite live region
 * announces when the rest is over.
 */
export function RestTimerBar({ timer }: { timer: RestTimer }) {
  const pct = timer.total > 0 ? Math.min(100, Math.max(0, (timer.remaining / timer.total) * 100)) : 0;
  const visible = timer.active || timer.over !== null;

  // Toasts read this offset so they sit above the bar instead of covering it.
  React.useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.style.setProperty("--rest-bar-offset", "5.25rem");
    return () => {
      root.style.removeProperty("--rest-bar-offset");
    };
  }, [visible]);

  return (
    <>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {timer.announcement}
      </div>
      {!timer.active && timer.over ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-height)+var(--safe-bottom)+0.5rem)] z-40 px-3 md:bottom-4 md:left-[var(--sidebar-width)] md:px-6">
          <section
            aria-label="Rest over"
            className="pointer-events-auto mx-auto flex max-w-3xl animate-rise items-center gap-3 rounded-2xl border border-accent/50 bg-accent-soft p-2 pl-4 shadow-pop backdrop-blur"
          >
            <BellRing className="size-5 shrink-0 text-accent-ink" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-base leading-tight font-bold text-foreground">Rest over</p>
              <p className="truncate text-sm text-muted">
                {timer.over.label ? `Next: ${timer.over.label}` : "Time for your next set"}
              </p>
            </div>
            <button
              type="button"
              onClick={timer.dismiss}
              aria-label="Dismiss rest over"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-3 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </section>
        </div>
      ) : null}
      {timer.active ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-height)+var(--safe-bottom)+0.5rem)] z-40 px-3 md:bottom-4 md:left-[var(--sidebar-width)] md:px-6">
          <section
            aria-label="Rest timer"
            className="pointer-events-auto mx-auto max-w-3xl animate-rise overflow-hidden rounded-2xl border border-border-strong bg-surface-2/95 shadow-pop backdrop-blur"
          >
            <div className="h-1 w-full bg-surface-3">
              <div
                className="h-full bg-accent motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-linear"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center gap-2 p-2 pl-4">
              <Timer className="size-5 shrink-0 text-accent-ink" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-muted">{timer.paused ? "Rest paused" : "Rest"}</p>
                <p
                  role="timer"
                  aria-label="Rest time remaining"
                  className={`tabular font-display text-[2rem] font-bold leading-none ${timer.paused ? "text-muted" : "text-foreground"}`}
                >
                  {formatClock(timer.remaining)}
                </p>
              </div>
              <button
                type="button"
                onClick={timer.paused ? timer.resume : timer.pause}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-transparent bg-surface-3 hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label={timer.paused ? "Resume rest" : "Pause rest"}
              >
                {timer.paused ? (
                  <Play className="size-4" aria-hidden="true" />
                ) : (
                  <Pause className="size-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => timer.adjust(-15)}
                className="inline-flex h-11 min-w-11 items-center justify-center gap-0.5 rounded-lg border border-transparent bg-surface-3 px-2 text-sm font-semibold hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label="Subtract 15 seconds"
              >
                <Minus className="size-3.5" aria-hidden="true" />
                15s
              </button>
              <button
                type="button"
                onClick={() => timer.adjust(15)}
                className="inline-flex h-11 min-w-11 items-center justify-center gap-0.5 rounded-lg border border-transparent bg-surface-3 px-2 text-sm font-semibold hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label="Add 15 seconds"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                15s
              </button>
              <button
                type="button"
                onClick={timer.skip}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-foreground hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <SkipForward className="size-4" aria-hidden="true" />
                Skip
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
