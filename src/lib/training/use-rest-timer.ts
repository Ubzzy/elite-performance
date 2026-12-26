"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useNow } from "./use-now";

export interface RestTimer {
  /** Seconds left (0 when idle). */
  remaining: number;
  /** Length of the current rest in seconds (changes with +/-). */
  total: number;
  active: boolean;
  /** True while a running rest is paused. */
  paused: boolean;
  /** Text for an aria-live region; changes when a rest finishes. */
  announcement: string;
  start: (seconds: number, label?: string) => void;
  adjust: (deltaSeconds: number) => void;
  skip: () => void;
  pause: () => void;
  resume: () => void;
}

/**
 * Countdown for rest between sets. Stores an absolute end time, so it stays
 * correct if the tab is throttled in the background. When time is up it
 * vibrates (where supported) and updates `announcement` for screen readers.
 * Pausing stores the time left and clears the end time; resuming sets a new
 * end time from it.
 */
export function useRestTimer(): RestTimer {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [pausedMs, setPausedMs] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const labelRef = useRef<string | undefined>(undefined);
  const now = useNow(250);

  const remaining =
    pausedMs !== null
      ? Math.max(0, Math.ceil(pausedMs / 1000))
      : endsAt !== null && now > 0
        ? Math.max(0, Math.ceil((endsAt - now) / 1000))
        : 0;
  const finished = endsAt !== null && now > 0 && now >= endsAt;

  useEffect(() => {
    if (!finished) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate([180, 90, 180]);
      }
    } catch {
      // Vibration is optional.
    }
    const label = labelRef.current;
    // Defer state updates out of the effect body (no cascading render).
    const t = setTimeout(() => {
      setEndsAt(null);
      setAnnouncement(label ? `Rest complete. Next: ${label}.` : "Rest complete. Time for your next set.");
    }, 0);
    return () => clearTimeout(t);
  }, [finished]);

  const start = useCallback((seconds: number, label?: string) => {
    if (!(seconds > 0)) return;
    labelRef.current = label;
    setTotal(seconds);
    setPausedMs(null);
    setEndsAt(Date.now() + seconds * 1000);
    setAnnouncement("");
  }, []);

  const adjust = useCallback((delta: number) => {
    setPausedMs((prev) => (prev === null ? prev : Math.max(1000, prev + delta * 1000)));
    setEndsAt((prev) => {
      if (prev === null) return prev;
      const next = Math.max(Date.now() + 1000, prev + delta * 1000);
      return next;
    });
    setTotal((t) => Math.max(1, t + delta));
  }, []);

  const skip = useCallback(() => {
    setEndsAt(null);
    setPausedMs(null);
    setAnnouncement("Rest skipped.");
  }, []);

  const pause = useCallback(() => {
    if (endsAt === null) return;
    setPausedMs(Math.max(1000, endsAt - Date.now()));
    setEndsAt(null);
    setAnnouncement("Rest paused.");
  }, [endsAt]);

  const resume = useCallback(() => {
    if (pausedMs === null) return;
    setEndsAt(Date.now() + pausedMs);
    setPausedMs(null);
    setAnnouncement("Rest resumed.");
  }, [pausedMs]);

  return {
    remaining,
    total,
    active: endsAt !== null || pausedMs !== null,
    paused: pausedMs !== null,
    announcement,
    start,
    adjust,
    skip,
    pause,
    resume,
  };
}
