/**
 * Loads the coach context for the signed-in user (or demo visitor) through
 * the DataStore, so reads are RLS-scoped in Supabase mode and local in demo.
 *
 * Windows (see COACH_CONTEXT_WINDOWS in the domain module): sessions 8 weeks,
 * food entries and daily logs 14 days, recovery check-ins 28 days, body
 * metrics 12 weeks; nutrition targets = calculateTargets + applyOverrides.
 * The domain loader takes the profile explicitly; this wrapper reads it.
 */
import type { DataStore } from "@/lib/data/store";
import { loadCoachContext as loadForProfile, type CoachContextData } from "@/lib/domain/coach/context";
import type { Profile } from "@/lib/types";

export class MissingProfileError extends Error {
  constructor() {
    super("Finish onboarding to use the coach.");
    this.name = "MissingProfileError";
  }
}

export async function loadCoachContext(
  store: DataStore,
  now: Date = new Date(),
  profile?: Profile | null,
): Promise<CoachContextData> {
  const p = profile ?? (await store.getProfile());
  if (!p) throw new MissingProfileError();
  return loadForProfile(store, p, now);
}
