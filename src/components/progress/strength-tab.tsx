"use client";

import { Dumbbell, TrendingUp, TriangleAlert } from "lucide-react";
import * as React from "react";

import { useLiftUnits } from "@/lib/domain/use-lift-units";
import { shortDate } from "@/components/charts/theme";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { Stat } from "@/components/ui/stat";
import { sessionLocalDate } from "@/lib/domain/coach/context";
import { frequentExercises, recentPersonalRecords, sessionBest } from "@/lib/domain/coach/insights";
import {
  detectPlateau,
  estimate1RM,
  findPersonalRecords,
  getExercise,
  amountRecordLabel,
  measureInfo,
  measureOf,
  recordAmount,
  workingSets,
} from "@/lib/domain/training";
import { formatWeight, fromKg, unitLabels } from "@/lib/domain/units";
import type { Profile, SessionWithSets } from "@/lib/types";

import { NotEnoughData, TrendChart } from "./charts";
import { RANGE_LABEL, inRange, type ResolvedRange } from "./range";
import { Panel, StatCard } from "./shared";

export interface StrengthTabProps {
  profile: Profile;
  range: ResolvedRange;
  today: string;
  sessions: SessionWithSets[];
}

const nameOf = (id: string) => getExercise(id)?.name ?? id;

export function StrengthTab({ profile, range, sessions }: StrengthTabProps) {
  const units = useLiftUnits(profile.units);
  const options = React.useMemo(() => frequentExercises(sessions, 1), [sessions]);
  const defaultId = React.useMemo(
    () =>
      options.find(
        (id) =>
          getExercise(id)?.kind === "compound" &&
          sessions.some((s) => workingSets(s.sets, id).some((x) => (x.weightKg ?? 0) > 0)),
      ) ?? options[0],
    [options, sessions],
  );
  const [picked, setPicked] = React.useState<string | null>(null);
  const exerciseId = picked && options.includes(picked) ? picked : defaultId;

  if (!exerciseId) {
    return (
      <EmptyState
        icon={Dumbbell}
        title="No lifts logged yet"
        description="Complete a workout and your estimated 1RMs, best sets and personal records appear here."
      />
    );
  }

  const exercise = getExercise(exerciseId);
  const history = sessions.filter((s) => workingSets(s.sets, exerciseId).length > 0);
  const inR = history
    .filter((s) => inRange(sessionLocalDate(s), range))
    .sort((a, b) => a.session.startedAt.localeCompare(b.session.startedAt));
  const points = inR
    .map((s) => ({ s, best: sessionBest(s, exerciseId) }))
    .filter(
      (p): p is { s: SessionWithSets; best: NonNullable<ReturnType<typeof sessionBest>> } => p.best !== null,
    );
  const byReps = points.length > 0 && points.every((p) => p.best.kind === "reps");
  const chartData = points.map((p) => ({
    date: sessionLocalDate(p.s),
    value: byReps ? p.best.value : fromKg(p.best.value, units),
    detail: byReps ? `${p.best.reps} reps` : `${formatWeight(p.best.weightKg, units)} × ${p.best.reps}`,
  }));
  const plateau = exercise ? detectPlateau(history, exercise) : null;
  const wl = unitLabels(units).weight;

  const bestSets = inR
    .flatMap((s) =>
      workingSets(s.sets, exerciseId).map((x) => ({
        id: x.id,
        date: sessionLocalDate(s),
        weightKg: x.weightKg,
        reps: x.reps ?? 0,
        e1rm: x.weightKg && x.weightKg > 0 ? estimate1RM(x.weightKg, x.reps ?? 0) : null,
      })),
    )
    .sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0) || b.reps - a.reps || b.date.localeCompare(a.date))
    // One row per day: the best set of each session, not three identical sets.
    .filter((b, i, all) => all.findIndex((x) => x.date === b.date) === i)
    .slice(0, 5);

  const prs = findPersonalRecords(history).filter((r) => r.exerciseId === exerciseId);
  const prOf = (kind: "e1rm" | "weight" | "reps_at_weight") => prs.find((r) => r.kind === kind);
  const newBests = recentPersonalRecords(sessions, range.from, range.to).slice(0, 8);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:w-80">
          <label htmlFor="strength-exercise" className="mb-1.5 block text-sm font-medium">
            Exercise
          </label>
          <Select
            id="strength-exercise"
            value={exerciseId}
            onChange={(e) => setPicked(e.target.value)}
            options={options.map((id) => ({ value: id, label: nameOf(id) }))}
          />
        </div>
        {plateau && plateau.sessionsCompared >= 3 ? (
          plateau.plateau ? (
            <Badge variant="warning" className="w-fit">
              <TriangleAlert aria-hidden="true" />
              Possible plateau
            </Badge>
          ) : (
            <Badge variant="success" className="w-fit">
              <TrendingUp aria-hidden="true" />
              Progressing
            </Badge>
          )
        ) : null}
      </div>
      {plateau && plateau.sessionsCompared >= 3 ? (
        <p className="-mt-1 text-sm text-muted">{plateau.reason}</p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 sm:gap-4">
        {byReps || !prOf("e1rm") ? (
          <StatCard>
            <Stat
              label={byReps ? amountRecordLabel(exerciseId) : "Best reps"}
              value={prOf("reps_at_weight") ? recordAmount(exerciseId, prOf("reps_at_weight")!.value) : "—"}
              hint={prOf("reps_at_weight") ? shortDate(prOf("reps_at_weight")!.achievedOn) : undefined}
            />
          </StatCard>
        ) : (
          <>
            <StatCard>
              <Stat
                label="Est. 1RM PR"
                value={formatWeight(prOf("e1rm")!.value, units)}
                hint={`${formatWeight(prOf("e1rm")!.weightKg, units)} × ${prOf("e1rm")!.reps} · ${shortDate(prOf("e1rm")!.achievedOn)}`}
              />
            </StatCard>
            <StatCard>
              <Stat
                label="Heaviest set"
                value={formatWeight(prOf("weight")!.value, units)}
                hint={`× ${prOf("weight")!.reps} · ${shortDate(prOf("weight")!.achievedOn)}`}
              />
            </StatCard>
          </>
        )}
        <StatCard className={byReps || !prOf("e1rm") ? "lg:col-span-2" : undefined}>
          <Stat
            label="Sessions"
            value={history.length}
            hint={`${inR.length} in ${RANGE_LABEL[range.key].toLowerCase()}`}
          />
        </StatCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Panel
          className="lg:col-span-3"
          title={
            byReps ? `${amountRecordLabel(exerciseId)} per session` : `Estimated 1RM per session (${wl})`
          }
          description={
            byReps
              ? `${amountRecordLabel(exerciseId)} in a working set${measureOf(getExercise(exerciseId)) === "reps" ? "" : ` (${measureInfo(getExercise(exerciseId)).word})`}.`
              : "Epley estimate from your best working set each session. An estimate, not a tested max."
          }
        >
          {chartData.length > 1 ? (
            <TrendChart
              data={chartData}
              xKey="date"
              series={{ key: "value", label: byReps ? "Best reps" : "Est. 1RM" }}
              axisTitle={byReps ? "reps" : `${wl}, estimated 1RM`}
              valueFormatter={(v) => (byReps ? `${Math.round(v)} reps` : `${Math.round(v * 10) / 10} ${wl}`)}
              footer={(row) => `Best set: ${row.detail as string}`}
              label={`${nameOf(exerciseId)}: ${byReps ? "best reps" : "estimated one-rep max"} over ${chartData.length} sessions`}
              height={250}
            />
          ) : (
            <NotEnoughData
              need={
                chartData.length === 1
                  ? `One session in this range (${shortDate(chartData[0].date)}: ${chartData[0].detail}). Log ${nameOf(exerciseId)} in 2+ sessions to see a trend.`
                  : `No sessions with ${nameOf(exerciseId)} in the last ${RANGE_LABEL[range.key].toLowerCase()}. Log it in 2+ sessions, or pick a longer range.`
              }
              height={220}
            />
          )}
        </Panel>
        <Panel
          className="lg:col-span-2"
          title="Best sets"
          description={`Top working sets, ${RANGE_LABEL[range.key].toLowerCase()}.`}
        >
          {bestSets.length > 0 ? (
            <table className="w-full text-sm">
              <caption className="sr-only">Best sets for {nameOf(exerciseId)}</caption>
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="py-2 font-medium">
                    Date
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Set
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Est. 1RM
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {bestSets.map((b) => (
                  <tr key={b.id}>
                    <td className="tabular py-2 text-muted">{shortDate(b.date)}</td>
                    <td className="tabular py-2 text-foreground">
                      {b.weightKg && b.weightKg > 0
                        ? `${formatWeight(b.weightKg, units)} × ${b.reps}`
                        : `${b.reps} reps`}
                    </td>
                    <td className="tabular py-2 text-right text-foreground">
                      {b.e1rm ? formatWeight(b.e1rm, units) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted">No sets in this range.</p>
          )}
        </Panel>
      </div>

      <Panel
        title="New personal bests"
        description={`Across all exercises, ${RANGE_LABEL[range.key].toLowerCase()}. Only results that beat an earlier session count.`}
      >
        {newBests.length > 0 ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {newBests.map((r) => {
              const e1 = r.record.kind === "e1rm";
              return (
                <li
                  key={`${r.record.exerciseId}-${r.record.kind}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-transparent bg-surface-2/50 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setPicked(r.record.exerciseId)}
                      className="truncate text-left text-sm font-medium text-foreground hover:text-accent-ink"
                    >
                      {nameOf(r.record.exerciseId)}
                    </button>
                    <p className="text-xs text-muted">
                      {e1
                        ? `${formatWeight(r.record.weightKg, units)} × ${r.record.reps}`
                        : `${r.record.reps} reps`}{" "}
                      · {shortDate(r.record.achievedOn)}
                    </p>
                  </div>
                  <span className="tabular shrink-0 text-sm font-semibold text-success">
                    +{e1 ? formatWeight(r.record.value - r.previous, units) : r.record.value - r.previous}
                    <span className="sr-only">{e1 ? " estimated 1RM" : " reps"}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">No new bests in this range yet.</p>
        )}
      </Panel>
    </div>
  );
}
