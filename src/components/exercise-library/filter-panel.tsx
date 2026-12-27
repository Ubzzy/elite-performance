"use client";

import { Check, Search } from "lucide-react";
import * as React from "react";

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

  return (
    <div className="mb-5 flex flex-col gap-5 rounded-2xl border border-transparent bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Label htmlFor="library-search">Search exercises</Label>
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
              placeholder="e.g. row, glutes, cable"
              className="pl-9"
              autoComplete="off"
            />
          </div>
        </div>
        <div className="flex min-h-11 items-center gap-3 sm:pb-0">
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
      </div>

      <details
        className="group"
        open
        // Phones start with the muscle list closed so results show first.
        ref={(el) => {
          if (el && !el.dataset.initialised) {
            el.dataset.initialised = "1";
            if (window.matchMedia("(max-width: 767px)").matches && filters.muscles.length === 0) el.open = false;
          }
        }}
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden="true"
            className="inline-block transition-transform duration-150 group-open:rotate-90 text-subtle"
          >
            ›
          </span>
          Muscle groups
          {filters.muscles.length > 0 ? (
            <span className="rounded-full bg-accent-soft px-2 text-xs text-accent-ink">
              {filters.muscles.length} selected
            </span>
          ) : null}
        </summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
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
      </details>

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
  );
}
