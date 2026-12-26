/**
 * Hand-off between "start workout" and the logger: the starter primes the
 * freshly built session here so the logger opens instantly, without waiting
 * for the first save round-trip. Entries are taken once.
 */
import type { SessionWithSets } from "@/lib/types";

export interface PrimedSession extends SessionWithSets {
  /** Exercise history already fetched for prefilling, keyed by exercise id. */
  histories: Record<string, SessionWithSets[]>;
}

const primed = new Map<string, PrimedSession>();

export function primeSession(entry: PrimedSession): void {
  primed.set(entry.session.id, entry);
}

/**
 * Returns and removes the primed entry (if any). Taking it once matters: a
 * later visit must read the saved copy, not this snapshot from the start.
 * (If it is missing, the logger falls back to the server copy plus the
 * pending-writes queue, which already holds the new session.)
 */
export function takePrimedSession(sessionId: string): PrimedSession | null {
  const entry = primed.get(sessionId) ?? null;
  primed.delete(sessionId);
  return entry;
}

export function clearPrimedSession(sessionId: string): void {
  primed.delete(sessionId);
}
