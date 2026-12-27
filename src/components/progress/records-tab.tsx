"use client";

import { ChevronDown, Medal, Trophy } from "lucide-react";
import * as React from "react";

import { useLiftUnits } from "@/lib/domain/use-lift-units";
import { shortDate } from "@/components/charts/theme";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { Stat } from "@/components/ui/stat";
import { parseIsoDate, sessionLocalDate } from "@/lib/domain/coach/context";
import { amountRecordLabel, findPersonalRecords, getExercise, recordAmount } from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import { recordTimeline, type RecordEvent, type RecordKind, type RecordValue } from "@/lib/training/records";
import type { PersonalRecord, Profile, SessionWithSets, UnitSystem } from "@/lib/types";

import { NotEnoughData } from "./charts";
import { RANGE_LABEL, inRange, type ResolvedRange } from "./range";
import { Panel, StatCard } from "./shared";

export interface RecordsTabProps {
  profile: Profile;
  range: ResolvedRange;
  today: string;
  sessions: SessionWithSets[];
}

const ALL = "__all";
/** Session days shown before "Show older records". */
const PAGE_DAYS = 8;

const KIND_LABEL: Record<RecordKind, string> = {
  e1rm: "Est. 1RM",
  weight: "Heaviest weight",
  reps_at_weight: "Most reps",
};

const nameOf = (id: string) => getExercise(id)?.name ?? id.replace(/-/g, " ");

function valueText(kind: RecordKind, value: number, units: UnitSystem, exerciseId: string): string {
  return kind === "reps_at_weight" ? recordAmount(exerciseId, value) : formatWeight(value, units);
}

function kindLabel(kind: RecordKind, exerciseId: string): string {
  return kind === "reps_at_weight" ? amountRecordLabel(exerciseId) : KIND_LABEL[kind];
}

function deltaText(r: RecordValue, units: UnitSystem, exerciseId: string): string {
  const d = r.value - r.previous;
  if (r.kind !== "reps_at_weight") return `+${formatWeight(d, units)}`;
  const text = recordAmount(exerciseId, d);
  return `+${d === 1 && text.endsWith(" reps") ? "1 rep" : text}`;
}

function setText(e: RecordEvent, units: UnitSystem): string {
  return e.weightKg !== null ? `${formatWeight(e.weightKg, units)} × ${e.reps}` : `${e.reps} reps`;
}

/** "Wed, Dec 23" (adds the year when it isn't the current one). */
function dayHeading(date: string, today: string): string {
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][parseIsoDate(date).getDay()];
  const year = date.slice(0, 4) === today.slice(0, 4) ? "" : ` ${date.slice(0, 4)}`;
  return `${weekday}, ${shortDate(date)}${year}`;
}

