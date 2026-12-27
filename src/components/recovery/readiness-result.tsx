import { AlertTriangle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { RingProgress } from "@/components/ui/ring-progress";
import { READINESS_LABEL, READINESS_TONE } from "@/lib/nutrition-ui/recovery";
import type { Readiness } from "@/lib/types";

export interface ReadinessResultProps {
  readiness: Readiness;
  painFlag: boolean;
}

export function ReadinessResult({ readiness, painFlag }: ReadinessResultProps) {
  const tone = READINESS_TONE[readiness.level];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <RingProgress
          value={readiness.score}
          max={100}
          size={88}
          thickness={8}
          tone={tone}
          label="Readiness estimate"
          valueText={`${readiness.score} out of 100, ${READINESS_LABEL[readiness.level]}`}
        >
          <span className="tabular font-display text-[2rem] font-bold leading-none">{readiness.score}</span>
          <span className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-muted">of 100</span>
        </RingProgress>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Badge variant={tone} className="w-fit text-sm">
            {READINESS_LABEL[readiness.level]}
          </Badge>
          <p className="text-xs text-muted">Readiness is an estimate, not a diagnosis.</p>
        </div>
      </div>

      {painFlag ? (
        <div role="note" className="flex gap-3 rounded-lg border border-danger/40 bg-danger-soft p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-foreground">Don&apos;t train through pain</p>
            <p className="text-muted">
              Skip anything that hurts and choose rest or gentle, pain-free movement. If the pain is sharp,
              persists or gets worse, consider seeing a qualified health professional such as a doctor or
              physiotherapist.
            </p>
          </div>
        </div>
      ) : null}

      {readiness.reasons.length > 0 ? (
        <div>
          <h4 className="mb-1.5 text-sm font-semibold">Why</h4>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted marker:text-subtle">
            {readiness.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-sm leading-relaxed text-foreground">{readiness.advice}</p>
    </div>
  );
}
