"use client";

import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { grams, kcal } from "@/lib/nutrition-ui/entries";
import type { SavedMeal } from "@/lib/types";

export interface SavedMealsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meals: SavedMeal[];
  deletingId: string | null;
  onDelete: (meal: SavedMeal) => void;
}

export function SavedMealsDialog({ open, onOpenChange, meals, deletingId, onDelete }: SavedMealsDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Saved meals"
      description="Removing a saved meal does not change entries you already logged."
      footer={
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Done
        </Button>
      }
    >
      {meals.length === 0 ? (
        <p className="text-sm text-muted">No saved meals yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {meals.map((m) => (
            <li key={m.id} className="flex items-center gap-2 rounded-lg bg-surface-2 py-1.5 pl-3 pr-1">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.name}</p>
                <p className="tabular text-xs text-muted">
                  {kcal(m.calories)} kcal · {grams(m.proteinG)} g protein
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onDelete(m)}
                loading={deletingId === m.id}
                disabled={deletingId != null}
                aria-label={`Remove saved meal ${m.name}`}
                className="hover:text-danger"
              >
                {deletingId === m.id ? null : <Trash2 aria-hidden="true" />}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
