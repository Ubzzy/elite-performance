"use client";

import { Search, SearchX, X } from "lucide-react";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useDataStore } from "@/lib/data/provider";
import { EXERCISES, isExerciseAllowed } from "@/lib/domain/training";
import { EQUIPMENT, MUSCLE_GROUPS, type Equipment, type MuscleGroup } from "@/lib/types";
import {
  EQUIPMENT_LABELS,
  EXERCISE_KIND_LABELS,
  MUSCLE_LABELS,
  equipmentLabel,
  muscleLabel,
} from "@/lib/training/labels";

import { ExerciseDetailDialog } from "./exercise-detail-dialog";
import { TrainingNav } from "./training-nav";

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]/g, " ");
}

export function ExerciseLibrary() {
  const { profile } = useDataStore();
  const [query, setQuery] = React.useState("");
  const [muscle, setMuscle] = React.useState<MuscleGroup | "">("");
  const [equipment, setEquipment] = React.useState<Equipment | "">("");
  const [onlyMine, setOnlyMine] = React.useState(false);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const deferredQuery = React.useDeferredValue(query);

  const opts = React.useMemo(
    () => ({ equipment: profile?.equipment ?? [], limitations: profile?.limitations ?? [] }),
    [profile],
  );

  const results = React.useMemo(() => {
    const terms = normalize(deferredQuery).split(/\s+/).filter(Boolean);
    return EXERCISES.filter((e) => {
      if (muscle && !e.primaryMuscles.includes(muscle) && !e.secondaryMuscles.includes(muscle)) return false;
      if (
        equipment &&
        !e.equipment.includes(equipment) &&
        !(equipment === "bodyweight" && e.equipment.length === 0)
      )
        return false;
      if (onlyMine && !isExerciseAllowed(e, opts)) return false;
      if (terms.length === 0) return true;
      const hay = normalize(
        [
          e.name,
          ...e.primaryMuscles.map(muscleLabel),
          ...e.secondaryMuscles.map(muscleLabel),
          e.pattern.replace(/_/g, " "),
        ].join(" "),
      );
      return terms.every((t) => hay.includes(t));
    }).sort((a, b) => {
      // Primary-muscle matches first when filtering by muscle.
      if (muscle) {
        const pa = a.primaryMuscles.includes(muscle) ? 0 : 1;
        const pb = b.primaryMuscles.includes(muscle) ? 0 : 1;
        if (pa !== pb) return pa - pb;
      }
      return a.name.localeCompare(b.name);
    });
  }, [deferredQuery, muscle, equipment, onlyMine, opts]);

  const filtered = query !== "" || muscle !== "" || equipment !== "" || onlyMine;
  const reset = () => {
    setQuery("");
    setMuscle("");
    setEquipment("");
    setOnlyMine(false);
  };

  return (
    <>
      <TrainingNav />
      <PageHeader
        title="Exercise library"
        description="Technique cues, target muscles and substitutes for every exercise your plan can use."
      />

      <div className="mb-5 grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
          <Label htmlFor="library-search">Search</Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
              aria-hidden="true"
            />
            <Input
              id="library-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. row, glutes, press"
              className="pl-9"
              autoComplete="off"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="library-muscle">Muscle group</Label>
          <Select
            id="library-muscle"
            value={muscle}
            onChange={(e) => setMuscle(e.target.value as MuscleGroup | "")}
            options={[
              { value: "", label: "All muscles" },
              ...MUSCLE_GROUPS.map((m) => ({ value: m, label: MUSCLE_LABELS[m] })),
            ]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="library-equipment">Equipment</Label>
          <Select
            id="library-equipment"
            value={equipment}
            onChange={(e) => setEquipment(e.target.value as Equipment | "")}
            options={[
              { value: "", label: "Any equipment" },
              ...EQUIPMENT.map((q) => ({ value: q, label: EQUIPMENT_LABELS[q] })),
            ]}
          />
        </div>
        <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-3">
          <label htmlFor="library-mine" className="flex min-h-11 items-center gap-3 text-sm text-muted">
            <Switch id="library-mine" checked={onlyMine} onCheckedChange={setOnlyMine} disabled={!profile} />
            Only exercises that fit my equipment and preferences
          </label>
          {filtered ? (
            <Button variant="ghost" size="sm" onClick={reset}>
              <X aria-hidden="true" />
              Clear
            </Button>
          ) : null}
        </div>
      </div>

      <p className="mb-3 text-sm text-muted" role="status" aria-live="polite">
        {results.length} {results.length === 1 ? "exercise" : "exercises"}
      </p>

      {results.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No exercises match"
          description="Try a different word or clear the filters."
          action={
            <Button variant="secondary" onClick={reset}>
              Clear filters
            </Button>
          }
          compact
        />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((e) => {
            const allowed = isExerciseAllowed(e, opts);
            return (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setDetailId(e.id)}
                  className="flex h-full min-h-20 w-full flex-col items-start gap-2 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  aria-haspopup="dialog"
                >
                  <span className="flex w-full items-start justify-between gap-2">
                    <span className="font-semibold text-foreground">{e.name}</span>
                    <span className="shrink-0 text-xs text-subtle">{EXERCISE_KIND_LABELS[e.kind]}</span>
                  </span>
                  <span className="text-sm text-muted">{e.primaryMuscles.map(muscleLabel).join(", ")}</span>
                  <span className="flex flex-wrap gap-1">
                    {(e.equipment.length > 0 ? e.equipment : (["bodyweight"] as Equipment[])).map((q) => (
                      <Badge key={q} variant="neutral">
                        {equipmentLabel(q)}
                      </Badge>
                    ))}
                    {profile && !allowed ? <Badge variant="warning">Not in your setup</Badge> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ExerciseDetailDialog
        exerciseId={detailId}
        onOpenChange={(o) => !o && setDetailId(null)}
        onSelectExercise={setDetailId}
      />
    </>
  );
}
