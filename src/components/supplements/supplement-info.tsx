"use client";

import { AlertTriangle } from "lucide-react";

import { SourceList } from "@/components/research/source-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GENERAL_SUPPLEMENT_DISCLAIMER, SUPPLEMENT_INFO } from "@/lib/domain/supplements";
import { sourcesByIds } from "@/lib/research/evidence";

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
              </TabsContent>
            );
          })}
        </Tabs>
      </CardContent>
    </Card>
  );
}
