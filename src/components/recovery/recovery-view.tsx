"use client";

import { HeartPulse, Pencil, Pill, UtensilsCrossed } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { newId, toIsoDate } from "@/lib/data/store";
import { assessReadiness, readinessTrend, suggestMobility, TREND_WINDOW } from "@/lib/domain/recovery";
import { nextTrainingDay, scheduledDayFor } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import { addDays, parseIsoDate, shortDate } from "@/lib/nutrition-ui/dates";
import { checkinFromDraft, draftFrom, type CheckinDraft } from "@/lib/nutrition-ui/recovery";
import type { Profile, RecoveryCheckin } from "@/lib/types";

import { CheckinForm } from "./checkin-form";
import { ChartTable, useChartTableToggle } from "@/components/charts/chart-table";

import { CheckinHistory } from "./checkin-history";
import { MobilityCard } from "./mobility-card";
import { ReadinessResult } from "./readiness-result";

const ReadinessTrendChart = dynamic(
  () => import("./readiness-trend-chart").then((m) => m.ReadinessTrendChart),
  { ssr: false, loading: () => <Skeleton className="h-56 w-full" /> },
);

const TREND_DAYS = 14;

export function RecoveryView() {
  const { profile } = useDataStore();
  if (!profile) {
    return (
      <EmptyState
        icon={HeartPulse}
        title="Finish setting up your profile"
        description="Your check-in uses your usual sleep and training plan."
        action={
          <Link href="/app/onboarding" className={buttonVariants()}>
            Continue setup
          </Link>
        }
      />
    );
  }
  return <RecoveryScreen profile={profile} />;
}

