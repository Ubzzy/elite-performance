"use client";

import { useSyncExternalStore } from "react";

/**
 * A shared ticking clock. Components read the current time through
 * useSyncExternalStore, so render stays pure and every consumer of the same
 * interval shares one timer. The server snapshot is 0 ("unknown"), which keeps
 * hydration deterministic; callers treat 0 as "not yet known".
 */
interface Clock {
  now: number;
  listeners: Set<() => void>;
  timer: ReturnType<typeof setInterval> | null;
}

const clocks = new Map<number, Clock>();

function clockFor(intervalMs: number): Clock {
  let clock = clocks.get(intervalMs);
  if (!clock) {
    clock = { now: 0, listeners: new Set(), timer: null };
    clocks.set(intervalMs, clock);
  }
  return clock;
}

function subscribeTo(intervalMs: number) {
  return (onChange: () => void) => {
    const clock = clockFor(intervalMs);
    clock.listeners.add(onChange);
    if (!clock.timer) {
      clock.now = Date.now();
      clock.timer = setInterval(() => {
        clock.now = Date.now();
        clock.listeners.forEach((l) => l());
      }, intervalMs);
    }
    // Fresh value for the new subscriber straight away.
    clock.now = Date.now();
    queueMicrotask(onChange);
    return () => {
      clock.listeners.delete(onChange);
      if (clock.listeners.size === 0 && clock.timer) {
        clearInterval(clock.timer);
        clock.timer = null;
      }
    };
  };
}

const subscribers = new Map<number, (onChange: () => void) => () => void>();

/** Milliseconds since the epoch, updated every `intervalMs`; 0 before mount. */
export function useNow(intervalMs = 1000): number {
  let subscribe = subscribers.get(intervalMs);
  if (!subscribe) {
    subscribe = subscribeTo(intervalMs);
    subscribers.set(intervalMs, subscribe);
  }
  return useSyncExternalStore(
    subscribe,
    () => clockFor(intervalMs).now,
    () => 0,
  );
}
