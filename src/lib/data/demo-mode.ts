/**
 * Provider-free helpers for the demo-mode flag. Safe to import anywhere on the
 * client; every function tolerates a missing or blocked localStorage.
 */
import { seedDemoIfEmpty } from "./demo-seed";
import { LocalDataStore } from "./local-store";

export const MODE_STORAGE_KEY = "ep-mode";

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isDemoFlagSet(): boolean {
  return storage()?.getItem(MODE_STORAGE_KEY) === "demo";
}

export function setDemoFlag(): void {
  storage()?.setItem(MODE_STORAGE_KEY, "demo");
}

export function clearDemoFlag(): void {
  storage()?.removeItem(MODE_STORAGE_KEY);
}

/** Turns demo mode on and makes sure sample data exists. */
export async function startDemo(): Promise<LocalDataStore> {
  setDemoFlag();
  const store = new LocalDataStore();
  await seedDemoIfEmpty(store);
  return store;
}

/** Wipes the browser's demo data and seeds a fresh copy. */
export async function resetDemo(store: LocalDataStore = new LocalDataStore()): Promise<LocalDataStore> {
  await store.deleteAllData();
  await seedDemoIfEmpty(store);
  return store;
}
