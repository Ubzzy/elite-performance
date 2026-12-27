import type { Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { signOutOnDevice, startupSession, storedSession, type AuthLike } from "./startup-session";

const saved = { access_token: "expired", refresh_token: "r", user: { id: "user-1", email: "a@example.com" } };

/** A Storage with length/key, like window.localStorage. */
class MapStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

function deviceWithSession() {
  const storage = new MapStorage();
  storage.setItem("sb-abc-auth-token", JSON.stringify(saved));
  return storage;
}

/** getSession that hangs, like auth-js retrying a refresh with no signal. */
const hanging: AuthLike = { getSession: () => new Promise(() => undefined) };

describe("opening the app", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("offline: uses the saved sign-in at once and never asks Supabase", async () => {
    const getSession = vi.fn();
    const storage = deviceWithSession();
    const r = await startupSession({ getSession }, { online: false, stored: () => storedSession(storage) });
    expect(getSession).not.toHaveBeenCalled();
    expect(r.session?.user.id).toBe("user-1");
    expect(r.fromDevice).toBe(true);
  });

  it("weak signal: stops waiting on an expired-token refresh after the limit", async () => {
    const storage = deviceWithSession();
    const p = startupSession(hanging, {
      online: true,
      stored: () => storedSession(storage),
      timeoutMs: 4000,
    });
    await vi.advanceTimersByTimeAsync(4000);
    const r = await p;
    expect(r.session?.user.id).toBe("user-1");
    expect(r.fromDevice).toBe(true);
  });

  it("a network error from Supabase falls back to the saved sign-in", async () => {
    const storage = deviceWithSession();
    const auth: AuthLike = {
      getSession: async () => ({
        data: { session: null },
        error: { name: "AuthRetryableFetchError", status: 0 },
      }),
    };
    const r = await startupSession(auth, { online: true, stored: () => storedSession(storage) });
    expect(r.session?.user.id).toBe("user-1");
  });

  it("a real sign-out from Supabase (no session, no network error) stays signed out", async () => {
    const storage = new MapStorage(); // Supabase removed the saved session
    const auth: AuthLike = { getSession: async () => ({ data: { session: null }, error: null }) };
    const r = await startupSession(auth, { online: true, stored: () => storedSession(storage) });
    expect(r.session).toBeNull();
    expect(r.nobodySignedIn).toBe(true);
  });

  it("a network failure with a saved sign-in is never taken as signed out", async () => {
    const storage = deviceWithSession();
    const auth: AuthLike = {
      getSession: async () => ({ data: { session: null }, error: { name: "AuthRetryableFetchError" } }),
    };
    const r = await startupSession(auth, { online: true, stored: () => storedSession(storage) });
    expect(r.nobodySignedIn).toBeFalsy();
  });

  it("a confirmed session wins over the saved one", async () => {
    const live = { user: { id: "user-1" } } as Session;
    const auth: AuthLike = { getSession: async () => ({ data: { session: live }, error: null }) };
    const r = await startupSession(auth, { online: true, stored: () => null });
    expect(r).toEqual({ session: live, fromDevice: false });
  });

  it("nothing saved and no signal: signed out, no wait", async () => {
    const r = await startupSession(hanging, { online: false, stored: () => storedSession(new MapStorage()) });
    expect(r.session).toBeNull();
  });
});

describe("signing out", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("offline: signs out on this device and the saved token is gone", async () => {
    const storage = deviceWithSession();
    const signOut = vi.fn(() => new Promise<{ error: unknown }>(() => undefined)); // stuck behind a refresh
    const p = signOutOnDevice({ signOut }, false, storage);
    await vi.advanceTimersByTimeAsync(600);
    await p;
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(signOut).not.toHaveBeenCalledWith();
    expect(storedSession(storage)).toBeNull();
  });

  it("online but the global sign-out fails: falls back to this device", async () => {
    const storage = deviceWithSession();
    const signOut = vi.fn(async (opts?: { scope?: string }) =>
      opts?.scope === "local" ? { error: null } : { error: new Error("network") },
    );
    const p = signOutOnDevice({ signOut }, true, storage);
    await vi.advanceTimersByTimeAsync(600);
    await p;
    expect(signOut).toHaveBeenNthCalledWith(1);
    expect(signOut).toHaveBeenNthCalledWith(2, { scope: "local" });
    expect(storedSession(storage)).toBeNull();
  });

  it("online and the global sign-out hangs: gives up after the limit", async () => {
    const storage = deviceWithSession();
    const signOut = vi.fn(() => new Promise<{ error: unknown }>(() => undefined));
    const p = signOutOnDevice({ signOut }, true, storage);
    await vi.advanceTimersByTimeAsync(5000);
    await p;
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(storedSession(storage)).toBeNull();
  });

  it("online and it works: one global sign-out", async () => {
    const storage = deviceWithSession();
    const signOut = vi.fn(async () => {
      storage.removeItem("sb-abc-auth-token");
      return { error: null };
    });
    await signOutOnDevice({ signOut }, true, storage);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(storedSession(storage)).toBeNull();
  });
});
