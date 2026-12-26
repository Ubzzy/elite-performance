"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { addDays, relativeDayLabel, shortDate } from "@/lib/nutrition-ui/dates";

export interface DateSwitcherProps {
  date: string;
  today: string;
  onDateChange: (date: string) => void;
}

/** Previous / next day with a "Today" shortcut. Future days are not loggable. */
export function DateSwitcher({ date, today, onDateChange }: DateSwitcherProps) {
  const isToday = date === today;
  const label = relativeDayLabel(date, today);
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Choose day">
      <Button
        variant="secondary"
        size="icon"
        onClick={() => onDateChange(addDays(date, -1))}
        aria-label={`Previous day, ${shortDate(addDays(date, -1))}`}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <div className="min-w-0 flex-1 text-center sm:flex-none sm:px-2" aria-live="polite">
        <p className="text-base font-semibold text-foreground">{label}</p>
        {label !== shortDate(date) ? <p className="text-xs text-muted">{shortDate(date)}</p> : null}
      </div>
      <Button
        variant="secondary"
        size="icon"
        onClick={() => onDateChange(addDays(date, 1))}
        disabled={isToday || date > today}
        aria-label={`Next day, ${shortDate(addDays(date, 1))}`}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
      {!isToday ? (
        <Button variant="ghost" size="md" onClick={() => onDateChange(today)}>
          Today
        </Button>
      ) : null}
    </div>
  );
}