export function RecordsTab({ profile, range, today, sessions }: RecordsTabProps) {
  const units = useLiftUnits(profile.units);
  const events = React.useMemo(() => recordTimeline(sessions, sessionLocalDate), [sessions]);
  const exercises = React.useMemo(
    () => [...new Set(events.map((e) => e.exerciseId))].sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
    [events],
  );
  const [picked, setPicked] = React.useState<string>(ALL);
  const [pages, setPages] = React.useState(1);
  const pick = (id: string) => {
    setPicked(id);
    setPages(1);
  };
  const filter = picked !== ALL && exercises.includes(picked) ? picked : ALL;

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title="No workouts logged yet"
        description="Complete workouts and every personal record you set appears here as a timeline."
      />
    );
  }
  if (events.length === 0) {
    return (
      <NotEnoughData
        title="No records yet"
        need="A record needs an earlier result to beat. Log the same exercise in 2+ sessions, and every time you lift more (or do more reps) it shows up here."
      />
    );
  }

  const filtered = events.filter((e) => filter === ALL || e.exerciseId === filter);
  const shown = filtered.filter((e) => inRange(e.date, range)).reverse(); // newest first
  const recordCount = shown.reduce((n, e) => n + e.records.length, 0);
  const improved = new Set(shown.map((e) => e.exerciseId)).size;
  const latest = filtered.at(-1) ?? null;

  const byDate = new Map<string, RecordEvent[]>();
  for (const e of shown) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const dayGroups = [...byDate.entries()];
  const visibleGroups = dayGroups.slice(0, pages * PAGE_DAYS);
  const hiddenDays = dayGroups.length - visibleGroups.length;

  // Current all-time bests for the exercises in view.
  const bests = findPersonalRecords(sessions);
  const bestRows = (filter === ALL ? exercises : [filter]).map((id) => {
    const of = (k: PersonalRecord["kind"]) => bests.find((r) => r.exerciseId === id && r.kind === k);
    return { id, e1rm: of("e1rm"), weight: of("weight"), reps: of("reps_at_weight") };
  });

  const rangeText = RANGE_LABEL[range.key].toLowerCase();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:w-80">
          <label htmlFor="records-exercise" className="mb-1.5 block text-sm font-medium">
            Exercise
          </label>
          <Select
            id="records-exercise"
            value={filter}
            onChange={(e) => pick(e.target.value)}
            options={[
              { value: ALL, label: `All exercises (${exercises.length})` },
              ...exercises.map((id) => ({ value: id, label: nameOf(id) })),
            ]}
          />
        </div>
        <p className="text-xs text-subtle sm:max-w-xs sm:text-right">
          A record counts only when it beats an earlier session. Est. 1RM is an Epley estimate, not a tested
          max.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard>
          <Stat label="Records" value={recordCount} hint={`in ${rangeText}`} />
        </StatCard>
        <StatCard>
          <Stat
            label="Exercises improved"
            value={improved}
            hint={filter === ALL ? `of ${exercises.length} with records` : nameOf(filter)}
          />
        </StatCard>
        <StatCard className="col-span-2 lg:col-span-1">
          <Stat
            label="Latest record"
            value={latest ? shortDate(latest.date) : "—"}
            hint={latest ? `${nameOf(latest.exerciseId)} · ${setText(latest, units)}` : undefined}
          />
        </StatCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Panel
          className="lg:col-span-3"
          title="Records timeline"
          description={`Every personal best in ${rangeText}, newest first, in ${units === "imperial" ? "lb" : "kg"}.`}
        >
          {shown.length === 0 ? (
            <NotEnoughData
              title={`No records in ${rangeText}`}
              need={
                latest
                  ? `Your latest record was on ${dayHeading(latest.date, today)}. Pick a longer range to see it.`
                  : "Keep logging: beat an earlier result and it shows up here."
              }
            />
          ) : (
            <>
              <ol
                className="relative flex flex-col gap-5 border-l border-border pl-5"
                aria-label="Records timeline"
              >
                {visibleGroups.map(([date, list]) => (
                  <li key={date} className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[1.6rem] top-1 size-2.5 rounded-full bg-accent ring-4 ring-surface"
                    />
                    <h3 className="tabular text-xs font-semibold uppercase tracking-[0.1em] text-muted">
                      <time dateTime={date}>{dayHeading(date, today)}</time>
                    </h3>
                    <ul className="mt-2 flex flex-col gap-2">
                      {list.map((e) => (
                        <li
                          key={`${e.sessionId}-${e.exerciseId}`}
                          className="rounded-lg border border-transparent bg-surface-2/50 px-3 py-2.5"
                        >
                          <div className="flex items-baseline justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => pick(e.exerciseId)}
                              className="min-w-0 truncate text-left text-sm font-semibold text-foreground hover:text-accent-ink"
                              title={`Show only ${nameOf(e.exerciseId)}`}
                            >
                              {nameOf(e.exerciseId)}
                            </button>
                            <span className="tabular shrink-0 text-xs text-muted">{setText(e, units)}</span>
                          </div>
                          <ul className="mt-1.5 flex flex-wrap gap-1.5">
                            {e.records.map((r) => (
                              <li
                                key={r.kind}
                                className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-2 py-0.5 text-xs"
                              >
                                <span className="text-muted">{kindLabel(r.kind, e.exerciseId)}</span>
                                <span className="tabular font-semibold text-foreground">
                                  {valueText(r.kind, r.value, units, e.exerciseId)}
                                </span>
                                <span className="tabular font-medium text-success">
                                  {deltaText(r, units, e.exerciseId)}
                                  <span className="sr-only">
                                    {" "}
                                    over the previous best of{" "}
                                    {valueText(r.kind, r.previous, units, e.exerciseId)}
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
              {hiddenDays > 0 ? (
                <Button variant="ghost" className="mt-3 w-full" onClick={() => setPages((n) => n + 1)}>
                  <ChevronDown aria-hidden="true" />
                  Show older records ({hiddenDays} more {hiddenDays === 1 ? "day" : "days"})
                </Button>
              ) : null}
            </>
          )}
        </Panel>

        <Panel
          className="lg:col-span-2"
          title="Current bests"
          description="All-time, from completed working sets."
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[20rem] text-sm">
              <caption className="sr-only">All-time personal bests per exercise</caption>
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="py-2 font-medium">
                    Exercise
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Est. 1RM
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Heaviest / reps
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {bestRows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="py-2 pr-2 text-left font-medium text-foreground">
                      <span className="flex items-center gap-1.5">
                        <Medal className="size-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
                        <span className="truncate">{nameOf(row.id)}</span>
                      </span>
                    </th>
                    <td className="tabular py-2 text-right text-foreground">
                      {row.e1rm ? formatWeight(row.e1rm.value, units) : "—"}
                    </td>
                    <td className="tabular py-2 text-right text-muted">
                      {row.weight
                        ? `${formatWeight(row.weight.value, units)} × ${row.weight.reps}`
                        : row.reps
                          ? `${row.reps.value} reps`
                          : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
