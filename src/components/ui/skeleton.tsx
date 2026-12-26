import * as React from "react";

import { cn } from "@/lib/utils";

/** Decorative loading placeholder. Pair with an aria-busy region or sr-only text. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("skeleton-shimmer rounded-lg", className)} {...props} />;
}
