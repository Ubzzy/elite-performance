import type { LocalDataStore } from "./local-store";

/**
 * Fill an empty demo store with clearly labelled sample data so a reviewer
 * can explore the product without entering personal information.
 *
 * TODO(lead): implement the realistic demo seed (profile, active program,
 * several weeks of sessions, body metrics, nutrition, recovery check-ins).
 * It must be a no-op when the store already has data (see hasDemoData).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function seedDemoIfEmpty(store: LocalDataStore): Promise<void> {}
