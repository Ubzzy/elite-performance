import { AlertTriangle, Moon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { relativeDayLabel } from "@/lib/nutrition-ui/dates";
import { READINESS_LABEL, READINESS_TONE } from "@/lib/nutrition-ui/recovery";
import type { Readiness, RecoveryCheckin } from "@/lib/types";

export interface CheckinHistoryProps {
  rows: { checkin: RecoveryCheckin; readiness: Readiness }[];
  today: string;
}

export function CheckinHistory({ rows, today }: CheckinHistoryProps) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {rows.map(({ checkin: c, readiness: r }) => (
        <li key={c.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="text-sm font-medium">{relativeDayLabel(c.checkinDate, today)}</p>
            <p className="tabular flex flex-wrap items-center gap-x-2 text-xs text-muted">
              {c.sleepHours != null ? (
                <span className="inline-flex items-center gap-1">
                  <Moon className="size-3" aria-hidden="true" />
                  {c.sleepHours} h
                </span>
              ) : null}
              <span>Energy {c.energy}/5</span>
              <span>Soreness {c.soreness}/5</span>
              <span>Stress {c.stress}/5</span>
              {c.painFlag ? (
                <span className="inline-flex items-center gap-1 text-danger">
                  <AlertTriangle className="size-3" aria-hidden="true" />
                  Pain
                </span>
              ) : null}
            </p>
          </div>
          <Badge
            variant={READINESS_TONE[r.level]}
            className="tabular shrink-0"
            title={READINESS_LABEL[r.level]}
          >
            {r.score}
            <span className="sr-only">, {READINESS_LABEL[r.level]}</span>
          </Badge>
        </li>
      ))}
    </ul>
  );
}
