"use client";

import { BookmarkCheck, BookmarkPlus, Copy, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { sumMacros } from "@/lib/domain/nutrition";
import { grams, kcal, MEAL_SLOT_LABEL, MEAL_SLOTS } from "@/lib/nutrition-ui/entries";
import { PROVENANCE_HINT, PROVENANCE_LABEL, provenanceOf } from "@/lib/nutrition-ui/food-log";
import type { FoodEntry, FoodSource, MealSlot } from "@/lib/types";

const PROVENANCE_VARIANT: Record<FoodSource, "secondary" | "outline" | "neutral"> = {
  database: "secondary",
  label: "outline",
  estimate: "neutral",
  user: "neutral",
};

/** Small badge saying where an entry's numbers came from. */
export function ProvenanceBadge({ entry }: { entry: Pick<FoodEntry, "source" | "isEstimate"> }) {
  const src = provenanceOf(entry);
  return (
    <Badge variant={PROVENANCE_VARIANT[src]} title={PROVENANCE_HINT[src]}>
      <span className="sr-only">Source: </span>
      {PROVENANCE_LABEL[src]}
    </Badge>
  );
}

export interface MealListProps {
  bySlot: Record<MealSlot, FoodEntry[]>;
  /** Yesterday's entries per slot, for "Copy from yesterday". */
  yesterdayBySlot: Record<MealSlot, FoodEntry[]>;
  busyId: string | null;
  onDelete: (entry: FoodEntry) => void;
  onSaveAsMeal: (entry: FoodEntry) => void;
  onCopySlot: (slot: MealSlot) => void;
  copyingSlot: MealSlot | "all" | null;
  /** "yesterday" when viewing today, otherwise "previous day". */
  previousDayLabel?: string;
}

export function MealList({
  bySlot,
  yesterdayBySlot,
  busyId,
  onDelete,
  onSaveAsMeal,
  onCopySlot,
  copyingSlot,
  previousDayLabel = "yesterday",
}: MealListProps) {
  return (
    <div className="flex flex-col divide-y divide-border">
      {MEAL_SLOTS.map((slot) => {
        const entries = bySlot[slot];
        const total = sumMacros(entries);
        const yesterdayCount = yesterdayBySlot[slot].length;
        return (
          <section key={slot} aria-labelledby={`slot-${slot}`} className="py-4 first:pt-0 last:pb-0">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h3 id={`slot-${slot}`} className="text-sm font-semibold uppercase tracking-[0.1em] text-muted">
                {MEAL_SLOT_LABEL[slot]}
              </h3>
              {entries.length > 0 ? (
                <span className="tabular text-xs text-muted">
                  {kcal(total.calories)} kcal · {grams(total.proteinG)} g protein
                </span>
              ) : null}
            </div>
            {entries.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border px-3 py-2">
                <p className="text-sm text-subtle">Nothing logged.</p>
                {yesterdayCount > 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    onClick={() => onCopySlot(slot)}
                    loading={copyingSlot === slot}
                    disabled={copyingSlot !== null}
                  >
                    <Copy aria-hidden="true" />
                    Copy {previousDayLabel}&apos;s {MEAL_SLOT_LABEL[slot].toLowerCase()} ({yesterdayCount})
                  </Button>
                ) : null}
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {entries.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center gap-2 rounded-lg bg-surface-2/60 py-1.5 pl-3 pr-1"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-foreground">{e.name}</p>
                        <ProvenanceBadge entry={e} />
                      </div>
                      <p className="tabular text-xs text-muted">
                        {e.source === "database" && e.portionGrams ? `${grams(e.portionGrams)} g · ` : null}
                        {kcal(e.calories)} kcal · P {grams(e.proteinG)} · C {grams(e.carbsG)} · F{" "}
                        {grams(e.fatG)}
                      </p>
                    </div>
                    {e.savedMealId ? (
                      <span className="inline-flex size-11 items-center justify-center text-success">
                        <BookmarkCheck className="size-5" aria-hidden="true" />
                        <span className="sr-only">Saved as a meal</span>
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onSaveAsMeal(e)}
                        disabled={busyId === e.id}
                        aria-label={`Save ${e.name} as a meal`}
                        title="Save as meal"
                      >
                        <BookmarkPlus aria-hidden="true" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onDelete(e)}
                      disabled={busyId === e.id}
                      aria-label={`Delete ${e.name}`}
                      title="Delete"
                      className="hover:text-danger"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
