/**
 * Which post or link brought someone here. A link we share can end in
 * ?from=<name> (for example ?from=cs-club). The name waits in this browser and
 * is saved with the account if they sign up, so sign-ups can be counted per
 * channel. Nothing else about where they came from is kept.
 */
export const SOURCE_KEY = "ep-from";

/** A short lowercase label, or null. Anything else in the address is ignored. */
export function cleanSource(value: string | null | undefined): string | null {
  const v = (value ?? "").trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,29}$/.test(v) ? v : null;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Keeps the first link that brought them; a later one doesn't replace it. */
export function rememberSource(search: string, storage: Store): void {
  try {
    const from = cleanSource(new URLSearchParams(search).get("from"));
    if (from && !storage.getItem(SOURCE_KEY)) storage.setItem(SOURCE_KEY, from);
  } catch {
    /* storage blocked: the sign-up just has no source */
  }
}

export function storedSource(storage: Store): string | null {
  try {
    return cleanSource(storage.getItem(SOURCE_KEY));
  } catch {
    return null;
  }
}