function RecoveryScreen({ profile }: { profile: Profile }) {
  const store = useStore();
  const toast = useToast();
  const [today] = React.useState(() => toIsoDate());
  const [editing, setEditing] = React.useState(false);
  const resultRef = React.useRef<HTMLHeadingElement>(null);

  // Extra days before the window so each charted day gets its trend adjustment.
  const from = addDays(today, -(TREND_DAYS - 1 + TREND_WINDOW));
  const checkinsQ = useAsync(() => store.listRecoveryCheckins({ from, to: today }), [store, from, today]);
  const programQ = useAsync(() => store.getActiveProgram(), [store]);

  const checkins = React.useMemo(() => checkinsQ.data ?? [], [checkinsQ.data]);
  const todayCheckin = checkins.find((c) => c.checkinDate === today) ?? null;
  const earlier = React.useMemo(() => checkins.filter((c) => c.checkinDate < today), [checkins, today]);
  const readiness = todayCheckin ? assessReadiness(todayCheckin, earlier) : null;

  const windowStart = addDays(today, -(TREND_DAYS - 1));
  const trend = React.useMemo(
    () => readinessTrend(checkins).filter((d) => d.date >= windowStart),
    [checkins, windowStart],
  );
  const history = React.useMemo(() => {
    const sorted = [...checkins].sort((a, b) => a.checkinDate.localeCompare(b.checkinDate));
    return sorted
      .map((c, i) => ({
        checkin: c,
        readiness: assessReadiness(c, sorted.slice(Math.max(0, i - TREND_WINDOW), i)),
      }))
      .filter((r) => r.checkin.checkinDate >= windowStart)
      .reverse()
      .slice(0, 7);
  }, [checkins, windowStart]);

  // Mobility: today's soreness + today's session focus (or the next session's).
  const plan = programQ.data?.plan ?? null;
  const weekChanges = programQ.data?.weekChanges;
  const todayDay = plan ? scheduledDayFor(plan, today, weekChanges) : null;
  const next =
    plan && todayDay?.kind !== "training"
      ? nextTrainingDay(plan, parseIsoDate(addDays(today, 1)), weekChanges)
      : null;
  const focusDay = todayDay?.kind === "training" ? todayDay : (next?.day ?? null);
  const mobility = suggestMobility({ soreness: todayCheckin?.soreness, nextDayFocus: focusDay?.focus });
  const mobilityContext = focusDay
    ? `Picked for ${todayDay?.kind === "training" ? "today's" : "your next"} session, ${focusDay.title}${
        todayCheckin && todayCheckin.soreness >= 4 ? ", kept short because you're sore" : ""
      }. Do it as a warm-up or on its own.`
    : "A general routine for common tight spots. Do it as a warm-up or on its own.";

  async function save(draft: CheckinDraft) {
    const checkin: RecoveryCheckin = checkinFromDraft(draft, {
      id: todayCheckin?.id ?? newId(),
      userId: store.userId,
      checkinDate: today,
    });
    try {
      await store.saveRecoveryCheckin(checkin);
      checkinsQ.reload();
      setEditing(false);
      toast.success(todayCheckin ? "Check-in updated" : "Check-in saved");
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (err) {
      toast.error("Couldn't save your check-in", "Check your connection and try again.");
      throw err;
    }
  }

  const showForm = checkinsQ.data !== undefined && (!todayCheckin || editing);

  return (
    <>
      <PageHeader
        title="Recovery"
        eyebrow={shortDate(today)}
        description="A 30-second check-in gives you a readiness estimate and simple advice for today."
        actions={
          <>
            <Link href="/app/supplements" className={buttonVariants({ variant: "secondary" })}>
              <Pill aria-hidden="true" />
              Supplements
            </Link>
            <Link href="/app/nutrition" className={buttonVariants({ variant: "ghost" })}>
              <UtensilsCrossed aria-hidden="true" />
              Water &amp; food
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="flex flex-col gap-6 lg:col-span-3">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <CardTitle>
                  <span ref={resultRef} tabIndex={-1} className="focus:outline-none">
                    {showForm
                      ? todayCheckin
                        ? "Update today's check-in"
                        : "Today's check-in"
                      : "Today's readiness"}
                  </span>
                </CardTitle>
                <CardDescription>
                  {showForm
                    ? "Tap what fits. Defaults are neutral, so only change what's different."
                    : "Based on this morning's check-in."}
                </CardDescription>
              </div>
              {!showForm && todayCheckin ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-h-11 shrink-0"
                  onClick={() => setEditing(true)}
                >
                  <Pencil aria-hidden="true" />
                  Edit
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {checkinsQ.error && !checkinsQ.data ? (
                <div className="flex flex-col items-start gap-2 text-sm">
                  <p className="text-danger">Couldn&apos;t load your check-ins.</p>
                  <Button variant="secondary" size="sm" onClick={checkinsQ.reload}>
                    Try again
                  </Button>
                </div>
              ) : checkinsQ.data === undefined ? (
                <div className="flex flex-col gap-4" aria-busy="true">
                  <span className="sr-only">Loading check-in</span>
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ) : showForm ? (
                <CheckinForm
                  key={todayCheckin?.id ?? "new"}
                  initial={draftFrom(todayCheckin, profile.typicalSleepHours)}
                  recent={earlier}
                  editing={!!todayCheckin}
                  onSubmit={save}
                  onCancel={todayCheckin ? () => setEditing(false) : undefined}
                />
              ) : readiness && todayCheckin ? (
                <ReadinessResult readiness={readiness} painFlag={todayCheckin.painFlag} />
              ) : null}
            </CardContent>
          </Card>

          <MobilityCard suggestion={mobility} context={mobilityContext} />
        </div>

        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Readiness, last {TREND_DAYS} days</CardTitle>
              <CardDescription>
                Estimates from your check-ins. Dashed lines mark “train as planned” (70) and “reduce” (45).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {checkinsQ.data === undefined ? (
                <Skeleton className="h-56 w-full" />
              ) : trend.length < 2 ? (
                <p className="py-8 text-center text-sm text-muted">
                  Check in on a couple of days to see your trend here.
                </p>
              ) : (
                <ReadinessTrend trend={trend} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent check-ins</CardTitle>
            </CardHeader>
            <CardContent>
              {checkinsQ.data === undefined ? (
                <Skeleton className="h-32 w-full" />
              ) : history.length === 0 ? (
                <p className="text-sm text-muted">No check-ins yet. Your first one takes about 30 seconds.</p>
              ) : (
                <CheckinHistory rows={history} today={today} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Pill className="size-5 text-secondary" aria-hidden="true" />
                Supplements
              </CardTitle>
              <CardDescription>
                Tick off creatine, protein or electrolytes and read what the evidence says. Entirely optional.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/app/supplements" className={buttonVariants({ variant: "secondary", block: true })}>
                Open supplements
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

/** The readiness chart, with a switch to the same scores as a table. */
function ReadinessTrend({ trend }: { trend: { date: string; score: number }[] }) {
  const { asTable, toggle } = useChartTableToggle();
  return (
    <div className="flex min-w-0 flex-col">
      {asTable ? (
        <ChartTable
          caption={`Readiness score per day, last ${TREND_DAYS} days`}
          rows={trend}
          categoryKey="date"
          categoryLabel="Day"
          columns={[{ key: "score", label: "Readiness (0–100)" }]}
          formatCategory={shortDate}
          formatValue={(v) => String(Math.round(v))}
        />
      ) : (
        <>
          <ReadinessTrendChart data={trend} />
          <p className="sr-only">{trend.map((d) => `${shortDate(d.date)}: ${d.score}`).join("; ")}</p>
        </>
      )}
      {toggle}
    </div>
  );
}
