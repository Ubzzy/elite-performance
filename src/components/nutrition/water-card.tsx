"use client";

import { Droplets, Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { formatVolume, toMl } from "@/lib/domain/units";
import type { UnitSystem } from "@/lib/types";

export interface WaterCardProps {
  waterMl: number | null;
  targetMl: number;
  units: UnitSystem;
  saving: boolean;
  error: boolean;
  onAdd: (ml: number) => void;
  onRetry: () => void;
}

export function WaterCard({ waterMl, targetMl, units, saving, error, onAdd, onRetry }: WaterCardProps) {
  // Familiar glass/bottle sizes in each unit system.
  const amounts = units === "imperial" ? [toMl(8, units), toMl(16, units)] : [250, 500];
  const small = amounts[0];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Droplets className="size-5 text-secondary" aria-hidden="true" />
          Water
        </CardTitle>
        <CardDescription>Target about {formatVolume(targetMl, units)} (an estimate).</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error ? (
          <div className="flex items-center justify-between gap-2 text-sm">
            <p className="text-danger">Couldn&apos;t load water for this day.</p>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : waterMl == null ? (
          <Skeleton className="h-10 w-full" />
        ) : (
          <>
            <div className="flex items-baseline justify-between">
              <span className="tabular font-display text-[2rem] leading-none font-semibold">
                {formatVolume(waterMl, units)}
              </span>
              <span className="tabular text-sm text-muted">of {formatVolume(targetMl, units)}</span>
            </div>
            <Progress
              value={waterMl}
              max={targetMl}
              tone="secondary"
              size="lg"
              label="Water"
              valueText={`${formatVolume(waterMl, units)} of ${formatVolume(targetMl, units)}`}
            />
          </>
        )}
        <div className="flex gap-2">
          {amounts.map((ml) => (
            <Button
              key={ml}
              variant="secondary"
              className="flex-1"
              onClick={() => onAdd(ml)}
              disabled={waterMl == null}
              aria-label={`Add ${formatVolume(ml, units)} of water`}
            >
              <Plus aria-hidden="true" />
              {formatVolume(ml, units)}
            </Button>
          ))}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onAdd(-small)}
            disabled={waterMl == null || waterMl <= 0}
            aria-label={`Remove ${formatVolume(small, units)} of water`}
            title="Undo a glass"
          >
            <Minus aria-hidden="true" />
          </Button>
        </div>
        <p className="sr-only" aria-live="polite">
          {saving ? "Saving water" : ""}
        </p>
      </CardContent>
    </Card>
  );
}
