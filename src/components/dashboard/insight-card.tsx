import { AlertCircle, ArrowRight, Lightbulb, Sparkles } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { CoachInsight } from "@/lib/types";
import { cn } from "@/lib/utils";

import { ModuleCard } from "./module-card";

const SEVERITY = {
  attention: { label: "Worth a look", badge: "warning", ring: "border-warning/30" },
  positive: { label: "Going well", badge: "success", ring: "border-success/30" },
  info: { label: "Tip", badge: "secondary", ring: "border-secondary/30" },
} as const;

function SeverityIcon({ severity }: { severity: CoachInsight["severity"] }) {
  if (severity === "attention") return <AlertCircle aria-hidden="true" />;
  if (severity === "positive") return <Sparkles aria-hidden="true" />;
  return <Lightbulb aria-hidden="true" />;
}

export function InsightCard({ insights, className }: { insights: CoachInsight[]; className?: string }) {
  const top = insights[0];
  return (
    <ModuleCard
      title="Coaching insight"
      icon={Lightbulb}
      link={{ href: "/app/coach", label: "Coach" }}
      className={className}
    >
      {top ? (
        <div className="flex flex-1 flex-col gap-3">
          <div
            className={cn(
              "flex flex-1 flex-col gap-2 rounded-xl border bg-surface-2/50 p-4",
              SEVERITY[top.severity].ring,
            )}
          >
            <Badge variant={SEVERITY[top.severity].badge} className="w-fit">
              <SeverityIcon severity={top.severity} />
              {SEVERITY[top.severity].label}
            </Badge>
            <p className="text-base font-semibold leading-snug tracking-tight">{top.title}</p>
            <p className="text-sm leading-relaxed text-muted">{top.body}</p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-subtle">Rule-based, from your logged data</span>
            <Link
              href="/app/coach"
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-accent hover:bg-accent-soft"
            >
              {insights.length > 1 ? `See all ${insights.length} in Coach` : "See all in Coach"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">
          Insights appear once there&apos;s a little history to learn from: a few sessions, check-ins or
          weigh-ins. Nothing is guessed.
        </p>
      )}
    </ModuleCard>
  );
}
