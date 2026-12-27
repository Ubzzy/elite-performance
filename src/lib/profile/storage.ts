/**
 * Keeps an unfinished onboarding draft in sessionStorage so a refresh doesn't
 * lose it. Session-scoped on purpose: it disappears with the tab, and the key
 * includes the user id so two accounts on one browser never share a draft.
 *
 * Stored data is treated as untrusted: each field is re-validated on load and
 * anything that doesn't fit is replaced by the base value.
 */
import { z } from "@/lib/zod-setup";

import type { ProfileInput } from "@/lib/types";

import { draftFromInput, type DraftText, type ProfileDraft } from "./draft";
import { profileInputSchema } from "./schema";

const STORAGE_PREFIX = "ep-onboarding:";
const VERSION = 1;

export function onboardingStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export interface StoredOnboarding {
  step: number;
  draft: ProfileDraft;
}

export function serializeOnboarding(state: StoredOnboarding): string {
  return JSON.stringify({ version: VERSION, step: state.step, draft: state.draft });
}

const envelope = z.object({
  version: z.literal(VERSION),
  step: z.number().int().min(0),
  draft: z.object({
    input: z.record(z.string(), z.unknown()),
    text: z.record(z.string(), z.unknown()),
    customSession: z.boolean(),
  }),
});

/**
 * Parse a stored draft on top of `base` (the profile's current values).
 * Returns null when nothing usable is stored.
 */
export function parseStoredOnboarding(
  raw: string | null,
  base: ProfileInput,
  maxStep: number,
): StoredOnboarding | null {
  if (!raw) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = envelope.safeParse(json);
  if (!parsed.success) return null;

  const input: ProfileInput = { ...base };
  const shape = profileInputSchema.shape;
  for (const [key, value] of Object.entries(parsed.data.draft.input)) {
    if (!(key in shape)) continue;
    const field = shape[key as keyof typeof shape];
    const ok = field.safeParse(value);
    if (ok.success) (input as unknown as Record<string, unknown>)[key] = ok.data;
  }
  // Never resurrect these from storage; they belong to the saved profile.
  input.onboardingComplete = base.onboardingComplete;
  input.aiConsent = base.aiConsent;

  const fresh = draftFromInput(input);
  const text: DraftText = { ...fresh.text };
  for (const key of Object.keys(text) as (keyof DraftText)[]) {
    const v = parsed.data.draft.text[key];
    if (typeof v === "string" && v.length <= 1000) text[key] = v;
  }

  return {
    step: Math.min(parsed.data.step, maxStep),
    draft: { input, text, customSession: parsed.data.draft.customSession },
  };
}
