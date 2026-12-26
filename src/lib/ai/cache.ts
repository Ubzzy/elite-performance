/**
 * Response cache keys for the AI coach.
 *
 * key = sha256(user id + model + normalized question + sha256(summary) + sha256(history)
 *              + evidence source ids)
 *
 * The user id is part of the key (and the cache row) so one user's cached
 * answer can never be served to another, even if their summaries matched.
 * The summary hash means any change to the user's data produces a new key,
 * so a cached answer never describes stale numbers. The retrieved evidence
 * source ids are included so a registry or retrieval change never serves an
 * answer validated against a different set of citable sources. Entries live
 * 24 hours.
 */
import { createHash } from "node:crypto";

import type { AiChatMessage } from "./providers";

export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Case-, whitespace- and trailing-punctuation-insensitive form of a question. */
export function normalizeQuestion(question: string): string {
  return question
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s?!.]+$/u, "");
}

export function coachCacheKey(input: {
  userId: string;
  model: string;
  question: string;
  summary: string;
  history?: readonly AiChatMessage[];
  /** Source ids supplied to the model as citable evidence for this request. */
  sourceIds?: readonly string[];
}): string {
  const historyHash = sha256Hex(
    JSON.stringify((input.history ?? []).map((m) => [m.role, m.content.trim()])),
  );
  return sha256Hex(
    [
      input.userId,
      input.model,
      normalizeQuestion(input.question),
      sha256Hex(input.summary),
      historyHash,
      (input.sourceIds ?? []).join(","),
    ].join("\u0000"),
  );
}
