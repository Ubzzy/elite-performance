import { Check, Minus, Plus, Timer } from "lucide-react";

import { cn } from "@/lib/utils";

const done = [
  { n: 1, kg: 80, reps: 8 },
  { n: 2, kg: 80, reps: 8 },
];

/**
 * Static, illustrative preview of the workout screen as it looks in the app:
 * the current set fills the screen, earlier sets fold to slim rows. Rendered
 * from JSX (no screenshots) and labelled as sample data.
 */
export function ProductPreview({ className }: { className?: string }) {
  return (
    <figure className={cn("relative", className)}>
      <div className="overflow-hidden rounded-2xl bg-surface shadow-pop" aria-hidden="true">
        <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
          <Timer className="size-4 text-accent-ink" />
          <span className="tabular font-display text-2xl leading-none font-bold">24:10</span>
          <span className="tabular text-sm text-muted">
            <span className="font-semibold text-foreground">8</span>/18 sets
          </span>
          <span className="ml-auto rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-foreground">
            Finish
          </span>
        </div>
        <div className="flex flex-col gap-3 p-4">
          <div>
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-accent-ink">
              Now · set 3 of 3
            </p>
            <p className="mt-1 font-display text-[1.9rem] leading-[0.95] font-bold uppercase">
              Barbell bench press
            </p>
            <p className="tabular mt-1 text-xs text-muted">3 × 6–10 @ 2 RIR · Rest 2:30</p>
          </div>
          <ul className="flex flex-col gap-1.5">
            {done.map((s) => (
              <li key={s.n} className="flex min-h-11 items-center gap-3 rounded-md bg-success-soft px-3">
                <span className="tabular w-5 font-display text-lg font-bold text-muted">{s.n}</span>
                <span className="tabular font-display text-xl leading-none font-semibold">
                  {s.kg} kg × {s.reps}
                </span>
                <span className="ml-auto flex size-8 items-center justify-center rounded-md bg-success text-background">
                  <Check className="size-4" strokeWidth={3} />
                </span>
              </li>
            ))}
          </ul>
          <div className="rounded-lg bg-surface-2 p-3">
            <p className="tabular flex items-center gap-2 text-xs">
              <span className="flex size-7 items-center justify-center rounded-md bg-accent-soft font-display text-base font-bold text-accent-ink">
                3
              </span>
              <span className="font-medium uppercase tracking-[0.1em] text-muted">Last time</span>
              <span className="font-semibold text-foreground">77.5 kg × 8</span>
              <span className="font-semibold text-accent-ink">Use</span>
            </p>
            <div className="mt-2 flex flex-col gap-2">
              {[
                ["82.5", "kg"],
                ["8", "reps"],
              ].map(([v, u]) => (
                <div key={u} className="flex items-stretch gap-2">
                  <span className="flex size-14 items-center justify-center rounded-md bg-surface-3">
                    <Minus className="size-5" />
                  </span>
                  <span className="relative flex h-14 flex-1 items-center justify-center rounded-md border border-field-border bg-background/50">
                    <span className="tabular font-display text-[2rem] font-semibold">{v}</span>
                    <span className="absolute right-3 text-sm text-muted">{u}</span>
                  </span>
                  <span className="flex size-14 items-center justify-center rounded-md bg-surface-3">
                    <Plus className="size-5" />
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex h-14 items-center justify-center gap-2 rounded-lg bg-accent font-display text-xl font-bold uppercase text-accent-foreground">
              <Check className="size-6" strokeWidth={3} />
              Log set 3
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-subtle">
        Illustrative preview of the workout screen, with sample data
      </figcaption>
    </figure>
  );
}
