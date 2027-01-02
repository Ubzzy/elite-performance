"use client";

import { CalendarClock, RotateCcw, SkipForward } from "lucide-react";
import * as React from "react";

import { useInScene } from "@/components/dashboard/scene";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import {
  missedThisWeek,
  planCatchUp,
  planSkip,
  withoutWeekChange,
  withWeekChange,
  type MissedWorkout,
} from "@/lib/domain/coach/week";
import { plannedDateInWeek, weekChangeFor, weekOf } from "@/lib/domain/training";
import type { Program, SessionWithSets, WeekChange } from "@/lib/types";
import { cn } from "@/lib/utils";

const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function weekdayOf(iso: string): string {
  return WEEKDAY[new Date(`${iso}T12:00:00`).getDay()];
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function titleOf(program: Program, key: string): string {
  return program.plan.days.find((d) => d.key === key)?.title ?? "A workout";
}

/** One line on what this week's changes are, e.g. "Chest moved to Tuesday. Back skipped." */
export function describeWeekChange(program: Program, change: WeekChange): string {
  const moved = Object.entries(change.moved).map(
    ([key, date]) => `${titleOf(program, key)} moved to ${weekdayOf(date)}`,
  );
  const skipped = change.skipped.map((key) => `${titleOf(program, key)} skipped`);
  return [...moved, ...skipped].map((s) => `${s}.`).join(" ");
}

/**
 * Asks what to do about workouts missed earlier this week: do them from
 * today (the rest of the week moves back a day for each) or skip them (the
 * week stays as planned). Both change this week only, never the saved plan,
 * and can be undone. With nothing missed but the week already changed, it
 * offers to put the week back as planned.
 */
export function MissedWorkoutPrompt({
  program,
  sessions,
  today,
  onChanged,
  className,
  askOnly = false,
}: {
  program: Program;
  sessions: SessionWithSets[];
  /** Today's local date (YYYY-MM-DD). */
  today: string;
  onChanged: () => void;
  className?: string;
  /** Only ask about missed workouts; don't list this week's earlier changes (for the dashboard). */
  askOnly?: boolean;
}) {
  const store = useStore();
  const toast = useToast();
  const inScene = useInScene();
  const [busy, setBusy] = React.useState<"do" | "skip" | "reset" | null>(null);
  const ctx = React.useMemo(() => ({ program, sessions }), [program, sessions]);
  const { missed, keys, catchUp } = React.useMemo(() => {
    const list = missedThisWeek(ctx, today);
    const ks = list.map((m) => m.key);
    return { missed: list, keys: ks, catchUp: planCatchUp(ctx, today, ks) };
  }, [ctx, today]);
  const change = weekChangeFor(program.weekChanges, today);

  if (program.pausedAt) return null;

  async function save(
    next: WeekChange[],
    undoTo: WeekChange[] | undefined,
    title: string,
    description: string,
  ) {
    await store.saveWeekChanges(program.id, next);
    onChanged();
    toast.toast({
      title,
      description,
      tone: "success",
      action: {
        label: "Undo",
        onClick: () => {
          void store
            .saveWeekChanges(program.id, undoTo ?? [])
            .then(() => {
              onChanged();
              toast.success("Undone", "This week is back the way it was.");
            })
            .catch((err: unknown) =>
              toast.error("Couldn't undo", err instanceof Error ? err.message : undefined),
            );
        },
      },
    });
  }

  async function run(kind: "do" | "skip" | "reset", action: () => Promise<void>, failTitle: string) {
    setBusy(kind);
    try {
      await action();
    } catch (err) {
      toast.error(failTitle, err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  }

  const before = program.weekChanges;

  if (missed.length === 0) {
    if (!change || askOnly) return null;
    return (
      <Shell inScene={inScene} className={className} label="This week's changes">
        <p className="text-sm text-muted">
          <span className="font-medium text-foreground">This week only: </span>
          {describeWeekChange(program, change)} Your plan stays the same for next week.
        </p>
        <div className="mt-3">
          <Button
            variant="ghost"
            size="sm"
            loading={busy === "reset"}
            onClick={() =>
              run(
                "reset",
                () =>
                  save(
                    withoutWeekChange(before, today),
                    before,
                    "Week put back as planned",
                    "Every workout is on its planned day again.",
                  ),
                "Couldn't put the week back",
              )
            }
          >
            <RotateCcw aria-hidden="true" />
            Put the week back as planned
          </Button>
        </div>
      </Shell>
    );
  }

  const one = missed.length === 1;
  const fits = (catchUp?.placed.length ?? 0) > 0;
  const heading = one
    ? `You missed ${missed[0].title} on ${weekdayOf(missed[0].date)}`
    : `You missed ${missed.length} workouts this week`;
  const doLabel = one ? "Do it today" : "Do them from today";
  const skipLabel = one ? "Skip it" : "Skip them";
  const doHint = catchUp ? catchUpHint(program, missed, catchUp.placed, catchUp.overflow, today) : "";

  return (
    <Shell inScene={inScene} className={className} label="Missed workout">
      <div className="flex items-start gap-3">
        <CalendarClock className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="font-semibold text-foreground">{heading}</h2>
          {!one ? (
            <p className="mt-0.5 text-sm text-muted">
              {list(missed.map((m) => `${m.title} (${weekdayOf(m.date)})`))}
            </p>
          ) : null}
          <p className="mt-1 text-sm text-muted">
            {fits ? doHint : "There are no days left this week to fit it in, so it can only be skipped."}{" "}
            Either way, only this week changes.
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        {fits && catchUp ? (
          <Button
            size="lg"
            className="sm:flex-1"
            loading={busy === "do"}
            disabled={busy !== null}
            onClick={() =>
              run(
                "do",
                () =>
                  save(
                    withWeekChange(before, catchUp.change),
                    before,
                    one ? `${missed[0].title} is today` : "Fitted into this week",
                    catchUp ? doneLine(program, missed, catchUp.placed, catchUp.overflow) : "",
                  ),
                "Couldn't move the workout",
              )
            }
          >
            <CalendarClock aria-hidden="true" />
            {doLabel}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          size="lg"
          className="sm:flex-1"
          loading={busy === "skip"}
          disabled={busy !== null}
          onClick={() =>
            run(
              "skip",
              () =>
                save(
                  withWeekChange(before, planSkip(ctx, today, keys)),
                  before,
                  one ? `${missed[0].title} skipped` : "Skipped",
                  "The rest of the week stays as planned.",
                ),
              "Couldn't skip the workout",
            )
          }
        >
          <SkipForward aria-hidden="true" />
          {skipLabel}
        </Button>
      </div>
      <p className="mt-2 text-xs text-subtle">{skipLabel}: the rest of the week stays as planned.</p>
    </Shell>
  );
}

/** The toast after "do it today": what else changed (its title already says what moved to today). */
function doneLine(
  program: Program,
  missed: MissedWorkout[],
  placed: { key: string; date: string }[],
  overflow: string[],
): string {
  const rest = restMoves(program, missed, placed)
    ? "The rest of the week moves back, for this week only."
    : "The rest of the week stays as planned.";
  const lost = overflow.map((k) => titleOf(program, k));
  return lost.length > 0
    ? `${rest} ${list(lost)} no longer ${lost.length === 1 ? "fits" : "fit"} and was skipped.`
    : rest;
}

/** Whether fitting the missed workouts in pushes any other workout to a later day. */
function restMoves(
  program: Program,
  missed: MissedWorkout[],
  placed: { key: string; date: string }[],
): boolean {
  return placed.some(({ key, date }) => {
    if (missed.some((m) => m.key === key)) return false;
    const day = program.plan.days.find((d) => d.key === key);
    return !!day && plannedDateInWeek(weekOf(date), day) !== date;
  });
}

/** What "do it today" will do, in one or two short sentences. */
function catchUpHint(
  program: Program,
  missed: MissedWorkout[],
  placed: { key: string; date: string }[],
  overflow: string[],
  today: string,
): string {
  const when = (date: string) => (date === today ? "today" : weekdayOf(date));
  const made = missed
    .map((m) => placed.find((p) => p.key === m.key))
    .filter((p): p is { key: string; date: string } => !!p)
    .map((p) => `${titleOf(program, p.key)} ${when(p.date)}`);
  const lost = overflow.map((k) => titleOf(program, k));
  const parts = [
    `${list(made)}. ${restMoves(program, missed, placed) ? "The rest of the week moves back." : "The rest of the week stays as planned."}`,
  ];
  if (lost.length > 0)
    parts.push(
      `${list(lost)} no longer ${lost.length === 1 ? "fits" : "fit"} this week and would be skipped.`,
    );
  return parts.join(" ").replace(/^./, (c) => c.toUpperCase());
}

function Shell({
  inScene,
  className,
  label,
  children,
}: {
  inScene: boolean;
  className?: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className={cn(
        "p-5",
        inScene ? "glass-panel rounded-2xl" : "rounded-xl border border-border bg-surface",
        className,
      )}
    >
      {children}
    </section>
  );
}
