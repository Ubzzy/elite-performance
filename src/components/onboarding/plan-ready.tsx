import { Beef, CalendarDays, CheckCircle2, Clock, Dumbbell, Flame, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { calculateTargets } from "@/lib/domain/nutrition";
import { sortWeekdays, weekdayShort } from "@/lib/profile/options";
import type { ProfileInput, TrainingPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

function minutesLabel(values: number[]): string {
  if (values.length === 0) return "—";
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return lo === hi ? `~${lo} min` : `${lo}–${hi} min`;
}

/** Short "Your plan is ready" summary shown at the end of onboarding. */
export function PlanReady({ plan, input }: { plan: TrainingPlan; input: ProfileInput }) {
  const trainingDays = plan.days.filter((d) => d.kind === "training");
  const weekdays = sortWeekdays(trainingDays.map((d) => d.weekday));
  const targets = input.nutritionEnabled && input.weightKg != null ? calculateTargets(input) : null;
  const name = input.displayName?.trim();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <CheckCircle2 className="size-10 text-success" aria-hidden="true" />
        <h1
          tabIndex={-1}
          id="plan-ready-title"
          className="font-display text-[1.875rem] leading-[1.02] font-bold sm:text-[2.375rem]"
        >
          {name ? `Your plan is ready, ${name}` : "Your plan is ready"}
        </h1>
        <p className="text-muted">{plan.name}</p>
      </div>

      <Card>
        <CardContent className="grid gap-5 pt-5 sm:grid-cols-2">
          <SummaryItem icon={Dumbbell} label="Split" value={plan.splitName} />
          <SummaryItem
            icon={CalendarDays}
            label={`${weekdays.length} training ${weekdays.length === 1 ? "day" : "days"}`}
            value={weekdays.map(weekdayShort).join(" · ")}
          />
          <SummaryItem
            icon={Clock}
            label="Session length (est.)"
            value={minutesLabel(trainingDays.map((d) => d.estimatedMinutes))}
          />
          {targets ? (
            <>
              <SummaryItem
                icon={Flame}
                label="Daily calories (estimate)"
                value={`~${targets.calories.toLocaleString("en-US")} kcal`}
              />
              <SummaryItem icon={Beef} label="Daily protein (estimate)" value={`~${targets.proteinG} g`} />
            </>
          ) : null}
        </CardContent>
      </Card>

      {plan.rationale.length > 0 ? (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
          {plan.rationale.slice(0, 3).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}

      <p className="text-xs text-muted">
        {targets ? "Calorie and protein numbers are starting estimates, not medical advice. " : null}
        You can change anything later in Settings, and your plan updates with it.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link href="/app" className={cn(buttonVariants({ size: "lg" }))}>
          Go to my dashboard
        </Link>
        <Link href="/app/training" className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}>
          See the full plan
        </Link>
      </div>
    </div>
  );
}

function SummaryItem({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-medium uppercase tracking-[0.1em] text-muted">{label}</span>
        <span className="font-semibold text-foreground">{value}</span>
      </div>
    </div>
  );
}
