import { cn } from "@/lib/utils";

/** Geometric mark: a rising bar chart inside a rounded square. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("size-8 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path
        d="M8 23v-4M13.33 23v-8M18.67 23v-11M24 23V9"
        stroke="var(--accent-foreground)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Wordmark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="text-[0.95rem] font-extrabold tracking-[0.14em] text-foreground">ELITE</span>
        {compact ? <span className="sr-only"> Performance, home</span> : null}
        {compact ? null : (
          <span className="mt-0.5 text-[0.62rem] font-semibold tracking-[0.32em] text-muted">
            {" "}PERFORMANCE<span className="sr-only">, home</span>
          </span>
        )}
      </span>
    </span>
  );
}
