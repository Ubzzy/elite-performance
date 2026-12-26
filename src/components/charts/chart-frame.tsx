"use client";

import * as React from "react";
import { ResponsiveContainer } from "recharts";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};

/** True only in the browser after hydration (false during server rendering). */
export function useIsClient(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

export interface ChartFrameProps {
  /** Fixed pixel height; width follows the container. */
  height: number;
  /** Accessible summary of what the chart shows. */
  label: string;
  className?: string;
  children: React.ReactElement;
}

/**
 * Client-only wrapper around Recharts' ResponsiveContainer. Recharts measures
 * the DOM, so it never renders on the server; a same-height skeleton holds
 * the space until hydration, so the layout doesn't jump.
 */
export function ChartFrame({ height, label, className, children }: ChartFrameProps) {
  const isClient = useIsClient();
  return (
    <div role="img" aria-label={label} className={cn("w-full min-w-0", className)} style={{ height }}>
      {isClient ? (
        <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 320, height }}>
          {children}
        </ResponsiveContainer>
      ) : (
        <Skeleton className="h-full w-full" />
      )}
    </div>
  );
}
