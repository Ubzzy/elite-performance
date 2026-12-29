import { WORDMARK } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * The app mark: a split "E" whose middle bar points forward.
 * One shape, one colour, drawn on a 32-unit grid so it stays crisp at 16 px.
 */
export const MARK_PATH = "M6 6h5v20H6zM13 6h12v5H13zM13 13.5h10l5 2.5-5 2.5H13zM13 21h12v5H13z";

export function LogoMark({
  className,
  title,
  tile = false,
}: {
  className?: string;
  title?: string;
  /** Draw the mark on a coal tile, as in the app icon. */
  tile?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("size-8 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {tile ? <rect width="32" height="32" rx="7" fill="var(--surface-2)" /> : null}
      <path
        d={MARK_PATH}
        fill="var(--accent)"
        transform={tile ? "translate(3 3) scale(0.8125)" : undefined}
      />
    </svg>
  );
}

export function Wordmark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className="size-7" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.35rem] leading-[0.85] font-extrabold tracking-[0.02em] text-foreground">
          {WORDMARK.main}
        </span>
        {compact ? <span className="sr-only"> {WORDMARK.sub}, home</span> : null}
        {compact ? null : (
          <span className="mt-1 text-[0.56rem] font-semibold tracking-[0.36em] text-muted">
            {" "}
            {WORDMARK.sub}
            <span className="sr-only">, home</span>
          </span>
        )}
      </span>
    </span>
  );
}
