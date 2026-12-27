"use client";

import { AlertTriangle, ChevronDown } from "lucide-react";

import { SourceList } from "@/components/research/source-list";
import { Badge } from "@/components/ui/badge";
import {
  NUTRIENT_AGE_NOTE,
  NUTRIENT_OPTIONAL_NOTE,
  NUTRIENTS,
  type NutrientInfo,
} from "@/lib/domain/supplements";
import { EVIDENCE_GRADE_LABEL, EVIDENCE_GRADE_MEANING, sourcesByIds } from "@/lib/research/evidence";

/** One card per common vitamin or mineral, closed until opened. */
export function NutrientCards() {
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Vitamins and minerals, one at a time</h4>
      <p className="text-muted">{NUTRIENT_OPTIONAL_NOTE}</p>
      <p className="text-muted">{NUTRIENT_AGE_NOTE}</p>
      <ul className="flex flex-col gap-2">
        {NUTRIENTS.map((n) => (
          <li key={n.id}>
            <NutrientCard info={n} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function NutrientCard({ info }: { info: NutrientInfo }) {
  return (
    <details className="group rounded-lg border border-border bg-surface-2/40 open:bg-surface-2/70">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-foreground">{info.title}</span>
          <span className="block text-xs text-muted">{info.purpose}</span>
        </span>
        <Badge variant={info.grade === "strong" ? "success" : "neutral"}>
          {EVIDENCE_GRADE_LABEL[info.grade]}
        </Badge>
        <ChevronDown
          className="size-4 shrink-0 text-subtle transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="flex flex-col gap-3 px-3 pb-3 text-sm">
        <p className="leading-relaxed text-muted">
          <span className="font-semibold text-foreground">Realistic benefit:</span> {info.benefit}
        </p>
        <p className="leading-relaxed text-muted">
          <span className="font-semibold text-foreground">
            Evidence grade, {EVIDENCE_GRADE_LABEL[info.grade]}:
          </span>{" "}
          {info.claim} {EVIDENCE_GRADE_MEANING[info.grade]}
        </p>
        <div>
          <h5 className="mb-1 font-semibold">Daily need and limits</h5>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-muted marker:text-subtle">
            {info.usage.map((t) => (
              <li key={t}>{t}</li>
            ))}
            {info.from51 ? <li>{info.from51}</li> : null}
          </ul>
        </div>
        <div className="rounded-lg border border-warning/30 bg-warning-soft p-3">
          <h5 className="mb-1 flex items-center gap-2 font-semibold text-foreground">
            <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
            Who should be careful
          </h5>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-muted marker:text-subtle">
            {info.careful.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
        <p className="leading-relaxed text-muted">
          <span className="font-semibold text-foreground">In Canada:</span> {info.canada}
        </p>
        <SourceList items={sourcesByIds(info.sourceIds)} as="h5" idPrefix={info.id} />
      </div>
    </details>
  );
}
