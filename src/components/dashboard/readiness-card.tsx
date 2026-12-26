import { HeartPulse, Timer } from "lucide-react";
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

const SHORT = ["S", "M", "T", "W", "T", "F", "S"];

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
    return {
      label: SHORT[parseIsoDate(date).getDay()],
      value: score,
      current: date === today,
      title: `${date}: ${score === null ? "no check-in" : `readiness ${score}`}`,
    };
  });
  const logged = bars.filter((b) => b.value !== null).length;

  return (
    <ModuleCard
      title="Readiness"
      icon={HeartPulse}
      tone="secondary"
      link={{ href: "/app/recovery", label: "Recovery" }}
      className={className}
    >
      {readiness ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <RingProgress
              value={readiness.score}
              tone={LEVEL[readiness.level].tone}
              size={88}
              label="Readiness score (estimate)"
              valueText={`${readiness.score} out of 100`}
            >
              <span className="tabular text-2xl font-bold">{readiness.score}</span>
              <span className="text-[10px] uppercase tracking-wider text-subtle">of 100</span>
            </RingProgress>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Badge variant={LEVEL[readiness.level].badge} className="w-fit">
                {LEVEL[readiness.level].label}
              </Badge>
              {readiness.reasons[0] ? (
                <p className="text-sm text-foreground">{readiness.reasons[0]}</p>
              ) : null}
              {sleepHours !== null ? <p className="text-xs text-muted">Slept {sleepHours} h</p> : null}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted">{readiness.advice}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            How did you sleep, and how do you feel? Four quick sliders give today&apos;s readiness estimate.
          </p>
          <Link href="/app/recovery" className={buttonVariants({ className: "w-full sm:w-fit" })}>
            <Timer aria-hidden="true" />
            30-second check-in
          </Link>
        </div>
      )}
      {logged > 0 ? (
        <div className="mt-auto pt-4">
          <p className="mb-2 text-xs font-medium text-muted">Last 7 days</p>
          <MiniBars bars={bars} max={100} height={44} label="Readiness score per day over the last 7 days" />
        </div>
      ) : null}
    </ModuleCard>
  );
}
