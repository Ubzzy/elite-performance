"use client";

import { AlertTriangle } from "lucide-react";

import { SourceList } from "@/components/research/source-list";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GENERAL_SUPPLEMENT_DISCLAIMER, SUPPLEMENT_INFO } from "@/lib/domain/supplements";
import {
  EVIDENCE_GRADE_LABEL,
  EVIDENCE_GRADE_MEANING,
  EVIDENCE_NOTES,
  GRADING_STATEMENT,
  sourcesByIds,
} from "@/lib/research/evidence";

import { NutrientCards } from "./nutrient-cards";
import { SUPPLEMENT_KINDS } from "./supplement-dialog";

const SHORT: Record<(typeof SUPPLEMENT_KINDS)[number], string> = {
  protein: "Protein",
  creatine: "Creatine",
  electrolytes: "Electrolytes",
  caffeine: "Caffeine",
  vitamin_mineral: "Vitamins",
  other: "Other",
};

export function SupplementInfo() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>What the evidence says</CardTitle>
        <CardDescription>{GENERAL_SUPPLEMENT_DISCLAIMER}</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="creatine">
          <TabsList label="Supplement information">
            {SUPPLEMENT_KINDS.map((k) => (
              <TabsTrigger key={k} value={k}>
                {SHORT[k]}
              </TabsTrigger>
            ))}
          </TabsList>
          {SUPPLEMENT_KINDS.map((k) => {
            const info = SUPPLEMENT_INFO[k];
            return (
              <TabsContent key={k} value={k} className="flex flex-col gap-4 text-sm">
                <div>
                  <h3 className="text-base font-semibold">{info.title}</h3>
                  <p className="mt-1 leading-relaxed text-muted">{info.summary}</p>
                </div>
                <div>
                  <h4 className="mb-1.5 font-semibold">Typical use</h4>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-muted marker:text-subtle">
                    {info.typicalUse.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
                <EvidenceGradeBlock topic={info.evidenceTopic} />
                <div>
                  <h4 className="mb-1.5 font-semibold">Evidence notes</h4>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-muted marker:text-subtle">
                    {info.evidenceNotes.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-warning/30 bg-warning-soft p-3">
                  <h4 className="mb-1.5 flex items-center gap-2 font-semibold text-foreground">
                    <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
                    Cautions
                  </h4>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-muted marker:text-subtle">
                    {info.cautions.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
                <SourceList items={sourcesByIds(info.sourceIds)} />
                {k === "vitamin_mineral" ? <NutrientCards /> : null}
              </TabsContent>
            );
          })}
        </Tabs>
      </CardContent>
    </Card>
  );
}

function EvidenceGradeBlock({ topic }: { topic: keyof typeof EVIDENCE_NOTES | null }) {
  const note = topic ? EVIDENCE_NOTES[topic] : null;
  return (
    <div className="rounded-lg border border-transparent bg-surface-2/60 p-3">
      <h4 className="mb-1.5 flex flex-wrap items-center gap-2 font-semibold">
        Evidence grade
        <Badge variant={note?.grade === "strong" ? "success" : "neutral"}>
          {note?.grade ? EVIDENCE_GRADE_LABEL[note.grade] : "Not graded"}
        </Badge>
      </h4>
      {note?.grade ? (
        <p className="leading-relaxed text-muted">
          <span className="text-foreground">Claim graded:</span> {note.claim}{" "}
          {EVIDENCE_GRADE_MEANING[note.grade]}
        </p>
      ) : (
        <p className="leading-relaxed text-muted">
          Products in this group vary too much for one grade. Check the evidence for the specific product.
        </p>
      )}
      <p className="mt-1.5 text-xs text-muted">{GRADING_STATEMENT}</p>
    </div>
  );
}
