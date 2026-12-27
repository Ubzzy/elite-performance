"use client";

import { Pause, Play } from "lucide-react";
import * as React from "react";

import { blend, demoFor } from "@/lib/training/demos";
import { cn } from "@/lib/utils";

import { ExerciseFigure } from "./exercise-figure";

/** One loop: lower (slowed), pause, return, pause. Seconds. */
const LOWER = 1.8;
const HOLD = 0.6;
const RAISE = 1.4;
const LOOP = LOWER + HOLD + RAISE + HOLD;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Position in the movement (0 start, 1 end) and phase index at time s. */
function at(s: number): { t: number; phase: 0 | 1 } {
  const x = s % LOOP;
  if (x < LOWER) return { t: ease(x / LOWER), phase: 0 };
  if (x < LOWER + HOLD) return { t: 1, phase: 0 };
  if (x < LOWER + HOLD + RAISE) return { t: 1 - ease((x - LOWER - HOLD) / RAISE), phase: 1 };
  return { t: 0, phase: 1 };
}

function useReducedMotion() {
  return React.useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

export function hasDemo(exerciseId: string) {
  return demoFor(exerciseId) !== null;
}

/**
 * Tap-to-play demonstration. It never starts by itself; Pause stops it, and
 * with reduced motion it shows the start and end positions as two stills.
 */
export function ExerciseDemo({
  exerciseId,
  name,
  className,
}: {
  exerciseId: string;
  name: string;
  className?: string;
}) {
  const demo = demoFor(exerciseId);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = React.useState(false);
  const [frame, setFrame] = React.useState<{ t: number; phase: 0 | 1 }>({ t: 0, phase: 0 });
  const captionId = React.useId();

  React.useEffect(() => {
    if (!playing || reduced) return;
    let raf = 0;
    const started = performance.now() - frame.t * LOWER * 1000;
    const tick = (now: number) => {
      setFrame(at((now - started) / 1000));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // Restart only when play state changes; the frame is read once to resume near where it stopped.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, reduced]);

  if (!demo) return null;
  const { def, implement } = demo;

  const caption = (
    <figcaption id={captionId} className="text-xs leading-relaxed text-muted">
      <ol className="list-decimal space-y-0.5 pl-4">
        <li>{def.describe[0]}</li>
        <li>
          <span className="font-semibold text-foreground">{def.phases[0]}:</span> {def.describe[1]}
        </li>
        <li>
          <span className="font-semibold text-foreground">{def.phases[1]}</span> back to the start, under
          control.
        </li>
      </ol>
    </figcaption>
  );

  if (reduced) {
    return (
      <figure className={cn("flex flex-col gap-2", className)} aria-labelledby={captionId}>
        <div className="grid grid-cols-2 gap-2">
          {(["start", "end"] as const).map((k, i) => (
            <div key={k} className="rounded-lg bg-surface-2 p-2">
              <ExerciseFigure pattern={def} pose={def[k]} implement={implement} />
              <p className="mt-1 text-center text-[0.7rem] font-medium uppercase tracking-[0.1em] text-subtle">
                {i === 0 ? "Start" : def.phases[0]}
              </p>
            </div>
          ))}
        </div>
        {caption}
      </figure>
    );
  }

  const pose = blend(def.start, def.end, frame.t);
  return (
    <figure className={cn("flex flex-col gap-2", className)} aria-labelledby={captionId}>
      <div className="relative rounded-lg bg-surface-2 p-2">
        <ExerciseFigure
          pattern={def}
          pose={pose}
          implement={implement}
          label={`${name} demonstration, ${playing ? "playing" : "paused"}`}
        />
        <p className="absolute left-3 top-2.5 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-accent-ink">
          {playing ? def.phases[frame.phase] : frame.t > 0.5 ? def.phases[0] : "Start position"}
        </p>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-pressed={playing}
          aria-label={playing ? `Pause the ${name} demonstration` : `Play the ${name} demonstration`}
          className="absolute bottom-2 right-2 inline-flex h-11 items-center gap-1.5 rounded-md bg-background/85 px-3 text-sm font-semibold text-foreground hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {playing ? (
            <Pause className="size-4" aria-hidden="true" />
          ) : (
            <Play className="size-4" aria-hidden="true" />
          )}
          {playing ? "Pause" : "Play"}
        </button>
        {!playing ? (
          <div className="absolute bottom-2 left-2 flex gap-1">
            {(
              [
                ["Start", 0],
                ["End", 1],
              ] as const
            ).map(([l, t]) => (
              <button
                key={l}
                type="button"
                aria-pressed={frame.t === t}
                onClick={() => setFrame({ t, phase: 0 })}
                className={cn(
                  "inline-flex h-11 items-center rounded-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  frame.t === t
                    ? "bg-surface-3 text-foreground"
                    : "bg-background/70 text-muted hover:text-foreground",
                )}
              >
                {l}
                <span className="sr-only"> position</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {caption}
    </figure>
  );
}

/** Still thumbnail of the hardest position, for lists. Decorative next to the exercise name. */
export function ExerciseThumb({ exerciseId, className }: { exerciseId: string; className?: string }) {
  const demo = demoFor(exerciseId);
  if (!demo) return null;
  return (
    <ExerciseFigure pattern={demo.def} pose={demo.def.end} implement={demo.implement} className={className} />
  );
}
