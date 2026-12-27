/**
 * Finds the signed-in user when the app opens, without making someone in a
 * gym with no signal wait.
 *
 * Supabase's getSession() refreshes an expired access token first, and when
 * the network is down it retries with backoff for up to about 30 seconds
 * before giving up. Access tokens last about an hour, so most gym openings
 * have an expired one. So:
 * - offline (navigator.onLine false): use the sign-in saved on the device at
 *   once, without asking Supabase;
 * - online but slow: wait at most `timeoutMs`, then use the saved sign-in;
 *   Supabase keeps refreshing in the background and reports the result
 *   through onAuthStateChange;
 * - a network error from Supabase: use the saved sign-in too.
 * Reads then come from the per-account cache and writes queue until the
 * token is refreshed.
 */
import type { Session } from "@supabase/supabase-js";

export interface AuthLike {
  getSession(): Promise<{
    data: { session: Session | null };
    error: { name?: string; status?: number } | null;
  }>;
}

export interface StartupOptions {
  online: boolean;
  /** The sign-in Supabase saved on this device, if any. */
  stored: () => Session | null;
  timeoutMs?: number;
}

export interface StartupResult {
  session: Session | null;
  /** True when the session came from the device, not a confirmed check with Supabase. */
  fromDevice: boolean;
  /**
   * Nobody is signed in on this device: no session, and none saved (not a
   * network failure hiding one). Saved reads left behind can be cleared.
   */
  nobodySignedIn?: boolean;
}

export const STARTUP_TIMEOUT_MS = 4000;

export function isNetworkAuthError(error: { name?: string; status?: number } | null): boolean {
  return !!error && (error.name === "AuthRetryableFetchError" || error.status === 0);
}

export async function startupSession(auth: AuthLike, opts: StartupOptions): Promise<StartupResult> {
  const result = await findSession(auth, opts);
  return result.session ? result : { ...result, nobodySignedIn: !opts.stored() };
}

async function findSession(auth: AuthLike, opts: StartupOptions): Promise<StartupResult> {
  if (!opts.online) {
    const session = opts.stored();
    return { session, fromDevice: !!session };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), opts.timeoutMs ?? STARTUP_TIMEOUT_MS);
  });
  try {
    const result = await Promise.race([auth.getSession().catch(() => "error" as const), timeout]);
    if (result === "timeout" || result === "error") {
      const session = opts.stored();
      return { session, fromDevice: !!session };
    }
    if (result.data.session) return { session: result.data.session, fromDevice: false };
    if (isNetworkAuthError(result.error)) {
      const session = opts.stored();
      return { session, fromDevice: !!session };
    }
    return { session: null, fromDevice: false };
  } finally {
    clearTimeout(timer);
  }
}

const SIGN_OUT_TIMEOUT_MS = 4000;

export function removeStoredSessions(storage: Storage = window.localStorage): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && /^sb-.+-auth-token(-code-verifier)?$/.test(key)) keys.push(key);
    }
    keys.forEach((k) => storage.removeItem(k));
  } catch {
    /* storage blocked */
  }
}

/**
 * Signs out so the next launch opens signed out, even with no signal. The
 * global sign-out (which also ends other devices' sessions) needs the server
 * and fails offline, leaving the saved session in place; then sign out on this
 * device only, and make sure the saved token is really gone.
 */
export async function signOutOnDevice(
  auth: { signOut(opts?: { scope?: "global" | "local" | "others" }): Promise<{ error: unknown }> },
  online: boolean = typeof navigator === "undefined" || navigator.onLine !== false,
  storage: Storage = window.localStorage,
): Promise<void> {
  let ok = false;
  if (online) {
    try {
      const result = await Promise.race([
        auth.signOut(),
        new Promise<{ error: unknown }>((resolve) =>
          setTimeout(() => resolve({ error: new Error("timed out") }), SIGN_OUT_TIMEOUT_MS),
        ),
      ]);
      ok = !result.error;
    } catch {
      ok = false;
    }
  }
  if (!ok) {
    // Local sign-out still waits on a token refresh first when the token has
    // expired; don't wait for it. It finishes in the background and removes the
    // session even if a refresh lands meanwhile.
    const local = auth.signOut({ scope: "local" }).catch((err: unknown) => {
      console.error("Local sign-out failed", err);
      return { error: err };
    });
    await Promise.race([local, new Promise((resolve) => setTimeout(resolve, 500))]);
  }
  // Whatever the network did, the next launch must open signed out.
  if (storedSession(storage)) removeStoredSessions(storage);
}

/** The signed-in user saved by Supabase on this device, for opening the app offline. */
export function storedSession(storage: Storage = window.localStorage): Session | null {
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !/^sb-.+-auth-token$/.test(key)) continue;
      const parsed = JSON.parse(storage.getItem(key) ?? "null") as {
        user?: { id?: string };
      } | null;
      if (parsed?.user?.id) return parsed as unknown as Session;
    }
  } catch {
    /* storage blocked or unreadable */
  }
  return null;
}
