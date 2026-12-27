import { Check } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RingProgress } from "@/components/ui/ring-progress";
import { cn } from "@/lib/utils";

const sets = [
  { n: 1, kg: 80, reps: 8, last: "77.5 × 8", done: true },
  { n: 2, kg: 80, reps: 8, last: "77.5 × 8", done: true },
  { n: 3, kg: 80, reps: 7, last: "77.5 × 7", done: false },
];

/**
 * Static, illustrative preview of the logging screen. Rendered from JSX (no
 * screenshots) and labelled as sample data.
 */
export function ProductPreview({ className }: { className?: string }) {
  return (
    <figure className={cn("relative", className)}>
      <div
        aria-hidden="true"
        className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-[radial-gradient(60%_60%_at_50%_40%,rgb(255_107_44/0.14),transparent_70%)]"
      />
      <div className="rounded-2xl border border-border-strong bg-surface p-4 shadow-pop sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Today · Upper A</p>
            <p className="mt-1 text-lg font-semibold">Barbell bench press</p>
          </div>
          <Badge variant="success">+2.5 kg suggested</Badge>
        </div>
        <ul className="mt-4 flex flex-col gap-2">
          {sets.map((s) => (
            <li
              key={s.n}
              className={cn(
                "grid grid-cols-[2rem_1fr_1fr_auto] items-center gap-3 rounded-xl border px-3 py-2.5 text-sm",
                s.done ? "border-accent/25 bg-accent-soft" : "border-border bg-surface-2",
              )}
            >
              <span className="tabular text-muted">#{s.n}</span>
              <span className="tabular font-semibold">
                {s.kg} kg × {s.reps}
              </span>
              <span className="tabular text-xs text-muted">last {s.last}</span>
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-lg",
                  s.done
                    ? "bg-accent text-accent-foreground"
                    : "border border-border-strong text-transparent",
                )}
              >
                <Check className="size-4" aria-hidden="true" />
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-5 grid grid-cols-[auto_1fr] items-center gap-4 rounded-xl border border-border bg-surface-2 p-4">
          <RingProgress
            value={78}
            label="Readiness estimate"
            valueText="78 out of 100"
            size={72}
            thickness={7}
            tone="secondary"
          >
            <span className="tabular text-base font-semibold">78</span>
          </RingProgress>
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">Protein</span>
              <span className="tabular font-medium">112 / 160 g</span>
            </div>
            <Progress value={112} max={160} label="Protein" valueText="112 of 160 grams" size="sm" />
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">Water</span>
              <span className="tabular font-medium">1.8 / 3.0 L</span>
            </div>
            <Progress
              value={1.8}
              max={3}
              label="Water"
              valueText="1.8 of 3 litres"
              size="sm"
              tone="secondary"
            />
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-subtle">
        Illustrative preview with sample data
      </figcaption>
    </figure>
  );
}
