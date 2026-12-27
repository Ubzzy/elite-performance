"use client";

import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronRight,
  History,
  NotebookPen,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { useLiftUnits } from "@/lib/domain/use-lift-units";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat, StatGroup } from "@/components/ui/stat";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { getExercise } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import { dropSession, pendingFor } from "@/lib/training/pending-queue";
import { clearPrimedSession } from "@/lib/training/session-cache";
import { browserStorage } from "@/lib/training/use-workout-sync";
import {
  formatLoadVolume,
  formatMinutes,
  formatSetResult,
  groupByExercise,
  repsUnit,
  summarizeSession,
} from "@/lib/training/workout";
import type { SessionWithSets, UnitSystem } from "@/lib/types";

import { SessionEditor } from "./history-edit";
import { ErrorBlock, LoadingBlock } from "./page-state";

const PAGE = 20;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Local date label without locale data, e.g. "Mon, Dec 21, 2026". */
function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** /app/training/history and /app/training/history?session=<id>. */
export function HistoryView() {
  const params = useSearchParams();
  const sessionId = params.get("session");
  const edit = params.get("edit") === "1";
  return sessionId ? (
    <SessionDetail key={sessionId} sessionId={sessionId} startEditing={edit} />
  ) : (
    <SessionList />
  );
}

