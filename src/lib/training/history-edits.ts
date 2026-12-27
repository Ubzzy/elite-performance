/**
 * Pure helpers for correcting a logged workout (history edit mode) and for
 * exercise notes in the logger: validation of edited sets and timing, the
 * duration math behind "start time + duration", adding/removing sets in a
 * draft, and the minimal set of writes needed to save a draft.
 *
 * No React, no storage.
 */
import type { SessionWithSets, WorkoutSession, WorkoutSet } from "@/lib/types";

import { renumber } from "./workout";
import { EXERCISE_MAP } from "@/lib/domain/training/exercises";
import { SET_VALUE_MAX, setValueMax } from "@/lib/domain/training/measures";

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------

export const EXERCISE_NOTE_MAX = 500;
export const SESSION_NOTE_MAX = 1000;

export const SET_EDIT_LIMITS = {
  weightKg: { min: 0, max: 1000 },
  // workout_sets_reps_check in the database: 0 to SET_VALUE_MAX. Each
  // exercise's own measure narrows it (reps 100, seconds 900, …): setValueMax.
  reps: { min: 0, max: SET_VALUE_MAX },
  rir: { min: 0, max: 10 },
} as const;

export const DURATION_LIMITS = { min: 1, max: 600 } as const;

// ---------------------------------------------------------------------------
// Notes
// ---------------------------------------------------------------------------

/** Cuts a note to `max` characters (keeps what the user typed otherwise). */
export function clampNote(text: string, max = EXERCISE_NOTE_MAX): string {
  return text.length > max ? text.slice(0, max) : text;
}

/** Returns a new notes map with one exercise's note set (trimmed) or removed when empty. */
export function withExerciseNote(
  notes: Readonly<Record<string, string>> | null | undefined,
  exerciseId: string,
  text: string,
): Record<string, string> {
  const next: Record<string, string> = { ...(notes ?? {}) };
  const clean = clampNote(text.trim());
  if (clean) next[exerciseId] = clean;
  else delete next[exerciseId];
  return next;
}

/** Session note as stored: trimmed, capped, null when empty. */
export function cleanSessionNote(text: string | null | undefined): string | null {
  const clean = clampNote((text ?? "").trim(), SESSION_NOTE_MAX);
  return clean ? clean : null;
}

/**
 * The note left for an exercise in the most recent earlier session that
 * included it (a set of that exercise, or a note for it). Null when that
 * session has no note for it, or there is no earlier session.
 */
export function previousNote(
  history: readonly SessionWithSets[],
  exerciseId: string,
  currentId?: string,
): string | null {
  const earlier = history
    .filter(
      (h) =>
        h.session.id !== currentId &&
        (h.sets.some((s) => s.exerciseId === exerciseId) || !!h.session.exerciseNotes?.[exerciseId]),
    )
    .sort((a, b) => Date.parse(b.session.startedAt) - Date.parse(a.session.startedAt));
  const note = earlier[0]?.session.exerciseNotes?.[exerciseId]?.trim();
  return note ? note : null;
}

// ---------------------------------------------------------------------------
// Set validation
// ---------------------------------------------------------------------------

export interface SetEditErrors {
  weightKg?: string;
  reps?: string;
  rir?: string;
}

function isNum(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

/** Validates one edited set. Completed sets need a rep (or minute) count. */
export function validateSetEdit(
  set: Pick<WorkoutSet, "weightKg" | "reps" | "rir" | "completed"> & { exerciseId?: string },
): SetEditErrors {
  const errors: SetEditErrors = {};
  const { weightKg, rir } = SET_EDIT_LIMITS;
  const reps = {
    min: SET_EDIT_LIMITS.reps.min,
    max: set.exerciseId ? setValueMax(EXERCISE_MAP[set.exerciseId], set.reps) : SET_EDIT_LIMITS.reps.max,
  };
  if (
    set.weightKg !== null &&
    (!isNum(set.weightKg) || set.weightKg < weightKg.min || set.weightKg > weightKg.max)
  )
    errors.weightKg = `Weight must be between ${weightKg.min} and ${weightKg.max} kg.`;
  if (set.reps === null) {
    if (set.completed) errors.reps = "Enter the reps for a completed set, or mark it not done.";
  } else if (!Number.isInteger(set.reps) || set.reps < reps.min || set.reps > reps.max) {
    errors.reps = `Enter a whole number from ${reps.min} to ${reps.max}.`;
  }
  if (set.rir !== null && (!Number.isInteger(set.rir) || set.rir < rir.min || set.rir > rir.max))
    errors.rir = `Reps in reserve must be from ${rir.min} to ${rir.max}.`;
  return errors;
}

// ---------------------------------------------------------------------------
// Timing: start time + duration
// ---------------------------------------------------------------------------

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** ISO timestamp → value for <input type="datetime-local"> in the device's time zone. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value (local time) → ISO timestamp, or null when invalid. */
export function fromLocalInput(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? "0"].map(Number);
  const date = new Date(y, mo - 1, d, h, mi, s);
  // Reject roll-overs such as Feb 30 or 25:00.
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d || date.getHours() !== h)
    return null;
  return date.toISOString();
}

