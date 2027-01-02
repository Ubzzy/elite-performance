import { CalendarDays, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { WeeklySummary } from "@/lib/domain/coach/insights";
import { formatWeight } from "@/lib/domain/units";
import type { UnitSystem } from "@/lib/types";

export function WeeklySummaryCard({ summary, units }: { summary: WeeklySummary; units: UnitSystem }) {
  const stats: { label: string; value: string }[] = [
    {
      label: "Sessions",
      value:
        summary.sessionsPlanned > 0
          ? `${summary.sessionsCompleted} / ${summary.sessionsPlanned}`
          : String(summary.sessionsCompleted),
    },
    { label: "Working sets", value: String(summary.totalSets) },
    { label: "Volume", value: summary.volumeKg > 0 ? formatWeight(summary.volumeKg, units) : "—" },
    { label: "Readiness", value: summary.avgReadiness !== null ? String(summary.avgReadiness) : "—" },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="size-4 text-accent-ink" aria-hidden="true" />
          Weekly summary
        </CardTitle>
        <CardDescription>Last 7 days, from your logs.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg bg-surface-2 px-3 py-2">
              <dt className="text-xs text-muted">{s.label}</dt>
              <dd className="text-lg font-semibold tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
        {summary.highlights.length > 0 ? (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
            {summary.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            Nothing logged in the last 7 days. Finish a workout to see your summary.
          </p>
        )}
        <Link
          href="/app/review"
          className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-semibold text-accent-ink hover:text-accent-hover"
        >
          Open the weekly review
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </CardContent>
    </Card>
  );
}
