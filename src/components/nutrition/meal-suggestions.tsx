"use client";

import { Clock, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MealIdea } from "@/lib/domain/nutrition";
import { grams, kcal } from "@/lib/nutrition-ui/entries";

export interface MealSuggestionsProps {
  ideas: MealIdea[];
  title: string;
  description?: string;
  /** When omitted, ideas are shown without an Add button (tracking off). */
  onAdd?: (idea: MealIdea) => void;
  addingId?: string | null;
}

export function MealSuggestions({ ideas, title, description, onAdd, addingId }: MealSuggestionsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {description ??
            "Affordable, practical ideas filtered by your diet and allergies. Macros are rough estimates; always check labels."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {ideas.length === 0 ? (
          <p className="text-sm text-muted">
            No ideas match your diet and allergy settings for this meal. You can change those in Settings.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {ideas.map((idea) => (
              <li key={idea.id} className="flex flex-col gap-2 rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{idea.name}</p>
                    <p className="mt-0.5 text-sm text-muted">{idea.description}</p>
                  </div>
                  {onAdd ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="min-h-11 shrink-0"
                      onClick={() => onAdd(idea)}
                      loading={addingId === idea.id}
                      disabled={addingId != null}
                      aria-label={`Add ${idea.name} as an estimate`}
                    >
                      <Plus aria-hidden="true" />
                      Add
                    </Button>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="outline" className="tabular">
                    ~{kcal(idea.macros.calories)} kcal
                  </Badge>
                  <Badge variant="secondary" className="tabular">
                    {grams(idea.macros.proteinG)} g protein
                  </Badge>
                  <Badge variant="neutral">
                    <Clock aria-hidden="true" />
                    {idea.prepMinutes} min
                  </Badge>
                  {idea.budget === "low" ? <Badge variant="success">Budget</Badge> : null}
                </div>
                {idea.tip ? <p className="text-xs text-subtle">{idea.tip}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