/** Whole minutes between start and end, or null when either is missing or invalid. */
export function durationMinutes(startedAt: string, completedAt: string | null): number | null {
  if (!completedAt) return null;
  const ms = Date.parse(completedAt) - Date.parse(startedAt);
  return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 60000)) : null;
}

export interface TimingErrors {
  start?: string;
  duration?: string;
}

export type TimingResult =
  { ok: true; startedAt: string; completedAt: string } | { ok: false; errors: TimingErrors };

/**
 * Builds startedAt/completedAt from a local start time and a duration. The
 * end is always start + duration, so completedAt ≥ startedAt by construction.
 * A workout can't start in the future.
 */
export function applyTiming(startLocal: string, minutes: number | null, now: Date): TimingResult {
  const errors: TimingErrors = {};
  const startedAt = fromLocalInput(startLocal);
  if (!startedAt) errors.start = "Enter a valid start date and time.";
  else if (Date.parse(startedAt) > now.getTime() + 60_000)
    errors.start = "The start time can't be in the future.";
  if (
    minutes === null ||
    !Number.isInteger(minutes) ||
    minutes < DURATION_LIMITS.min ||
    minutes > DURATION_LIMITS.max
  )
    errors.duration = `Duration must be ${DURATION_LIMITS.min}–${DURATION_LIMITS.max} minutes.`;
  if (errors.start || errors.duration || !startedAt || minutes === null) return { ok: false, errors };
  const completedAt = new Date(Date.parse(startedAt) + minutes * 60_000).toISOString();
  return { ok: true, startedAt, completedAt };
}

// ---------------------------------------------------------------------------
// Draft sets
// ---------------------------------------------------------------------------

/**
 * Adds a set to one exercise of a past workout: copies the last set of that
 * exercise and marks it completed (you're recording what you did).
 */
export function addDraftSet(
  sets: readonly WorkoutSet[],
  exerciseOrder: number,
  ctx: { newId: () => string; nowIso: string },
): WorkoutSet[] {
  const group = sets
    .filter((s) => s.exerciseOrder === exerciseOrder)
    .sort((a, b) => a.setNumber - b.setNumber);
  const last = group.at(-1);
  if (!last) return [...sets];
  const added: WorkoutSet = {
    ...last,
    id: ctx.newId(),
    setNumber: last.setNumber + 1,
    rir: null,
    completed: true,
    isWarmup: false,
    updatedAt: ctx.nowIso,
  };
  return [...sets, added];
}

/** Removes a set and renumbers the rest of its exercise 1..n. */
export function removeDraftSet(sets: readonly WorkoutSet[], setId: string): WorkoutSet[] {
  const removed = sets.find((s) => s.id === setId);
  if (!removed) return [...sets];
  const others = sets.filter((s) => s.id !== setId);
  const group = new Map(
    renumber(others.filter((s) => s.exerciseOrder === removed.exerciseOrder)).map((s) => [s.id, s]),
  );
  return others.map((s) => group.get(s.id) ?? s);
}

// ---------------------------------------------------------------------------
// Validating and diffing a whole draft
// ---------------------------------------------------------------------------

export interface HistoryDraft {
  session: WorkoutSession;
  sets: WorkoutSet[];
  /** datetime-local value. */
  startLocal: string;
  /** null while the field is empty. */
  durationMinutes: number | null;
}

export interface DraftErrors {
  sets: Record<string, SetEditErrors>;
  timing: TimingErrors;
  count: number;
}

