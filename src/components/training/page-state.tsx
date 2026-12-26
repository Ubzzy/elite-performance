import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Loading placeholder with an accessible status message. */
export function LoadingBlock({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={i === 0 ? "h-28 w-full rounded-xl" : "h-16 w-full rounded-xl"} />
      ))}
    </div>
  );
}

/** Inline error with a retry button. */
export function ErrorBlock({
  title = "Something went wrong",
  error,
  onRetry,
}: {
  title?: string;
  error: Error | null | undefined;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border border-danger/30 bg-danger-soft p-5 sm:flex-row sm:items-center"
    >
      <AlertTriangle className="size-5 shrink-0 text-danger" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground">{title}</p>
        {error?.message ? <p className="mt-0.5 text-sm text-muted">{error.message}</p> : null}
      </div>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/** Safety reminder shown on training screens. */
export function PainNote({ className }: { className?: string }) {
  return (
    <p className={className ?? "text-xs leading-relaxed text-subtle"}>
      Normal muscle soreness is expected. Pain is different: if a movement hurts, stop that exercise and swap
      it or skip it. Good technique always comes before more weight.
    </p>
  );
}
