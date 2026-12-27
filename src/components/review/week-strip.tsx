import { Check, Ellipsis, Plus, X } from "lucide-react";

import { shortDate } from "@/components/charts/theme";
import type { DayStatus, WeekDay } from "@/lib/domain/coach/week";
import { cn } from "@/lib/utils";

const LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const STATUS_TEXT: Record<DayStatus, string> = {
  done: "done",
  extra: "extra session",
  missed: "missed",
  unfinished: "started but not finished",
  today: "planned today, not logged yet",
  upcoming: "planned",
  rest: "rest day",
};

/** One sentence per day for screen readers. */
export function describeWeekDay(d: WeekDay): string {
  const when = `${d.isToday ? "Today, " : ""}${LONG[d.weekday]} ${shortDate(d.date)}`;
  const title =
    d.sessions.length > 0
      ? d.sessions.map((s) => s.title).join(" and ")
      : d.unfinished.length > 0
        ? d.unfinished.map((s) => s.title).join(" and ")
        : d.plannedTitle;
  return `${when}: ${title ? `${title}, ` : ""}${STATUS_TEXT[d.status]}${d.sets > 0 ? `, ${d.sets} working sets` : ""}.`;
}

/**
 * Monday-to-Sunday strip. Each state has its own shape and icon as well as
 * colour: filled with a tick (done), filled with a plus (extra), crossed
 * outline (missed), tinted with dots (started, not finished), ringed
 * (today), dashed outline (planned) and a small dot (rest).
 */
export function WeekStrip({
  days,
  className,
  size = "md",
}: {
  days: WeekDay[];
  className?: string;
  size?: "sm" | "md";
}) {
  // Cells shrink with narrow cards (seven must always fit) but never grow past 32–36 px.
  const cell = size === "sm" ? "aspect-square w-full max-w-8" : "aspect-square w-full max-w-9";
  return (
    <ol className={cn("grid grid-cols-7 gap-0.5 sm:gap-1", className)} aria-label="This week, Monday to Sunday">
      {days.map((d) => (
        <li key={d.date} className="flex min-w-0 flex-col items-center gap-1.5">
          <span className="sr-only">{describeWeekDay(d)}</span>
          <span
            aria-hidden="true"
            className={cn(
              "flex items-center justify-center rounded-full [&_svg]:size-[min(1rem,60%)]",
              cell,
              d.status === "done" && "bg-accent text-accent-foreground",
              d.status === "extra" && "bg-accent/70 text-accent-foreground",
              d.status === "missed" && "border-2 border-warning/70 text-warning",
              d.status === "unfinished" && "border-2 border-accent/70 bg-accent-soft text-accent-ink",
              d.status === "today" && "border-2 border-accent text-accent-ink",
              d.status === "upcoming" && "border-2 border-dashed border-border-strong",
            )}
          >
            {d.status === "done" ? <Check strokeWidth={3} /> : null}
            {d.status === "extra" ? <Plus strokeWidth={3} /> : null}
            {d.status === "missed" ? <X strokeWidth={3} /> : null}
            {d.status === "unfinished" ? <Ellipsis strokeWidth={3} /> : null}
            {d.status === "today" ? <span className="size-1.5 rounded-full bg-accent" /> : null}
            {d.status === "rest" ? <span className="size-1.5 rounded-full bg-surface-3" /> : null}
          </span>
          <span
            aria-hidden="true"
            className={cn("text-xs", d.isToday ? "font-semibold text-foreground" : "text-subtle")}
          >
            {LETTER[d.weekday]}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Legend for the strip (shown where there's room). */
export function WeekStripLegend({ className, unfinished = false }: { className?: string; unfinished?: boolean }) {
  const item = "inline-flex items-center gap-1.5";
  return (
    <div aria-hidden="true" className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-subtle", className)}>
      <span className={item}>
        <span className="flex size-3.5 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Check className="size-2.5" strokeWidth={4} />
        </span>
        Done
      </span>
      <span className={item}>
        <span className="size-3.5 rounded-full border-2 border-warning/70" />
        Missed
      </span>
      {unfinished ? (
        <span className={item}>
          <span className="size-3.5 rounded-full border-2 border-accent/70 bg-accent-soft" />
          Not finished
        </span>
      ) : null}
      <span className={item}>
        <span className="size-3.5 rounded-full border-2 border-dashed border-border-strong" />
        Planned
      </span>
      <span className={item}>
        <span className="size-1.5 rounded-full bg-surface-3" />
        Rest
      </span>
    </div>
  );
}
