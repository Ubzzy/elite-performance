"use client";

import { ChevronLeft, CloudOff, Flag, Loader2, MoreHorizontal, Plus, Timer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { ExercisePickerDialog, type PickerTarget } from "@/components/plan-editor/exercise-picker-dialog";
import { useLiftUnits } from "@/lib/domain/use-lift-units";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { newId, nowIso } from "@/lib/data/store";
import { getExercise, suggestNext } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import {
  SESSION_NOTE_MAX,
  clampNote,
  cleanSessionNote,
  previousNote,
  withExerciseNote,
} from "@/lib/training/history-edits";
import { defaultPrescription } from "@/lib/training/plan-edits";
import { bestsFromHistory, bestsSummary, liveRecords } from "@/lib/training/live-pr";
import { dropSession, mergePending, pendingFor } from "@/lib/training/pending-queue";
import { clearPrimedSession, takePrimedSession } from "@/lib/training/session-cache";
import { useNow } from "@/lib/training/use-now";
import { useRestTimer } from "@/lib/training/use-rest-timer";
import { EDIT_DEBOUNCE_MS, browserStorage, useWorkoutSync } from "@/lib/training/use-workout-sync";
import {
  appendSet,
  carryForward,
  formatClock,
  historyExcluding,
  newPersonalRecords,
  nextIncompleteSet,
  planForSlots,
  prefillSets,
  prefillValues,
  previousSets,
  renumber,
  summarizeSession,
  swapRemainingSets,
  tracksEffort,
} from "@/lib/training/workout";
import type {
  Exercise,
  PersonalRecord,
  PlannedExercise,
  Program,
  SessionWithSets,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types";
import { cn } from "@/lib/utils";

import { ExerciseCard } from "./exercise-card";
import { ErrorBlock, LoadingBlock, PainNote } from "./page-state";
import { RestTimerBar } from "./rest-timer-bar";
import { liveRecordText } from "./set-row";
import { SwapDialog, type SwapTarget } from "./swap-dialog";
import { WorkoutSummary } from "./workout-summary";

interface Loaded {
  session: WorkoutSession;
  sets: WorkoutSet[];
  program: Program | null;
  histories: Record<string, SessionWithSets[]>;
}

/** Loads a session (server copy + unsynced local edits) and renders the logger. */
export function WorkoutLogger({ sessionId }: { sessionId: string }) {
  const store = useStore();
  const data = useAsync(async (): Promise<Loaded | null> => {
    const primed = takePrimedSession(sessionId);
    let server: SessionWithSets | null = primed;
    let serverError: unknown = null;
    if (!primed) {
      try {
        server = await store.getSession(sessionId);
      } catch (err) {
        serverError = err;
      }
    }
    const merged = mergePending(server, pendingFor(browserStorage(), store.userId, sessionId));
    if (!merged) {
      if (serverError) throw serverError;
      return null;
    }
    const program = await store.getActiveProgram().catch(() => null);
    return { ...merged, program, histories: primed?.histories ?? {} };
  }, [store, sessionId]);

  if (data.loading && !data.data) return <LoadingBlock label="Opening your workout" rows={4} />;
  if (data.error)
    return <ErrorBlock title="Couldn't open this workout" error={data.error} onRetry={data.reload} />;
  if (!data.data)
    return (
      <EmptyState
        icon={Flag}
        title="Workout not found"
        description="It may have been deleted, or it belongs to another account."
        action={
          <Link href="/app/training" className={buttonVariants()}>
            Back to plan
          </Link>
        }
      />
    );
  return <LoggerInner key={sessionId} initial={data.data} />;
}

function plannedFor(program: Program | null, session: WorkoutSession): PlannedExercise[] | null {
  if (!program || !session.dayKey || program.id !== session.programId) return null;
  return program.plan.days.find((d) => d.key === session.dayKey)?.exercises ?? null;
}

/** Stand-in target when the plan that created a session is no longer active. */
function fallbackPlanned(exerciseId: string, sets: WorkoutSet[]): PlannedExercise {
  const reps = sets.filter((s) => !s.isWarmup && s.reps !== null).map((s) => s.reps as number);
  return {
    exerciseId,
    sets: Math.max(1, sets.filter((s) => !s.isWarmup).length),
    repMin: reps.length ? Math.min(...reps) : 8,
    repMax: reps.length ? Math.max(...reps) : 12,
    targetRir: 2,
    restSeconds: 90,
  };
}

/**
 * Starting sets, reps and rest for an exercise added during a workout: three
 * working sets in a range that suits its kind, prefilled from last time.
 */
function addedPrescription(ex: Exercise): PlannedExercise {
  // Same starting point as adding it in the plan editor, so holds, minutes and
  // metres each get a sensible amount.
  return defaultPrescription(ex);
}

interface Slot {
  order: number;
  exerciseId: string;
  originalId: string;
  substitutedFrom: string | null;
  planned: PlannedExercise | null;
  effective: PlannedExercise;
  sets: WorkoutSet[];
}

function LoggerInner({ initial }: { initial: Loaded }) {
  const store = useStore();
  const { profile } = useDataStore();
  const units = useLiftUnits(profile?.units);
  const toast = useToast();
  const router = useRouter();
  const sync = useWorkoutSync(store);
  const timer = useRestTimer();
  const now = useNow(1000);

  const [session, setSession] = React.useState(initial.session);
  const sessionRef = React.useRef(initial.session);
  const [finishNote, setFinishNote] = React.useState(initial.session.notes ?? "");
  /** Exercise notes typed but not yet handed to the save queue (debounced). */
  const noteTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [notePending, setNotePending] = React.useState(false);
  const syncRef = React.useRef(sync);
  const [sets, setSets] = React.useState(initial.sets);
  const setsRef = React.useRef(initial.sets);
  const touched = React.useRef(new Set<string>());
  const [histories, setHistories] = React.useState<Record<string, SessionWithSets[]>>(() => {
    const out: Record<string, SessionWithSets[]> = {};
    for (const [id, h] of Object.entries(initial.histories))
      out[id] = historyExcluding(h, initial.session.id, initial.session.startedAt);
    return out;
  });
  const requested = React.useRef(new Set(Object.keys(initial.histories)));
  const [swapTarget, setSwapTarget] = React.useState<SwapTarget | null>(null);
  const [finishOpen, setFinishOpen] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const [discardOpen, setDiscardOpen] = React.useState(false);
  const [busy, setBusy] = React.useState<"finish" | "discard" | null>(null);
  const [justFinished, setJustFinished] = React.useState(false);
  const [prs, setPrs] = React.useState<PersonalRecord[] | undefined>(undefined);
  const prRequested = React.useRef(false);
  /** Exercises that already got a "new best" toast this session (one toast per exercise). */
  const prToasted = React.useRef(new Set<string>());
  /** Set to bring into view after the next render (the next set to do). */
  const scrollTarget = React.useRef<string | null>(null);
  const barRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    syncRef.current = sync;
  }, [sync]);

  /** Session as stored: notes trimmed, empty notes dropped. */
  const storedSession = React.useCallback(
    (s: WorkoutSession): WorkoutSession => ({
      ...s,
      exerciseNotes: Object.entries(s.exerciseNotes ?? {}).reduce<Record<string, string>>(
        (acc, [id, text]) => withExerciseNote(acc, id, text),
        {},
      ),
    }),
    [],
  );

  /** Hands any debounced note to the save queue now (synchronous enqueue). */
  const flushNotes = React.useCallback(() => {
    if (!noteTimer.current) return;
    clearTimeout(noteTimer.current);
    noteTimer.current = null;
    setNotePending(false);
    void syncRef.current.saveSession(storedSession(sessionRef.current));
  }, [storedSession]);

  // Leaving the logger (in-app navigation) keeps the session; just make sure
  // a note that was still being typed is queued.
  React.useEffect(() => () => flushNotes(), [flushNotes]);

  // Warn before closing or reloading the tab only while something hasn't
  // reached the server yet (the pending-writes queue isn't empty). In-app
  // navigation is never blocked: the workout is saved and can be resumed.
  React.useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      flushNotes();
      if (pendingFor(browserStorage(), store.userId).length === 0) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [flushNotes, store.userId]);

  const onNoteChange = (exerciseId: string, text: string) => {
    const next: WorkoutSession = {
      ...sessionRef.current,
      exerciseNotes: { ...(sessionRef.current.exerciseNotes ?? {}), [exerciseId]: clampNote(text) },
    };
    sessionRef.current = next;
    setSession(next);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    setNotePending(true);
    noteTimer.current = setTimeout(() => {
      noteTimer.current = null;
      setNotePending(false);
      void syncRef.current.saveSession(storedSession(sessionRef.current));
    }, EDIT_DEBOUNCE_MS);
  };

  const noteStatus = notePending
    ? "Saving…"
    : sync.statusOf(session.id) === "pending"
      ? "Saving…"
      : sync.statusOf(session.id) === "failed" || !sync.online
        ? "Saved on this device"
        : sync.statusOf(session.id) === "saved"
          ? "Saved"
          : undefined;

  const planned = React.useMemo(() => plannedFor(initial.program, initial.session), [initial]);

  // ---- derived -------------------------------------------------------------
  const slots: Slot[] = React.useMemo(() => {
    const orders = new Set<number>(sets.map((s) => s.exerciseOrder));
    planned?.forEach((_, i) => orders.add(i));
    const raw = [...orders]
      .sort((a, b) => a - b)
      .map((order) => {
        const own = sets.filter((s) => s.exerciseOrder === order).sort((a, b) => a.setNumber - b.setNumber);
        const substitutedFrom = own.find((s) => s.substitutedFrom)?.substitutedFrom ?? null;
        return { order, own, substitutedFrom };
      });
    // A slot holding the rest of a swapped exercise shares the plan entry of the slot before it.
    const plan = planForSlots(raw, planned, (p) => p.exerciseId);
    return raw
      .map(({ order, own, substitutedFrom }) => {
        const pe = plan.get(order) ?? null;
        const exerciseId = own[0]?.exerciseId ?? pe?.exerciseId ?? "";
        const originalId = substitutedFrom ?? pe?.exerciseId ?? exerciseId;
        const effective = pe ? { ...pe, exerciseId } : fallbackPlanned(exerciseId, own);
        return { order, exerciseId, originalId, substitutedFrom, planned: pe, effective, sets: own };
      })
      .filter((s) => s.exerciseId !== "");
  }, [sets, planned]);

  // A slot past the end of the plan was added during this workout.
  const isAdded = (slot: Slot) => planned !== null && slot.planned === null;

  const exerciseIds = React.useMemo(
    () => [...new Set(slots.map((s) => s.exerciseId))].sort().join("|"),
    [slots],
  );

  React.useEffect(() => {
    for (const id of exerciseIds.split("|").filter(Boolean)) {
      if (requested.current.has(id)) continue;
      requested.current.add(id);
      store
        .listExerciseHistory(id, 100)
        .then((h) => historyExcluding(h, session.id, session.startedAt))
        .catch(() => [] as SessionWithSets[])
        .then((h) => setHistories((prev) => ({ ...prev, [id]: h })));
    }
  }, [exerciseIds, store, session.id, session.startedAt]);

  const suggestions = React.useMemo(() => {
    const out = new Map<number, ReturnType<typeof suggestNext> | null>();
    for (const slot of slots) {
      const ex = getExercise(slot.exerciseId);
      const h = histories[slot.exerciseId];
      out.set(slot.order, ex && h && tracksEffort(ex) ? suggestNext(slot.effective, h, ex, units) : null);
    }
    return out;
  }, [slots, histories, units]);

  const records = React.useMemo(() => liveRecords(sets, histories), [sets, histories]);
  // Standing best per exercise from earlier sessions (this one excluded).
  const bests = React.useMemo(() => {
    const out = new Map<string, string | null>();
    for (const slot of slots) {
      const h = histories[slot.exerciseId];
      if (!h || out.has(slot.exerciseId)) continue;
      const earlier = h.filter((x) => x.session.id !== session.id);
      out.set(slot.exerciseId, bestsSummary(bestsFromHistory(earlier, slot.exerciseId), units));
    }
    return out;
  }, [slots, histories, session.id, units]);
  const nextSet = React.useMemo(() => nextIncompleteSet(sets), [sets]);

  // After completing a set, bring the next one into view if it isn't already
  // comfortably visible (below the sticky bar, above the rest timer).
  React.useEffect(() => {
    const id = scrollTarget.current;
    if (!id) return;
    scrollTarget.current = null;
    const el = document.getElementById(`set-${id}`);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const top = (barRef.current?.getBoundingClientRect().bottom ?? 0) + 8;
    const bottom = window.innerHeight - 190; // rest timer + tab bar
    if (rect.top >= top && rect.bottom <= bottom) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }, [sets]);

  const totalSets = sets.length;
  const doneSets = sets.filter((s) => s.completed).length;
  const elapsed = now > 0 ? (now - Date.parse(session.startedAt)) / 1000 : 0;
  const finished = session.completedAt !== null;

  // ---- writes ----------------------------------------------------------------
  const commit = React.useCallback(
    (next: WorkoutSet[], changed: WorkoutSet[], immediate: boolean) => {
      setsRef.current = next;
      setSets(next);
      sync.saveSets(changed, { immediate });
    },
    [sync],
  );

  const replaceSets = (changed: WorkoutSet[]): WorkoutSet[] => {
    const byId = new Map(changed.map((s) => [s.id, s]));
    return setsRef.current.map((s) => byId.get(s.id) ?? s);
  };

  const onChangeSet = (set: WorkoutSet, patch: Partial<WorkoutSet>) => {
    const current = setsRef.current.find((s) => s.id === set.id);
    if (!current) return;
    if ("weightKg" in patch || "reps" in patch) touched.current.add(set.id);
    const updated = { ...current, ...patch, updatedAt: nowIso() };
    commit(replaceSets([updated]), [updated], false);
  };

  const nextUpLabel = (after: WorkoutSet[]): string | undefined => {
    const nextSet = nextIncompleteSet(after);
    if (!nextSet) return undefined;
    const name = getExercise(nextSet.exerciseId)?.name ?? "next exercise";
    return `${name}, set ${nextSet.setNumber}`;
  };

  const onToggleComplete = (set: WorkoutSet) => {
    const current = setsRef.current.find((s) => s.id === set.id);
    if (!current) return;
    const updated = { ...current, completed: !current.completed, updatedAt: nowIso() };
    if (!updated.completed) {
      commit(replaceSets([updated]), [updated], true);
      return;
    }
    const afterComplete = replaceSets([updated]);
    const carried = carryForward(afterComplete, updated, touched.current).map((s) => ({
      ...s,
      updatedAt: updated.updatedAt,
    }));
    const next = carried.length
      ? afterComplete.map((s) => carried.find((c) => c.id === s.id) ?? s)
      : afterComplete;
    commit(next, [updated, ...carried], true);
    const upNext = nextIncompleteSet(next);
    scrollTarget.current = upNext?.id ?? null;
    const record = liveRecords(next, histories).get(updated.id);
    if (record && !prToasted.current.has(updated.exerciseId)) {
      prToasted.current.add(updated.exerciseId);
      toast.toast({
        title: `New best: ${getExercise(updated.exerciseId)?.name ?? "this exercise"}`,
        description: `${liveRecordText(record, units)}. Estimates from this set, not a tested max.`,
        tone: "success",
        duration: 5000,
      });
    }
    const slot = slots.find((s) => s.order === updated.exerciseOrder);
    const rest = slot?.effective.restSeconds ?? 90;
    const label = nextUpLabel(next);
    if (label && rest > 0 && !updated.isWarmup) timer.start(rest, label);
    else if (!label) timer.skip();
  };

  const onRemoveSet = (set: WorkoutSet) => {
    const removed = setsRef.current.find((s) => s.id === set.id);
    if (!removed) return;
    const others = setsRef.current.filter((s) => s.id !== set.id);
    const renumbered = renumber(others.filter((s) => s.exerciseOrder === removed.exerciseOrder));
    const changed = renumbered
      .filter((s) => s.setNumber !== others.find((o) => o.id === s.id)?.setNumber)
      .map((s) => ({ ...s, updatedAt: nowIso() }));
    const next = others.map((s) => changed.find((c) => c.id === s.id) ?? s);
    setsRef.current = next;
    setSets(next);
    sync.deleteSet(removed);
    if (changed.length) sync.saveSets(changed, { immediate: true });
    toast.toast({
      title: "Set removed",
      tone: "info",
      duration: 6000,
      action: {
        label: "Undo",
        onClick: () => {
          if (setsRef.current.some((s) => s.id === removed.id)) return;
          const group = setsRef.current.filter((s) => s.exerciseOrder === removed.exerciseOrder);
          const restored = renumber([...group, { ...removed, setNumber: removed.setNumber - 0.5 }]).map(
            (s) => ({ ...s, updatedAt: nowIso() }),
          );
          const rest = setsRef.current.filter((s) => s.exerciseOrder !== removed.exerciseOrder);
          commit([...rest, ...restored], restored, true);
        },
      },
    });
  };

  const onAddSet = (order: number) => {
    const slot = slots.find((s) => s.order === order);
    if (!slot) return;
    const ex = getExercise(slot.exerciseId);
    const values = prefillValues(slot.effective, ex, suggestions.get(order) ?? null);
    const template: Omit<WorkoutSet, "id" | "setNumber" | "updatedAt"> = {
      sessionId: session.id,
      userId: store.userId,
      exerciseId: slot.exerciseId,
      exerciseOrder: order,
      weightKg: values.weightKg,
      reps: values.reps,
      rir: values.rir,
      completed: false,
      isWarmup: false,
      substitutedFrom: slot.substitutedFrom,
    };
    const added = appendSet(slot.sets, template, {
      sessionId: session.id,
      userId: store.userId,
      nowIso: nowIso(),
      newId,
    });
    commit([...setsRef.current, added], [added], true);
  };

  const onSwap = async (target: SwapTarget, newExerciseId: string) => {
    const ex = getExercise(newExerciseId);
    if (!ex) return;
    let history = histories[newExerciseId];
    if (!history) {
      history = await store
        .listExerciseHistory(newExerciseId, 100)
        .then((h) => historyExcluding(h, session.id, session.startedAt))
        .catch(() => [] as SessionWithSets[]);
      requested.current.add(newExerciseId);
      const loaded = history;
      setHistories((prev) => ({ ...prev, [newExerciseId]: loaded }));
    }
    const slot = slots.find((s) => s.order === target.order);
    if (!slot) return;
    const effective = { ...slot.effective, exerciseId: newExerciseId };
    const suggestion = tracksEffort(ex) ? suggestNext(effective, history, ex, units) : null;
    const values = prefillValues(effective, ex, suggestion);
    const logged = slot.sets.some((s) => s.completed);
    const idx = slots.indexOf(slot);
    const continuation = idx > 0 && slot.planned !== null && slots[idx - 1]!.planned === slot.planned;
    const changed = swapRemainingSets(
      setsRef.current,
      target.order,
      newExerciseId,
      target.originalId,
      values,
      nowIso(),
      continuation,
    );
    if (changed.length === 0) return;
    for (const s of changed) if (s.exerciseId === newExerciseId) touched.current.delete(s.id);
    commit(replaceSets(changed), changed, true);
    setSwapTarget(null);
    const left = changed.filter((s) => s.exerciseId === newExerciseId).length;
    toast.success(
      logged
        ? `Swapped the ${left === 1 ? "last set" : `last ${left} sets`} to ${ex.name}`
        : `Swapped to ${ex.name}`,
      logged ? "Sets you already logged stay where they were." : undefined,
    );
  };

  // ---- adding and removing exercises (this workout only) ------------------------
  // One stable target while the picker is open: a new object each render (the
  // clock ticks every second) would make the picker clear what's typed.
  const inWorkoutIds = slots.map((x) => x.exerciseId).join("|");
  const addTarget = React.useMemo<PickerTarget | null>(
    () =>
      addOpen
        ? {
            mode: "add",
            dayKey: session.dayKey ?? "",
            dayTitle: session.title,
            title: "Add an exercise",
            note: "It goes at the end of this workout only. Your plan stays the same.",
            exclude: inWorkoutIds.split("|").filter(Boolean),
          }
        : null,
    [addOpen, session.dayKey, session.title, inWorkoutIds],
  );
  const onAddExercise = async (exerciseId: string) => {
    const ex = getExercise(exerciseId);
    if (!ex) return;
    setAddOpen(false);
    let history = histories[exerciseId];
    if (!history) {
      history = await store
        .listExerciseHistory(exerciseId, 100)
        .then((h) => historyExcluding(h, session.id, session.startedAt))
        .catch(() => [] as SessionWithSets[]);
      requested.current.add(exerciseId);
      const loaded = history;
      setHistories((prev) => ({ ...prev, [exerciseId]: loaded }));
    }
    const order =
      Math.max(-1, ...slots.map((x) => x.order), ...setsRef.current.map((x) => x.exerciseOrder)) + 1;
    const prescription = addedPrescription(ex);
    const suggestion = tracksEffort(ex) ? suggestNext(prescription, history, ex, units) : null;
    const added = prefillSets(prescription, ex, suggestion, order, {
      sessionId: session.id,
      userId: store.userId,
      nowIso: nowIso(),
      newId,
    });
    commit([...setsRef.current, ...added], added, true);
    scrollTarget.current = added[0]?.id ?? null;
    toast.success(`Added ${ex.name}`, "It's in this workout only. Your plan stays the same.");
  };

  const onRemoveExercise = (order: number) => {
    const removed = setsRef.current.filter((s) => s.exerciseOrder === order);
    if (removed.length === 0 || removed.some((s) => s.completed)) return;
    const name = getExercise(removed[0]!.exerciseId)?.name ?? "Exercise";
    const next = setsRef.current.filter((s) => s.exerciseOrder !== order);
    setsRef.current = next;
    setSets(next);
    for (const s of removed) sync.deleteSet(s);
    toast.toast({
      title: `${name} removed`,
      tone: "info",
      duration: 6000,
      action: {
        label: "Undo",
        onClick: () => {
          if (setsRef.current.some((s) => s.exerciseOrder === order)) return;
          const restored = removed.map((s) => ({ ...s, updatedAt: nowIso() }));
          commit([...setsRef.current, ...restored], restored, true);
        },
      },
    });
  };

  // ---- finishing -------------------------------------------------------------
  const computePrs = React.useCallback(
    async (s: WorkoutSession, current: WorkoutSet[]) => {
      const ids = [...new Set(current.filter((x) => x.completed && !x.isWarmup).map((x) => x.exerciseId))];
      const all = await Promise.all(
        ids.map((id) =>
          store.listExerciseHistory(id, 500).catch(() => histories[id] ?? ([] as SessionWithSets[])),
        ),
      );
      const before = historyExcluding(all.flat(), s.id, s.startedAt);
      return newPersonalRecords(before, { session: s, sets: current });
    },
    [store, histories],
  );

  React.useEffect(() => {
    if (!finished || prRequested.current) return;
    prRequested.current = true;
    // Not cancelled on dependency changes: the guard above makes this a one-shot.
    computePrs(session, setsRef.current)
      .catch(() => [] as PersonalRecord[])
      .then((found) => setPrs(found));
  }, [finished, session, computePrs]);

  async function finish() {
    setBusy("finish");
    timer.skip();
    if (noteTimer.current) {
      clearTimeout(noteTimer.current);
      noteTimer.current = null;
      setNotePending(false);
    }
    const done: WorkoutSession = {
      ...storedSession(sessionRef.current),
      notes: cleanSessionNote(finishNote),
      completedAt: nowIso(),
    };
    try {
      const synced = await sync.saveSession(done);
      sessionRef.current = done;
      setSession(done);
      setJustFinished(true);
      setFinishOpen(false);
      clearPrimedSession(done.id);
      if (!synced && sync.refusedNow() > 0) {
        toast.toast({
          title: "A set wasn't saved",
          description:
            "One of the numbers is outside what can be stored. It's kept on this device. Open any other page and use Fix to change it and save.",
          tone: "warning",
        });
      } else if (!synced) {
        toast.toast({
          title: "Saved on this device",
          description: "It will sync automatically when you're back online.",
          tone: "warning",
        });
      }
      if (typeof window !== "undefined") window.scrollTo({ top: 0 });
    } finally {
      setBusy(null);
    }
  }

  async function discard() {
    setBusy("discard");
    try {
      await store.deleteSession(session.id);
      dropSession(browserStorage(), store.userId, session.id);
      clearPrimedSession(session.id);
      toast.success("Workout discarded");
      router.push("/app/training");
    } catch (err) {
      toast.error("Couldn't discard the workout", err instanceof Error ? err.message : undefined);
      setBusy(null);
    }
  }

  if (finished) {
    return (
      <WorkoutSummary
        session={session}
        summary={summarizeSession(session, sets)}
        sets={sets}
        prs={prs}
        units={units}
        justFinished={justFinished}
      />
    );
  }

  const syncText = !sync.online
    ? "Offline: saving on this device"
    : sync.refusedCount > 0
      ? "A set wasn't saved: change the number marked Not saved"
      : sync.failedCount > 0
        ? "Some sets aren't synced yet. Retrying…"
        : sync.pendingCount > 0
          ? "Saving…"
          : "All changes saved";

  return (
    <div className="mx-auto max-w-3xl pb-32">
      {/* Slim sticky session bar: elapsed time, sets done, progress, finish. */}
      <div
        ref={barRef}
        className="sticky top-0 z-20 -mx-4 -mt-6 mb-4 border-b border-border/70 bg-background px-4 pb-2.5 pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-md md:-mt-0 sm:-mx-6 sm:px-6 md:top-0 lg:-mx-8 lg:px-8"
      >
        <div className="flex items-center gap-3">
          <Link
            href="/app/training"
            aria-label="Leave the workout screen (your workout stays saved)"
            className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-foreground md:hidden"
          >
            <ChevronLeft className="size-6" aria-hidden="true" />
          </Link>
          <span className="tabular inline-flex items-center gap-1.5 font-display text-[1.75rem] leading-none font-bold">
            <Timer className="size-4 text-accent-ink" aria-hidden="true" />
            <span className="sr-only">Elapsed time </span>
            {formatClock(elapsed)}
          </span>
          <span className="tabular text-sm text-muted">
            <span className="font-semibold text-foreground">{doneSets}</span>/{totalSets} sets
          </span>
          <span
            className={cn(
              "inline-flex min-w-0 items-center gap-1.5 text-xs",
              !sync.online || sync.failedCount > 0 || sync.refusedCount > 0 ? "text-warning" : "text-subtle",
            )}
            role="status"
          >
            {!sync.online ? (
              <CloudOff className="size-3.5 shrink-0" aria-hidden="true" />
            ) : sync.pendingCount > 0 ? (
              <Loader2 className="size-3.5 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
            ) : null}
            <span className="hidden truncate sm:inline">{syncText}</span>
            <span className="sr-only sm:hidden">{syncText}</span>
          </span>
          {sync.failedCount > 0 && sync.online ? (
            <button
              type="button"
              onClick={() => void sync.flush()}
              className="inline-flex min-h-11 items-center text-xs font-semibold text-accent-ink hover:underline"
            >
              Retry
            </button>
          ) : null}
          <Button size="sm" className="ml-auto h-10 shrink-0" onClick={() => setFinishOpen(true)}>
            <Flag aria-hidden="true" />
            Finish
          </Button>
        </div>
        <Progress
          className="mt-2"
          value={doneSets}
          max={Math.max(1, totalSets)}
          label="Sets completed"
          valueText={`${doneSets} of ${totalSets} sets`}
          size="sm"
        />
      </div>

      <header className="mb-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-accent-ink">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-accent motion-safe:animate-pulse" />
            Workout in progress
          </p>
          <h1 className="mt-0.5 truncate font-display text-xl leading-tight font-semibold text-muted">
            {session.title}
          </h1>
        </div>
      </header>

      {slots.length === 0 ? (
        <EmptyState
          icon={MoreHorizontal}
          title="No exercises in this workout"
          description="The plan day this workout came from has changed. You can discard it and start again from your plan."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {slots.map((slot, i) => {
            const history = histories[slot.exerciseId];
            return (
              <ExerciseCard
                key={slot.order}
                order={slot.order}
                index={i}
                exerciseId={slot.exerciseId}
                substitutedFrom={slot.substitutedFrom}
                planned={slot.planned || isAdded(slot) ? slot.effective : null}
                added={isAdded(slot)}
                onRemoveExercise={isAdded(slot) ? onRemoveExercise : undefined}
                sets={slot.sets}
                previous={history ? previousSets(history, slot.exerciseId, session.id) : undefined}
                suggestion={suggestions.get(slot.order) ?? null}
                units={units}
                statusOf={sync.statusOf}
                active={nextSet?.exerciseOrder === slot.order}
                activeSetId={nextSet?.id ?? null}
                records={records}
                best={bests.get(slot.exerciseId)}
                onChangeSet={onChangeSet}
                onToggleComplete={onToggleComplete}
                onRemoveSet={onRemoveSet}
                onAddSet={onAddSet}
                onSwap={(order) => {
                  const s = slots.find((x) => x.order === order);
                  if (s)
                    setSwapTarget({
                      order,
                      currentId: s.exerciseId,
                      originalId: s.originalId,
                      logged: s.sets.filter((x) => x.completed).length,
                    });
                }}
                note={session.exerciseNotes?.[slot.exerciseId] ?? ""}
                previousNote={history ? previousNote(history, slot.exerciseId, session.id) : null}
                noteStatus={session.exerciseNotes?.[slot.exerciseId] !== undefined ? noteStatus : undefined}
                onNoteChange={onNoteChange}
              />
            );
          })}
        </div>
      )}

      {!finished ? (
        <Button variant="secondary" size="lg" block className="mt-4" onClick={() => setAddOpen(true)}>
          <Plus aria-hidden="true" />
          Add exercise
        </Button>
      ) : null}

      <div className="mt-6 flex flex-col gap-3">
        <Button size="touch" block onClick={() => setFinishOpen(true)}>
          <Flag aria-hidden="true" />
          Finish workout
        </Button>
        <Button variant="ghost" size="md" className="text-muted" onClick={() => setDiscardOpen(true)}>
          <Trash2 aria-hidden="true" />
          Discard workout
        </Button>
        <PainNote />
      </div>

      <RestTimerBar timer={timer} />

      <SwapDialog target={swapTarget} onClose={() => setSwapTarget(null)} onSwap={onSwap} />
      <ExercisePickerDialog
        target={addTarget}
        equipment={profile?.equipment ?? []}
        limitations={profile?.limitations ?? []}
        onPick={(_, id) => void onAddExercise(id)}
        onClose={() => setAddOpen(false)}
      />

      <Dialog
        open={finishOpen}
        onOpenChange={(o) => busy !== "finish" && setFinishOpen(o)}
        title={doneSets === 0 ? "No sets logged yet" : "Finish this workout?"}
        description={
          doneSets === 0
            ? "Nothing is checked off. Finish anyway, keep going, or discard the workout."
            : doneSets < totalSets
              ? `${doneSets} of ${totalSets} sets are done. Unchecked sets won't count toward volume or records.`
              : `All ${totalSets} sets done. Nice work.`
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFinishOpen(false)} disabled={busy === "finish"}>
              Keep going
            </Button>
            <Button onClick={finish} loading={busy === "finish"} data-autofocus>
              Finish workout
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="finish-session-note" optional>
            Session note
          </Label>
          <Textarea
            id="finish-session-note"
            rows={3}
            maxLength={SESSION_NOTE_MAX}
            value={finishNote}
            onChange={(e) => setFinishNote(e.target.value)}
            placeholder="Energy, sleep, anything worth remembering next time"
          />
        </div>
      </Dialog>

      <Dialog
        open={discardOpen}
        onOpenChange={(o) => busy !== "discard" && setDiscardOpen(o)}
        title="Discard this workout?"
        description="This deletes the workout and every set logged in it. This can't be undone."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDiscardOpen(false)} disabled={busy === "discard"}>
              Cancel
            </Button>
            <Button variant="danger" onClick={discard} loading={busy === "discard"}>
              Discard workout
            </Button>
          </>
        }
      />
    </div>
  );
}
