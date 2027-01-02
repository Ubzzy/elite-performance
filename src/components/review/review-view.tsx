"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Minus,
  RotateCcw,
  Sparkles,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { useLiftUnits } from "@/lib/domain/use-lift-units";
import { PageHeader } from "@/components/app/page-header";
import { shortDate } from "@/components/charts/theme";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { loadCoachContext, type CoachContextData } from "@/lib/domain/coach/context";
import {
  applyPlanChanges,
  weeklyReview,
  weekSnapshot,
  type Basis,
  type CoverageRow,
  type Finding,
  type Recommendation,
  type WeeklyReview,
} from "@/lib/domain/coach/week";
import { formatWeight } from "@/lib/domain/units";
import { getExercise, recordAmount } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import { recomputePlan } from "@/lib/training/plan-edits";
import {
  activeReviewUndo,
  clearReviewUndo,
  saveReviewUndo,
  type ReviewUndo,
} from "@/lib/training/review-undo";
import type { UnitSystem } from "@/lib/types";
import { cn } from "@/lib/utils";

import { ApplyChangesDialog } from "./apply-changes-dialog";
import { WeekStrip, WeekStripLegend } from "./week-strip";

type WeekChoice = "this" | "last";

const BASIS_LABEL: Record<Basis, string> = {
  measured: "Logged",
  calculated: "Calculated",
  estimate: "Estimate",
};

function BasisTag({ basis }: { basis: Basis }) {
  return <span className="ml-1 text-xs whitespace-nowrap text-subtle">· {BASIS_LABEL[basis]}</span>;
}

function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const id = React.useId();
  return (
    <Card className={cn("flex min-w-0 flex-col gap-4 p-5", className)}>
      <section aria-labelledby={id} className="flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 id={id} className="text-base font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            {description ? <p className="text-sm text-muted">{description}</p> : null}
          </div>
          {action}
        </header>
        {children}
      </section>
    </Card>
  );
}

/** Opens on last week early in a new week (Monday–Wednesday) when last week has workouts. */
function defaultWeek(ctx: CoachContextData): WeekChoice {
  const now = weekSnapshot(ctx, 0);
  if (now.week.daysElapsed > 3 || now.complete) return "this";
  return weekSnapshot(ctx, 1).tally.completed > 0 ? "last" : "this";
}

export function ReviewView() {
  const store = useStore();
  const { profile } = useDataStore();
  const profileId = profile?.id;
  const { data, error, loading, reload } = useAsync(
    () => (profile ? loadCoachContext(store, profile) : Promise.reject(new Error("No profile"))),
    [store, profileId],
  );
  const [choice, setChoice] = React.useState<WeekChoice | null>(null);

  if (!profile) return null;

  if (error && !data) {
    return (
      <>
        <PageHeader title="Weekly review" />
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load your week"
          description="Your data is safe. This is usually a connection problem."
          action={
            <Button onClick={reload} loading={loading}>
              <RotateCcw aria-hidden="true" />
              Try again
            </Button>
          }
        />
      </>
    );
  }
  if (!data) return <ReviewSkeleton />;

  const ctx: CoachContextData = { ...data, profile };
  const week = choice ?? defaultWeek(ctx);
  return <ReviewContent ctx={ctx} week={week} onWeek={setChoice} onChanged={reload} />;
}

function ReviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your weekly review" className="flex flex-col gap-4">
      <Skeleton className="h-16 w-2/3" />
      <Skeleton className="h-48 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}