export function validateDraft(draft: HistoryDraft, now: Date): DraftErrors {
  const sets: Record<string, SetEditErrors> = {};
  let count = 0;
  for (const s of draft.sets) {
    const e = validateSetEdit(s);
    const n = Object.keys(e).length;
    if (n > 0) {
      sets[s.id] = e;
      count += n;
    }
  }
  let timing: TimingErrors = {};
  if (draft.session.completedAt) {
    const t = applyTiming(draft.startLocal, draft.durationMinutes, now);
    if (!t.ok) {
      timing = t.errors;
      count += Object.keys(t.errors).length;
    }
  }
  return { sets, timing, count };
}

function sameSet(a: WorkoutSet, b: WorkoutSet): boolean {
  return (
    a.weightKg === b.weightKg &&
    a.reps === b.reps &&
    a.rir === b.rir &&
    a.completed === b.completed &&
    a.setNumber === b.setNumber &&
    a.isWarmup === b.isWarmup &&
    a.exerciseId === b.exerciseId &&
    a.exerciseOrder === b.exerciseOrder
  );
}

function sameNotes(
  a: Record<string, string> | null | undefined,
  b: Record<string, string> | null | undefined,
) {
  const x = a ?? {};
  const y = b ?? {};
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) if ((x[k] ?? "") !== (y[k] ?? "")) return false;
  return true;
}

export interface DraftChanges {
  /** New or changed sets, stamped with `nowIso`. */
  upserts: WorkoutSet[];
  /** Ids of sets that were removed. */
  deletes: string[];
  /** The session to save, or null when its fields didn't change. */
  session: WorkoutSession | null;
}

/**
 * The writes needed to turn `original` into the draft. Timing must already be
 * valid (see validateDraft); notes are trimmed and empty notes dropped.
 */
export function draftChanges(
  original: SessionWithSets,
  draft: HistoryDraft,
  nowIso: string,
  now: Date,
): DraftChanges {
  const before = new Map(original.sets.map((s) => [s.id, s]));
  const after = new Set(draft.sets.map((s) => s.id));
  const upserts = draft.sets
    .filter((s) => {
      const o = before.get(s.id);
      return !o || !sameSet(o, s);
    })
    .map((s) => ({ ...s, updatedAt: nowIso }));
  const deletes = original.sets.filter((s) => !after.has(s.id)).map((s) => s.id);

  let session: WorkoutSession = {
    ...draft.session,
    notes: cleanSessionNote(draft.session.notes),
    exerciseNotes: Object.entries(draft.session.exerciseNotes ?? {}).reduce<Record<string, string>>(
      (acc, [id, text]) => withExerciseNote(acc, id, text),
      {},
    ),
  };
  if (original.session.completedAt) {
    const t = applyTiming(draft.startLocal, draft.durationMinutes, now);
    if (t.ok) {
      // Keep the exact stored times for whatever the user didn't change (the
      // inputs only show whole minutes).
      const orig = original.session;
      const startSame = draft.startLocal === toLocalInput(orig.startedAt);
      const durationSame = draft.durationMinutes === durationMinutes(orig.startedAt, orig.completedAt);
      const startedAt = startSame ? orig.startedAt : t.startedAt;
      const completedAt =
        startSame && durationSame
          ? (orig.completedAt as string)
          : new Date(Date.parse(startedAt) + (draft.durationMinutes as number) * 60_000).toISOString();
      session = { ...session, startedAt, completedAt };
    }
  }
  const o = original.session;
  const sessionChanged =
    session.startedAt !== o.startedAt ||
    session.completedAt !== o.completedAt ||
    (session.notes ?? null) !== (o.notes ?? null) ||
    !sameNotes(session.exerciseNotes, o.exerciseNotes) ||
    session.title !== o.title;
  return { upserts, deletes, session: sessionChanged ? session : null };
}

export function hasDraftChanges(c: DraftChanges): boolean {
  return c.upserts.length > 0 || c.deletes.length > 0 || c.session !== null;
}

/** Starting draft for a stored session. */
export function draftFrom(item: SessionWithSets): HistoryDraft {
  return {
    session: { ...item.session, exerciseNotes: { ...(item.session.exerciseNotes ?? {}) } },
    sets: item.sets.map((s) => ({ ...s })),
    startLocal: toLocalInput(item.session.startedAt),
    durationMinutes: durationMinutes(item.session.startedAt, item.session.completedAt),
  };
}
