"use client";

import { Check, Search, SlidersHorizontal } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/lib/training/labels";
import { EQUIPMENT } from "@/lib/types";
import { cn } from "@/lib/utils";

import { EQUIPMENT_ICONS } from "./badges";
import { DIFFICULTIES, DIFFICULTY_LABELS, MUSCLE_FILTER_GROUPS, toggle, type LibraryFilters } from "./filter";

/** Toggle chip: a button with aria-pressed. */
export function Chip({
  pressed,
  onPressedChange,
  children,
  className,
}: {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "[&_svg]:size-3.5 [&_svg]:shrink-0",
        pressed
          ? "border-accent/50 bg-accent-soft text-accent-ink"
          : "border-border bg-surface-2 text-muted hover:border-border-strong hover:text-foreground",
        className,
      )}
    >
      {pressed ? <Check aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

function ChipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  const id = React.useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <span id={id} className="text-xs font-semibold uppercase tracking-[0.1em] text-subtle">
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

export interface FilterPanelProps {
  filters: LibraryFilters;
  onChange: (next: LibraryFilters) => void;
  /** False when there is no profile, so "fits my equipment" can't apply. */
  canFitMine: boolean;
}

export function FilterPanel({ filters, onChange, canFitMine }: FilterPanelProps) {
  const set = <K extends keyof LibraryFilters>(key: K, value: LibraryFilters[K]) =>
    onChange({ ...filters, [key]: value });
  const fitsId = React.useId();
  const fitsHintId = React.useId();

  // Phones start folded so the list begins right under the search; wide screens start open.
  const [open, setOpen] = React.useState(() => window.matchMedia("(min-width: 768px)").matches);
  const panelId = React.useId();
  const active =
    filters.muscles.length +
    filters.equipment.length +
    filters.difficulty.length +
    (canFitMine && filters.fitsMine ? 1 : 0);

  return (
    <div className="mb-5 flex flex-col gap-3">
      <div className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Label htmlFor="library-search" className="sr-only">
            Search exercises
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
              aria-hidden="true"
            />
            <Input
              id="library-search"
              type="search"
              value={filters.query}
              onChange={(e) => set("query", e.target.value)}
              placeholder="Search exercises, e.g. row, glutes"
              className="pl-9"
              autoComplete="off"
            />
          </div>
        </div>
        <Button
          variant={open ? "secondary" : "outline"}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="shrink-0"
        >
          <SlidersHorizontal aria-hidden="true" />
          Filters
          {active > 0 ? (
            <span className="tabular rounded-sm bg-accent px-1.5 text-xs font-bold text-accent-foreground">
              {active}
              <span className="sr-only"> on</span>
            </span>
          ) : null}
        </Button>
      </div>

      <div id={panelId} hidden={!open} className="flex flex-col gap-5 rounded-xl bg-surface p-4 sm:p-5">
        <div className="flex min-h-11 items-center gap-3">
          <Switch
            id={fitsId}
            checked={canFitMine && filters.fitsMine}
            onCheckedChange={(v) => set("fitsMine", v)}
            disabled={!canFitMine}
            aria-describedby={fitsHintId}
          />
          <div className="flex flex-col">
            <label htmlFor={fitsId} className="text-sm font-medium text-foreground">
              Fits my equipment
            </label>
            <span id={fitsHintId} className="text-xs text-subtle">
              {canFitMine
                ? "Uses your equipment and movement preferences"
                : "Finish your profile to use this"}
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {MUSCLE_FILTER_GROUPS.map((group) => (
            <ChipGroup key={group.label} label={group.label}>
              {group.muscles.map((m) => (
                <Chip
                  key={m}
                  pressed={filters.muscles.includes(m)}
                  onPressedChange={() => set("muscles", toggle(filters.muscles, m))}
                >
                  {MUSCLE_LABELS[m]}
                </Chip>
              ))}
            </ChipGroup>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
          <ChipGroup label="Equipment">
            {EQUIPMENT.map((q) => {
              const Icon = EQUIPMENT_ICONS[q];
              return (
                <Chip
                  key={q}
                  pressed={filters.equipment.includes(q)}
                  onPressedChange={() => set("equipment", toggle(filters.equipment, q))}
                >
                  {filters.equipment.includes(q) ? null : <Icon aria-hidden="true" />}
                  {EQUIPMENT_LABELS[q]}
                </Chip>
              );
            })}
          </ChipGroup>
          <ChipGroup label="Difficulty">
            {DIFFICULTIES.map((d) => (
              <Chip
                key={d}
                pressed={filters.difficulty.includes(d)}
                onPressedChange={() => set("difficulty", toggle(filters.difficulty, d))}
              >
                {DIFFICULTY_LABELS[d]}
              </Chip>
            ))}
          </ChipGroup>
        </div>
      </div>
    </div>
  );
}
