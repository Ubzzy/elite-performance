import { MAX_WEEKLY_SETS, coverageReport, volumeTargetFor, type MuscleVolume } from "@/lib/domain/training";
import type { Experience, MuscleGroup } from "@/lib/types";
import { MUSCLE_REGIONS, muscleLabel } from "@/lib/training/labels";
import { cn } from "@/lib/utils";

const STATUS = {
  low: { label: "Below range", bar: "bg-warning", text: "text-warning", dot: "bg-warning" },
  ok: { label: "In range", bar: "bg-success", text: "text-success", dot: "bg-success" },
  high: { label: "Above range", bar: "bg-danger", text: "text-danger", dot: "bg-danger" },
} as const;

function fmtSets(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/**
 * Weekly working sets per muscle against the experience-based target range,
 * grouped by body region. The shaded band marks the target range; the bar
 * colour (and the text label, so colour is never the only signal) shows
 * whether the muscle is below, within or above it.
 */
export function CoverageChart({ volume, experience }: { volume: MuscleVolume; experience: Experience }) {
  const rows = coverageReport(volume, experience);
  const byMuscle = new Map(rows.map((r) => [r.muscle, r]));
  const scale = Math.max(MAX_WEEKLY_SETS, ...rows.map((r) => r.sets));
  const counts = { low: 0, ok: 0, high: 0 };
  for (const r of rows) counts[r.status]++;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted" aria-hidden="true">
        {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-full", STATUS[k].dot)} />
            {STATUS[k].label} ({counts[k]})
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-surface-3 ring-1 ring-border-strong" />
          Target range
        </span>
      </div>
      <p className="sr-only">
        {counts.ok} muscle groups are in their target range, {counts.low} below and {counts.high} above.
      </p>

      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
        {MUSCLE_REGIONS.map(({ region, muscles }) => (
          <section key={region} aria-label={`${region} weekly sets`}>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-subtle">{region}</h4>
            <ul className="flex flex-col gap-2.5">
              {muscles.map((m: MuscleGroup) => {
                const row = byMuscle.get(m);
                if (!row) return null;
                const target = volumeTargetFor(m, experience);
                const s = STATUS[row.status];
                return (
                  <li key={m} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 text-sm">
                    <span className="truncate text-foreground">{muscleLabel(m)}</span>
                    <div
                      className="relative h-2.5 overflow-hidden rounded-full bg-surface-2"
                      role="img"
                      aria-label={`${muscleLabel(m)}: ${fmtSets(row.sets)} sets a week, target ${target.min} to ${target.max}, ${s.label.toLowerCase()}`}
                    >
                      <div
                        className="absolute inset-y-0 bg-surface-3 ring-1 ring-inset ring-border-strong"
                        style={{
                          left: `${(target.min / scale) * 100}%`,
                          width: `${((target.max - target.min) / scale) * 100}%`,
                        }}
                      />
                      <div
                        className={cn("absolute inset-y-0 left-0 rounded-full opacity-90", s.bar)}
                        style={{ width: `${Math.min(100, (row.sets / scale) * 100)}%` }}
                      />
                    </div>
                    <span className="tabular w-16 text-right text-xs">
                      <span className="font-semibold text-foreground">{fmtSets(row.sets)}</span>
                      <span className="text-subtle">
                        {" "}
                        / {target.min}–{target.max}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-subtle">
        Hard sets per week; a secondary muscle counts as half a set. Ranges are practical guidelines for your
        experience level, not exact science.
      </p>
    </div>
  );
}
