import { AlertTriangle, CheckCircle2, Info, Lightbulb } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CoachInsight } from "@/lib/types";
import { cn } from "@/lib/utils";

const SEVERITY = {
  attention: { icon: AlertTriangle, className: "text-warning", label: "Needs attention" },
  positive: { icon: CheckCircle2, className: "text-success", label: "Going well" },
  info: { icon: Info, className: "text-secondary", label: "Note" },
} as const;

export function InsightsCard({ insights }: { insights: CoachInsight[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="size-4 text-accent-ink" aria-hidden="true" />
          Top insights
        </CardTitle>
        <CardDescription>Rule-based, from your own data. No AI involved.</CardDescription>
      </CardHeader>
      <CardContent>
        {insights.length === 0 ? (
          <p className="text-sm text-muted">
            No insights yet. They appear once you have logged a few workouts, check-ins or weigh-ins.
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {insights.map((i) => {
              const s = SEVERITY[i.severity];
              const Icon = s.icon;
              return (
                <li key={i.id} className="flex gap-3">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", s.className)} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      <span className="sr-only">{s.label}: </span>
                      {i.title}
                    </p>
                    <p className="text-sm leading-relaxed text-muted">{i.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
