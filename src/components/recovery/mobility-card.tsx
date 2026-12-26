import { Clock, Move } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MobilitySuggestion } from "@/lib/domain/recovery";

export interface MobilityCardProps {
  suggestion: MobilitySuggestion;
  /** Plain-language reason for the chosen areas. */
  context: string;
}

export function MobilityCard({ suggestion, context }: MobilityCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2">
            <Move className="size-5 text-secondary" aria-hidden="true" />
            {suggestion.title}
          </CardTitle>
          <Badge variant="neutral">
            <Clock aria-hidden="true" />
            About {suggestion.totalMinutes} min
          </Badge>
        </div>
        <CardDescription>{context}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ol className="flex flex-col gap-3">
          {suggestion.drills.map((d, i) => (
            <li key={`${d.area}-${d.id}`} className="rounded-lg border border-border p-3">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium">
                  <span className="mr-2 text-subtle tabular">{i + 1}.</span>
                  {d.name}
                </p>
                <span className="tabular shrink-0 text-xs text-muted">
                  {d.dose} · ~{d.minutes} min
                </span>
              </div>
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-muted marker:text-subtle">
                {d.instructions.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <p role="note" className="rounded-lg bg-surface-2 p-3 text-sm text-muted">
          {suggestion.note}
        </p>
      </CardContent>
    </Card>
  );
}
