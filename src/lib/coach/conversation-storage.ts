/**
 * Coach conversation persistence in sessionStorage only: it survives a
 * reload but disappears when the tab closes, and is never sent anywhere.
 * Keyed by account (or "demo") so two people sharing a browser don't see
 * each other's chat in the same tab session.
 */
import type { CoachMessage } from "@/lib/types";

const PREFIX = "ep-coach-conversation:v1:";
export const MAX_STORED_MESSAGES = 60;

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isMessage(v: unknown): v is CoachMessage {
  const m = v as CoachMessage | null;
  return (
    !!m &&
    typeof m.id === "string" &&
    (m.role === "user" || m.role === "assistant") &&
    typeof m.content === "string" &&
    typeof m.createdAt === "string" &&
    (m.origin === undefined || m.origin === "ai" || m.origin === "rules" || m.origin === "cache")
  );
}

/** A stored message may carry a note explaining why built-in guidance was used. */
export type StoredCoachMessage = CoachMessage & { note?: string };

export function loadConversation(ownerKey: string): StoredCoachMessage[] {
  const raw = storage()?.getItem(PREFIX + ownerKey);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isMessage)
      .map((m) => m as StoredCoachMessage)
      .map((m) => (typeof m.note === "string" ? m : { ...m, note: undefined }))
      .slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

export function saveConversation(ownerKey: string, messages: StoredCoachMessage[]): void {
  try {
    storage()?.setItem(PREFIX + ownerKey, JSON.stringify(messages.slice(-MAX_STORED_MESSAGES)));
  } catch {
    // Quota or privacy mode: the chat still works, it just won't survive a reload.
  }
}

export function clearConversation(ownerKey: string): void {
  try {
    storage()?.removeItem(PREFIX + ownerKey);
  } catch {
    /* ignore */
  }
}