function SessionList() {
  const store = useStore();
  const { profile } = useDataStore();
  const units = useLiftUnits(profile?.units);
  const [limit, setLimit] = React.useState(PAGE);
  const data = useAsync(() => store.listSessions({ limit: limit + 1 }), [store, limit]);
  const sessions = data.data?.slice(0, limit) ?? [];
  const hasMore = (data.data?.length ?? 0) > limit;

  return (
    <>
      <PageHeader title="Workout history" description="Every session you've logged, newest first." />
      {data.loading && !data.data ? (
        <LoadingBlock label="Loading your workouts" rows={5} />
      ) : data.error && !data.data ? (
        <ErrorBlock title="Couldn't load your history" error={data.error} onRetry={data.reload} />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={History}
          title="No workouts yet"
          description="Finish your first session and it will show up here with its sets, volume and duration."
          action={
            <Link href="/app/training" className={buttonVariants()}>
              Go to your plan
            </Link>
          }
        />
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {sessions.map((s) => (
              <SessionRow key={s.session.id} item={s} units={units} />
            ))}
          </ul>
          {hasMore ? (
            <div className="mt-4 flex justify-center">
              <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)} loading={data.loading}>
                Show more
              </Button>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

function SessionRow({ item, units }: { item: SessionWithSets; units: UnitSystem }) {
  const { session, sets } = item;
  const summary = summarizeSession(session, sets);
  const inProgress = !session.completedAt;
  const href = inProgress
    ? `/app/training/workout?session=${encodeURIComponent(session.id)}`
    : `/app/training/history?session=${encodeURIComponent(session.id)}`;
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-16 items-center gap-4 rounded-xl border border-transparent bg-surface px-4 py-3 transition-colors hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">{session.title}</span>
            {inProgress ? (
              <Badge variant="warning">
                <RotateCcw aria-hidden="true" />
                In progress
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted">{formatDate(session.startedAt)}</p>
        </div>
        <dl className="tabular hidden shrink-0 grid-cols-3 gap-6 text-right text-sm sm:grid">
          <div>
            <dt className="text-xs text-subtle">Duration</dt>
            <dd className="font-medium">
              {summary.durationMinutes !== null ? formatMinutes(summary.durationMinutes) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-subtle">Sets</dt>
            <dd className="font-medium">{summary.completedSets}</dd>
          </div>
          <div>
            <dt className="text-xs text-subtle">Volume</dt>
            <dd className="font-medium">{formatLoadVolume(summary.volumeKg, units)}</dd>
          </div>
        </dl>
        <p className="tabular text-right text-xs text-muted sm:hidden">
          {summary.completedSets} {summary.completedSets === 1 ? "set" : "sets"}
          <br />
          {formatLoadVolume(summary.volumeKg, units)}
        </p>
        <ChevronRight className="size-5 shrink-0 text-subtle" aria-hidden="true" />
      </Link>
    </li>
  );
}

function SessionDetail({ sessionId, startEditing }: { sessionId: string; startEditing: boolean }) {
  const store = useStore();
  const { profile } = useDataStore();
  const units = useLiftUnits(profile?.units);
  const toast = useToast();
  const router = useRouter();
  const data = useAsync(() => store.getSession(sessionId), [store, sessionId]);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [editing, setEditing] = React.useState(startEditing);
  const [syncing, setSyncing] = React.useState(false);

  // Unsynced logger writes for this workout would overwrite edits made here.
  React.useEffect(() => {
    const t = setTimeout(
      () => setSyncing(pendingFor(browserStorage(), store.userId, sessionId).length > 0),
      0,
    );
    return () => clearTimeout(t);
  }, [store.userId, sessionId, data.data]);

  async function remove() {
    setDeleting(true);
    try {
      await store.deleteSession(sessionId);
      dropSession(browserStorage(), store.userId, sessionId);
      clearPrimedSession(sessionId);
      toast.success("Workout deleted");
      router.push("/app/training/history");
    } catch (err) {
      toast.error("Couldn't delete the workout", err instanceof Error ? err.message : undefined);
      setDeleting(false);
    }
  }

  const back = (
    <Link
      href="/app/training/history"
      className={buttonVariants({ variant: "ghost", size: "sm", className: "mb-3 -ml-2" })}
    >
      <ArrowLeft aria-hidden="true" />
      All workouts
    </Link>
  );

  if (data.loading && !data.data)
    return (
      <>
        {back}
        <LoadingBlock label="Loading workout" rows={4} />
      </>
    );
  if (data.error)
    return (
      <>
        {back}
        <ErrorBlock title="Couldn't load this workout" error={data.error} onRetry={data.reload} />
      </>
    );
  if (!data.data)
    return (
      <>
        {back}
        <EmptyState icon={History} title="Workout not found" description="It may have been deleted." />
      </>
    );

  const { session, sets } = data.data;
  if (editing && session.completedAt && !syncing) {
    return (
      <>
        {back}
        <PageHeader
          eyebrow={`${formatDate(session.startedAt)} · ${formatTime(session.startedAt)}`}
          title={session.title}
          description="Correct anything that was logged wrong. Saving updates your volume and records."
        />
        <SessionEditor
          original={data.data}
          units={units}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            data.reload();
          }}
        />
      </>
    );
  }
  const summary = summarizeSession(session, sets);
  const exerciseNotes = session.exerciseNotes ?? {};
  const groups = groupByExercise(sets.filter((s) => s.completed));
  const skipped = sets.filter((s) => !s.completed).length;

  return (
    <>
      {back}
      <PageHeader
        eyebrow={`${formatDate(session.startedAt)} · ${formatTime(session.startedAt)}`}
        title={session.title}
        description={session.completedAt ? undefined : "This workout isn't finished yet."}
        actions={
          <>
            {!session.completedAt ? (
              <Link
                href={`/app/training/workout?session=${encodeURIComponent(session.id)}`}
                className={buttonVariants()}
              >
                <RotateCcw aria-hidden="true" />
                Resume
              </Link>
            ) : null}
            {session.completedAt ? (
              <Button
                variant="secondary"
                onClick={() => setEditing(true)}
                disabled={syncing}
                title={syncing ? "Some changes are still syncing" : undefined}
              >
                <Pencil aria-hidden="true" />
                Edit
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setConfirmOpen(true)}>
              <Trash2 aria-hidden="true" />
              Delete
            </Button>
          </>
        }
      />

      {syncing && session.completedAt ? (
        <p
          role="status"
          className="mb-4 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm"
        >
          Some changes to this workout are still syncing from this device. Editing opens once they&apos;re
          saved.
        </p>
      ) : null}
      <Card className="mb-5">
        <CardContent className="pt-5">
          <StatGroup>
            <Stat
              label="Duration"
              value={summary.durationMinutes !== null ? formatMinutes(summary.durationMinutes) : "—"}
            />
            <Stat
              label="Sets completed"
              value={summary.completedSets}
              hint={`${summary.workingSets} working`}
            />
            <Stat label="Volume" value={formatLoadVolume(summary.volumeKg, units)} hint="working sets only" />
          </StatGroup>
        </CardContent>
      </Card>

      {session.notes ? (
        <Card className="mb-5">
          <CardContent className="pt-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <NotebookPen className="size-4 text-muted" aria-hidden="true" />
              Session note
            </h2>
            <p className="mt-1 whitespace-pre-line text-sm text-muted">{session.notes}</p>
          </CardContent>
        </Card>
      ) : null}

      {groups.length === 0 ? (
        <EmptyState
          icon={History}
          title="No completed sets"
          description="Nothing was checked off in this workout."
          compact
        />
      ) : (
        <ol className="flex flex-col gap-3">
          {groups.map((g) => {
            const ex = getExercise(g.exerciseId);
            const original = g.substitutedFrom ? getExercise(g.substitutedFrom) : undefined;
            const unit = repsUnit(ex);
            let n = 0;
            return (
              <li key={g.order}>
                <Card>
                  <CardContent className="pt-5">
                    <h2 className="font-semibold">{ex?.name ?? g.exerciseId}</h2>
                    {original ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-secondary">
                        <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                        Swapped from {original.name}
                      </p>
                    ) : null}
                    <table className="mt-3 w-full text-sm">
                      <caption className="sr-only">Sets for {ex?.name ?? g.exerciseId}</caption>
                      <thead>
                        <tr className="text-left text-xs text-subtle">
                          <th scope="col" className="w-14 pb-1 font-medium">
                            Set
                          </th>
                          <th scope="col" className="pb-1 font-medium">
                            Result
                          </th>
                          <th scope="col" className="pb-1 text-right font-medium">
                            RIR
                          </th>
                        </tr>
                      </thead>
                      <tbody className="tabular">
                        {g.sets.map((s) => (
                          <tr key={s.id} className="border-t border-border">
                            <td className="py-2 text-muted">{s.isWarmup ? "W" : ++n}</td>
                            <td className="py-2 font-medium">{formatSetResult(s, units, unit)}</td>
                            <td className="py-2 text-right text-muted">
                              {s.rir === null ? "—" : s.rir >= 4 ? "4+" : s.rir}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {exerciseNotes[g.exerciseId] ? (
                      <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
                        <NotebookPen className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        <span className="whitespace-pre-line">
                          <span className="sr-only">Note: </span>
                          {exerciseNotes[g.exerciseId]}
                        </span>
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ol>
      )}
      {skipped > 0 ? (
        <p className="mt-3 text-xs text-subtle">
          {skipped} planned {skipped === 1 ? "set was" : "sets were"} not completed and{" "}
          {skipped === 1 ? "isn't" : "aren't"} shown.
        </p>
      ) : null}

      <Dialog
        open={confirmOpen}
        onOpenChange={(o) => !deleting && setConfirmOpen(o)}
        title="Delete this workout?"
        description="Its sets are removed from your history, volume and personal records. This can't be undone."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} loading={deleting}>
              Delete workout
            </Button>
          </>
        }
      />
    </>
  );
}