function ReviewContent({
  ctx,
  week,
  onWeek,
  onChanged,
}: {
  ctx: CoachContextData;
  week: WeekChoice;
  onWeek: (w: WeekChoice) => void;
  onChanged: () => void;
}) {
  const review = React.useMemo(() => weeklyReview(ctx, week === "last" ? 1 : 0), [ctx, week]);
  const { snapshot } = review;
  const units = ctx.profile.units;
  const liftUnits = useLiftUnits();
  const range = `${shortDate(snapshot.week.start)} – ${shortDate(snapshot.week.end)}`;
  // On the last day the week can still be logged, so it isn't called finished.
  const status = !snapshot.complete
    ? `Week in progress · day ${snapshot.week.daysElapsed} of 7`
    : snapshot.week.isCurrent
      ? "Nothing left planned this week · you can still log today"
      : "Finished week";

  return (
    <>
      <PageHeader
        eyebrow={range}
        title="Weekly review"
        description={status}
        actions={
          <Segmented
            label="Week"
            size="sm"
            value={week}
            onValueChange={onWeek}
            options={[
              { value: "last", label: "Last week" },
              { value: "this", label: "This week" },
            ]}
          />
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          <BriefCard review={review} units={liftUnits} />
          <NextWeekCard review={review} ctx={ctx} onChanged={onChanged} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <CoverageCard rows={review.coverage} complete={snapshot.complete} hasPlan={!!ctx.program} />
          <StrengthCard review={review} units={liftUnits} />
          <NutritionRecoveryCard review={review} units={units} />
        </div>
      </div>
    </>
  );
}

function signedNumber(n: number): string {
  if (n === 0) return "same as";
  return `${n > 0 ? "+" : "−"}${Math.abs(Math.round(n)).toLocaleString("en-US")} vs`;
}

function BriefCard({ review, units }: { review: WeeklyReview; units: UnitSystem }) {
  const { snapshot } = review;
  const { tally, previous } = snapshot;
  return (
    <Section title="The week in brief" description="Written by fixed rules from what you logged, not by AI.">
      <ul className="flex flex-col gap-2">
        {review.summary.map((line, i) => (
          <li
            key={i}
            className={cn("text-sm leading-relaxed", i === 0 ? "font-medium text-foreground" : "text-muted")}
          >
            {line}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        <WeekStrip days={snapshot.days} />
        <WeekStripLegend
          className="justify-center"
          unfinished={snapshot.tally.unfinished > 0}
          changed={snapshot.days.some((d) => d.status === "moved" || d.status === "skipped")}
        />
      </div>
      <dl className="grid grid-cols-3 gap-3 border-t border-border pt-4">
        <div className="min-w-0">
          <dt className="text-xs text-muted">Sessions</dt>
          <dd className="tabular text-lg font-semibold">
            {tally.completed}
            {tally.planned > 0 ? (
              <span className="text-sm font-normal text-muted"> of {tally.planned}</span>
            ) : null}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">Working sets</dt>
          <dd className="tabular text-lg font-semibold">{tally.sets.toLocaleString("en-US")}</dd>
          {previous.hasData ? (
            <dd className="tabular text-xs text-muted">
              {signedNumber(tally.sets - previous.sets)} last week
            </dd>
          ) : null}
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">Volume</dt>
          <dd className="tabular truncate text-lg font-semibold">
            {formatWeight(Math.round(tally.volumeKg), units)}
          </dd>
          <dd className="text-xs text-muted">weight × reps</dd>
        </div>
      </dl>
      {previous.hasData && !snapshot.complete ? (
        <p className="-mt-2 text-xs text-subtle">Compared with the same days of last week.</p>
      ) : null}
      <Findings achievements={review.achievements} attention={review.attention} skip={review.summary} />
    </Section>
  );
}

function linkFor(rec: Recommendation): { href: string; label: string } | null {
  if (rec.id.startsWith("move-")) return { href: "/app/training/edit", label: "Open the plan editor" };
  if (rec.id === "recovery") return { href: "/app/recovery", label: "Open recovery" };
  if (rec.id === "protein" || rec.id === "log-food")
    return { href: "/app/nutrition", label: "Open nutrition" };
  return null;
}

function NextWeekCard({
  review,
  ctx,
  onChanged,
}: {
  review: WeeklyReview;
  ctx: CoachContextData;
  onChanged: () => void;
}) {
  const store = useStore();
  const toast = useToast();
  const program = ctx.program;
  const [pending, setPending] = React.useState<Recommendation | null>(null);
  const [busy, setBusy] = React.useState(false);
  // What this page just did wins until the reloaded program arrives; after
  // that the saved undo entry (still matching the plan) decides.
  const [local, setLocal] = React.useState<{ program: typeof program; undo: ReviewUndo | null } | null>(null);
  const stored = React.useMemo(() => activeReviewUndo(program), [program]);
  const undo = local && local.program === program ? local.undo : stored;
  const setUndo = (u: ReviewUndo | null) => setLocal({ program, undo: u });
  const complete = review.snapshot.complete;

  async function apply(rec: Recommendation, chosen: Recommendation["changes"]) {
    if (!program || chosen.length === 0) return;
    setBusy(true);
    try {
      const after = recomputePlan(applyPlanChanges(program.plan, chosen));
      await store.updateProgram({ ...program, plan: after, customized: true });
      const entry: ReviewUndo = {
        programId: program.id,
        recommendationIds: [rec.id],
        before: program.plan,
        beforeCustomized: program.customized,
        after,
        appliedAt: new Date().toISOString(),
      };
      saveReviewUndo(entry);
      setUndo(entry);
      setPending(null);
      toast.success("Plan updated", "Your next workouts use the change. Undo is on this page.");
      onChanged();
    } catch (err) {
      toast.error("Couldn't update your plan", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function revert() {
    if (!program || !undo) return;
    setBusy(true);
    try {
      await store.updateProgram({ ...program, plan: undo.before, customized: undo.beforeCustomized });
      clearReviewUndo();
      setUndo(null);
      toast.success("Change undone", "Your plan is back to how it was.");
      onChanged();
    } catch (err) {
      toast.error("Couldn't undo the change", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const applied = new Set(undo?.recommendationIds ?? []);
  const recs = review.recommendations.filter((r) => !applied.has(r.id));

  return (
    <Section
      title={complete ? "Suggestions for next week" : "For the rest of the week"}
      description={
        complete
          ? "Each one says why. Nothing changes in your plan until you approve it."
          : "Plan changes are only suggested once nothing planned is left this week."
      }
    >
      {undo ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/30 bg-success-soft px-4 py-3"
        >
          <p className="flex items-center gap-2 text-sm text-foreground">
            <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
            Plan updated from this review.
          </p>
          <Button variant="secondary" size="sm" onClick={() => void revert()} loading={busy}>
            <Undo2 aria-hidden="true" />
            Undo
          </Button>
        </div>
      ) : null}
      {recs.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {recs.map((rec) => {
            const link = linkFor(rec);
            return (
              <li key={rec.id} className="flex flex-col gap-2 rounded-xl bg-surface-2/60 p-4">
                <p className="flex items-start gap-2 text-sm font-semibold text-foreground">
                  {rec.changes.length > 0 ? (
                    <ClipboardCheck className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden="true" />
                  ) : (
                    <Sparkles className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
                  )}
                  {rec.title}
                </p>
                <p className="text-sm leading-relaxed text-muted">{rec.reason}</p>
                {rec.changes.length > 0 ? (
                  <Button
                    size="sm"
                    className="mt-1 w-full sm:w-fit"
                    onClick={() => setPending(rec)}
                    disabled={busy || !program}
                  >
                    Review the change
                    <ArrowRight aria-hidden="true" />
                  </Button>
                ) : link ? (
                  <Link
                    href={link.href}
                    className="mt-1 inline-flex min-h-11 w-fit items-center gap-1 text-sm font-semibold text-accent-ink hover:text-accent-hover"
                  >
                    {link.label}
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : !undo ? (
        <p className="text-sm text-muted">
          {complete
            ? "No suggestions this week: there isn't enough logged to base one on."
            : "Nothing needs changing right now. Keep to the plan for the days left."}
        </p>
      ) : null}
      {review.planChangeNote && complete ? (
        <p className="text-xs text-subtle">{review.planChangeNote}</p>
      ) : null}
      <ApplyChangesDialog
        recommendation={pending}
        busy={busy}
        onCancel={() => setPending(null)}
        onApply={(chosen) => (pending ? void apply(pending, chosen) : undefined)}
      />
    </Section>
  );
}

function FindingList({ items, tone }: { items: Finding[]; tone: "good" | "watch" }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((f) => (
        <li key={f.id} className="flex items-start gap-2 text-sm leading-relaxed text-foreground">
          {tone === "good" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          )}
          <span>
            {f.text}
            <BasisTag basis={f.basis} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Findings shown elsewhere with their numbers (the Strength card) are left out here. */
const SHOWN_ELSEWHERE = new Set(["records", "strength-up"]);

function Findings({
  achievements,
  attention: allAttention,
  skip,
}: {
  achievements: Finding[];
  attention: Finding[];
  /** Sentences already in the summary, so they aren't said twice. */
  skip: string[];
}) {
  const said = new Set(skip);
  const good = achievements.filter((f) => !SHOWN_ELSEWHERE.has(f.id) && !said.has(f.text));
  const attention = allAttention.filter((f) => !said.has(f.text));
  if (good.length === 0 && attention.length === 0) return null;
  return (
    <div className="flex flex-col gap-4 border-t border-border pt-4">
      {good.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-[0.1em] text-muted uppercase">Went well</h3>
          <FindingList items={good} tone="good" />
        </div>
      ) : null}
      {attention.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-[0.1em] text-muted uppercase">Worth a look</h3>
          <FindingList items={attention} tone="watch" />
        </div>
      ) : null}
      <p className="text-xs text-subtle">
        Logged: counted from your entries. Calculated and estimate: worked out from them.
      </p>
    </div>
  );
}

const COVERAGE_TEXT: Record<CoverageRow["status"], string> = {
  below: "Below range",
  in_range: "In range",
  above: "Above range",
  on_track: "On track",
  behind: "Behind",
  not_due: "Not due yet",
};

function CoverageCard({
  rows,
  complete,
  hasPlan,
}: {
  rows: CoverageRow[];
  complete: boolean;
  hasPlan: boolean;
}) {
  const scaleMax = Math.max(...rows.map((r) => Math.max(r.range.max, r.sets, r.plannedWeek))) * 1.1 || 1;
  const range = rows[0]?.range;
  const isFlagged = (r: CoverageRow) => r.status === "below" || r.status === "behind" || r.status === "above";
  const flaggedRows = rows.filter(isFlagged);
  const okRows = rows.filter((r) => !isFlagged(r));
  const okText = complete
    ? `All ${rows.length} muscle groups landed in their typical range.`
    : `All ${rows.length} muscle groups are on track for what was planned so far.`;
  const renderRows = (list: CoverageRow[]) => (
    <ul className="flex flex-col gap-3">
      {list.map((r) => {
        const target = complete ? null : r.plannedDue;
        const flagged = r.status === "below" || r.status === "behind" || r.status === "above";
        return (
          <li key={r.group} className="grid grid-cols-[6.5rem_1fr] items-center gap-x-3 gap-y-1">
            <span className="text-sm font-medium text-foreground">{r.label}</span>
            <span className="flex items-center justify-between gap-2 text-xs">
              <span className="tabular text-foreground">
                {r.sets} {r.sets === 1 ? "set" : "sets"}
                {target !== null && target > 0 ? (
                  <span className="text-muted"> of {target} so far</span>
                ) : null}
              </span>
              <span className={cn("inline-flex items-center gap-1", flagged ? "text-warning" : "text-muted")}>
                {flagged ? <CircleAlert className="size-3.5" aria-hidden="true" /> : null}
                {COVERAGE_TEXT[r.status]}
              </span>
            </span>
            <span aria-hidden="true" className="relative col-span-2 h-2 rounded-full bg-surface-3">
              {complete ? (
                <span
                  className="absolute inset-y-0 rounded-full bg-surface-2 ring-1 ring-border-strong"
                  style={{
                    left: `${(r.range.min / scaleMax) * 100}%`,
                    width: `${((r.range.max - r.range.min) / scaleMax) * 100}%`,
                  }}
                />
              ) : target ? (
                <span
                  className="absolute inset-y-0 left-0 rounded-full ring-1 ring-border-strong"
                  style={{ width: `${(target / scaleMax) * 100}%` }}
                />
              ) : null}
              <span
                className={cn("absolute inset-y-0 left-0 rounded-full", flagged ? "bg-warning" : "bg-accent")}
                style={{ width: `${Math.min(100, (r.sets / scaleMax) * 100)}%` }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
  return (
    <Section
      title="Muscle coverage"
      description={
        complete
          ? `Counted working sets against the typical ${range ? `${range.min}–${range.max}` : ""} for your experience.`
          : hasPlan
            ? "Sets so far against what your plan had scheduled by today."
            : "Counted working sets so far this week."
      }
      action={
        <Link
          href="/app/training/muscles"
          className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-surface-2 hover:text-foreground"
        >
          Map
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      }
    >
      {flaggedRows.length > 0 ? (
        renderRows(flaggedRows)
      ) : (
        <p className="flex items-center gap-2 text-sm text-foreground">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
          {okText}
        </p>
      )}
      {okRows.length > 0 ? (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-lg text-sm font-semibold text-accent-ink hover:text-accent-hover [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
            {flaggedRows.length > 0
              ? `Show the other ${okRows.length} groups`
              : `Show all ${okRows.length} groups`}
          </summary>
          <div className="pt-2">{renderRows(okRows)}</div>
        </details>
      ) : null}
      <p className="text-xs text-subtle">
        {complete
          ? "The outlined band is the typical range. A set counts fully for the main muscles worked and half for helpers."
          : "The outline marks what was planned by today. A set counts fully for the main muscles worked and half for helpers."}
      </p>
    </Section>
  );
}

function StrengthCard({ review, units }: { review: WeeklyReview; units: UnitSystem }) {
  const { records, strength } = review;
  return (
    <Section
      title="Strength"
      description="Estimated 1RM from your logged sets (an estimate, not a tested max)."
    >
      {records.length === 0 && strength.length === 0 ? (
        <p className="text-sm text-muted">
          Not enough history yet. Trends appear once a lift has been logged in a few sessions.
        </p>
      ) : null}
      {records.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-[0.1em] text-muted uppercase">Notable records</h3>
          <ul className="flex flex-col divide-y divide-border">
            {records.slice(0, 3).map((r) => {
              const e1rm = r.record.kind === "e1rm";
              return (
                <li
                  key={r.record.exerciseId}
                  className="flex items-center justify-between gap-3 py-2 first:pt-0"
                >
                  <span className="min-w-0 truncate text-sm text-foreground">
                    {getExercise(r.record.exerciseId)?.name ?? r.record.exerciseId}
                  </span>
                  <span className="tabular shrink-0 text-sm font-semibold">
                    {e1rm
                      ? formatWeight(r.record.value, units)
                      : recordAmount(r.record.exerciseId, r.record.value)}
                    <span className="ml-1.5 text-xs font-medium text-success">
                      +{e1rm ? formatWeight(r.record.value - r.previous, units) : r.record.value - r.previous}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          {records.length > 3 ? (
            <Link
              href="/app/progress?tab=records"
              className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-semibold text-accent-ink hover:text-accent-hover"
            >
              {records.length - 3} more in Records
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      ) : null}
      {strength.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold tracking-[0.1em] text-muted uppercase">
            Main lifts vs previous 4 weeks
          </h3>
          <ul className="flex flex-col gap-1.5">
            {strength.map((s) => {
              const pct = Math.round(s.changePct * 100);
              const Icon =
                s.direction === "up" ? ArrowUpRight : s.direction === "down" ? ArrowDownRight : Minus;
              return (
                <li key={s.exerciseId} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-foreground">{s.name}</span>
                  <span
                    className={cn(
                      "tabular inline-flex shrink-0 items-center gap-1 text-xs font-medium",
                      s.direction === "up"
                        ? "text-success"
                        : s.direction === "down"
                          ? "text-warning"
                          : "text-muted",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {s.direction === "steady" ? "Steady" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </Section>
  );
}

function NutritionRecoveryCard({ review, units }: { review: WeeklyReview; units: UnitSystem }) {
  const n = review.nutrition;
  const r = review.recovery;
  return (
    <Section
      title="Nutrition and recovery"
      description="Averages over the days you logged. Estimates, not medical advice."
    >
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium text-foreground">Nutrition</h3>
        {!n.enabled ? (
          <p className="text-sm text-muted">Nutrition tracking is off. You can turn it on in Settings.</p>
        ) : !n.sufficient ? (
          <p className="text-sm text-muted">
            Food logged on {n.daysLogged} {n.daysLogged === 1 ? "day" : "days"}. At least 3 days are needed
            before averages mean much, so no conclusions this week.
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted">Calories</dt>
              <dd className="tabular font-semibold">
                {n.avgCalories?.toLocaleString("en-US")}
                {n.targetCalories ? (
                  <span className="font-normal text-muted">
                    {" "}
                    / {n.targetCalories.toLocaleString("en-US")} kcal
                  </span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Protein</dt>
              <dd className="tabular font-semibold">
                {n.avgProtein}
                {n.targetProtein ? (
                  <span className="font-normal text-muted"> / {n.targetProtein} g</span>
                ) : null}
              </dd>
            </div>
          </dl>
        )}
        {n.enabled && n.sufficient ? (
          <p className="text-xs text-subtle">
            {n.daysLogged} of 7 days logged · targets are estimates
            {n.weightChangeKg !== null
              ? ` · bodyweight ${n.weightChangeKg === 0 ? "unchanged" : `${n.weightChangeKg > 0 ? "up" : "down"} ${formatWeight(Math.abs(n.weightChangeKg), units)}`} over ${n.weighIns} weigh-ins`
              : ""}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1 border-t border-border pt-4">
        <h3 className="text-sm font-medium text-foreground">Recovery</h3>
        {!r.sufficient ? (
          <p className="text-sm text-muted">
            {r.checkins} {r.checkins === 1 ? "check-in" : "check-ins"} this week. Three or more give a useful
            read.
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted">Readiness (estimate)</dt>
              <dd className="tabular font-semibold">
                {r.avgReadiness}
                <span className="font-normal text-muted"> / 100</span>
                {r.previousAvgReadiness !== null ? (
                  <span className="block text-xs font-normal text-muted">
                    {r.previousAvgReadiness === r.avgReadiness
                      ? "same as last week"
                      : `${(r.avgReadiness ?? 0) > r.previousAvgReadiness ? "up" : "down"} from ${r.previousAvgReadiness}`}
                  </span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Sleep</dt>
              <dd className="tabular font-semibold">
                {r.avgSleep !== null ? `${r.avgSleep} h` : "Not logged"}
              </dd>
            </div>
          </dl>
        )}
        {r.sufficient ? <p className="text-xs text-subtle">{r.checkins} check-ins</p> : null}
      </div>
    </Section>
  );
}
