import { HeartPulse, Moon, Timer } from "lucide-react";
import Link from "next/link";

import { MiniBars } from "@/components/charts/mini-bars";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { RingProgress } from "@/components/ui/ring-progress";
import { addDaysIso, parseIsoDate } from "@/lib/domain/coach/context";
import type { Readiness } from "@/lib/types";

import { ModuleCard } from "./module-card";

const LEVEL = {
  train: { label: "Ready to train", badge: "success", tone: "success" },
  reduce: { label: "Train lighter", badge: "warning", tone: "warning" },
  recover: { label: "Prioritise recovery", badge: "danger", tone: "danger" },
} as const;

const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LETTER = ["S", "M", "T", "W", "T", "F", "S"];

export interface ReadinessCardProps {
  today: string;
  readiness: Readiness | null;
  sleepHours: number | null;
  trend: { date: string; score: number }[];
  className?: string;
}

export function ReadinessCard({ today, readiness, sleepHours, trend, className }: ReadinessCardProps) {
  const byDate = new Map(trend.map((t) => [t.date, t.score]));
  const bars = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(today, i - 6);
    const score = byDate.get(date) ?? null;
    const weekday = parseIsoDate(date).getDay();
    return {
      label: LETTER[weekday],
      value: score,
      current: date === today,
      title: `${SHORT[weekday]} ${date}: ${score === null ? "no check-in" : `readiness ${score} of 100`}`,
    };
  });
  const logged = bars.filter((b) => b.value !== null);
  const avg = logged.length
    ? Math.round(logged.reduce((a, b) => a + (b.value as number), 0) / logged.length)
    : null;

  return (
    <ModuleCard
      title="Readiness"
      icon={HeartPulse}
      tone="secondary"
      link={{ href: "/app/recovery", label: "Recovery", srLabel: "Recovery: open check-ins and mobility" }}
      className={className}
    >
      {/* Narrow (two-up on phones): the score and its meaning only. */}
      {readiness ? (
        <div className="flex flex-col gap-2 @3xs:hidden">
          <p className="flex items-baseline gap-1">
            <span className="tabular font-display text-[2.75rem] leading-none font-bold">
              {readiness.score}
            </span>
            <span className="text-xs text-subtle">/100 est.</span>
          </p>
          <Badge variant={LEVEL[readiness.level].badge} className="w-fit">
            {LEVEL[readiness.level].label}
          </Badge>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-3 @3xs:hidden">
          <p className="text-sm text-muted">No check-in yet today.</p>
          <Link href="/app/recovery" className={buttonVariants({ size: "sm", className: "w-full" })}>
            <Timer aria-hidden="true" />
            Check in
          </Link>
        </div>
      )}
      {readiness ? (
        <div className="hidden flex-col gap-3 @3xs:flex">
          <div className="flex items-center gap-4">
            <RingProgress
              value={readiness.score}
              tone={LEVEL[readiness.level].tone}
              size={96}
              thickness={9}
              label="Readiness score today (estimate)"
              valueText={`${readiness.score} out of 100, ${LEVEL[readiness.level].label}`}
            >
              <span className="tabular font-display text-[2.75rem] leading-none font-bold">
                {readiness.score}
              </span>
              <span className="mt-1 text-xs text-subtle">of 100</span>
            </RingProgress>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Badge variant={LEVEL[readiness.level].badge} className="w-fit">
                {LEVEL[readiness.level].label}
              </Badge>
              {readiness.reasons[0] ? (
                <p className="text-sm leading-snug text-foreground">{readiness.reasons[0]}</p>
              ) : null}
              {sleepHours !== null ? (
                <p className="inline-flex items-center gap-1 text-xs text-muted">
                  <Moon className="size-3.5" aria-hidden="true" />
                  <span className="tabular">Slept {sleepHours} h</span>
                </p>
              ) : null}
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted">{readiness.advice}</p>
        </div>
      ) : (
        <div className="hidden flex-col gap-3 @3xs:flex">
          <p className="text-sm text-muted">
            How did you sleep, and how do you feel? Four quick ratings give today&apos;s readiness estimate.
          </p>
          <Link href="/app/recovery" className={buttonVariants({ className: "w-full @sm:w-fit" })}>
            <Timer aria-hidden="true" />
            30-second check-in
          </Link>
        </div>
      )}
      {logged.length > 0 ? (
        <div className="mt-auto hidden pt-4 @3xs:block">
          <div className="mb-2 flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-muted">Last 7 days</span>
            {avg !== null ? (
              <span className="tabular text-muted">
                avg <span className="font-semibold text-foreground">{avg}</span>
              </span>
            ) : null}
          </div>
          <MiniBars
            bars={bars}
            max={100}
            height={40}
            label={`Readiness score per day over the last 7 days: ${logged.length} check-ins${avg !== null ? `, average ${avg}` : ""}.`}
          />
        </div>
      ) : null}
    </ModuleCard>
  );
}
