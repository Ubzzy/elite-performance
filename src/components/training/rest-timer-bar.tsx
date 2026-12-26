"use client";

import { Minus, Pause, Play, Plus, SkipForward, Timer } from "lucide-react";

import type { RestTimer } from "@/lib/training/use-rest-timer";
import { formatClock } from "@/lib/training/workout";

/**
 * Sticky rest countdown above the mobile tab bar. The visible clock is a
 * role="timer" (not announced every second); a separate polite live region
 * announces when the rest is over.
 */
export function RestTimerBar({ timer }: { timer: RestTimer }) {
  const pct = timer.total > 0 ? Math.min(100, Math.max(0, (timer.remaining / timer.total) * 100)) : 0;
  return (
    <>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {timer.announcement}
      </div>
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
              <Timer className="size-5 shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-muted">{timer.paused ? "Rest paused" : "Rest"}</p>
                <p
                  role="timer"
                  aria-label="Rest time remaining"
                  className={`tabular text-2xl font-bold leading-none ${timer.paused ? "text-muted" : "text-foreground"}`}
                >
                  {formatClock(timer.remaining)}
                </p>
              </div>
              <button
                type="button"
                onClick={timer.paused ? timer.resume : timer.pause}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-3 hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
                className="inline-flex h-11 min-w-11 items-center justify-center gap-0.5 rounded-lg border border-border bg-surface-3 px-2 text-sm font-semibold hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label="Subtract 15 seconds"
              >
                <Minus className="size-3.5" aria-hidden="true" />
                15s
              </button>
              <button
                type="button"
                onClick={() => timer.adjust(15)}
                className="inline-flex h-11 min-w-11 items-center justify-center gap-0.5 rounded-lg border border-border bg-surface-3 px-2 text-sm font-semibold hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
