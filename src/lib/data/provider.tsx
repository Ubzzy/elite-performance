"use client";

/**
 * DataStoreProvider: decides, on the client, which DataStore the app talks to.
 *
 *  1. Supabase is configured and a session exists -> SupabaseDataStore
 *     (every query runs as the signed-in user; RLS enforces ownership).
 *  2. Otherwise, the `ep-mode` flag is "demo"       -> LocalDataStore.
 *  3. Otherwise                                      -> "signed_out".
 *
 * Resolution happens in an effect (never during render) so server HTML and the
 * first client render match and nothing touches localStorage on the server.
 * The provider also keeps the profile, because the app shell gates on it
 * (onboarding) and it changes rarely. Writes made through the exposed store
 * keep that copy current automatically.
 */
import type { Session } from "@supabase/supabase-js";
import * as React from "react";

import { SupabaseDataStore } from "@/lib/data/supabase-store";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

import { clearDemoFlag, isDemoFlagSet, resetDemo as resetDemoData, startDemo } from "./demo-mode";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { dropUserPending, pendingFor } from "@/lib/training/pending-queue";
import { browserStorage } from "@/lib/training/use-workout-sync";

import { clearOtherReadCaches, clearReadCache, warmReadCache, withReadCache } from "./offline-cache";

import { LocalDataStore } from "./local-store";
import type { DataStore, StoreMode } from "./store";

type UnsyncedChoice = "stay" | "keep" | "discard";

function offlineError(error: { name?: string; status?: number }): boolean {
  return (
    error.name === "AuthRetryableFetchError" ||
    error.status === 0 ||
    (typeof navigator !== "undefined" && navigator.onLine === false)
  );
}

/** The signed-in user saved by Supabase on this device, for opening the app offline. */
function storedSession(): Session | null {
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !/^sb-.+-auth-token$/.test(key)) continue;
      const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null") as {
        user?: { id?: string };
      } | null;
      if (parsed?.user?.id) return parsed as unknown as Session;
    }
  } catch {
    /* storage blocked or unreadable */
  }
  return null;
}

export type DataStoreStatus = "loading" | "ready" | "signed_out";

export interface DataStoreContextValue {
  status: DataStoreStatus;
  /** Non-null when status is "ready". */
  store: DataStore | null;
  mode: StoreMode | null;
  /** Signed-in user's email (Supabase mode only). */
  email: string | null;
  /** Current profile (null until onboarding saves one). Loaded before status becomes "ready". */
  profile: Profile | null;
  /** Re-read the profile from the store. Usually unnecessary: saveProfile through `store` updates it. */
  refreshProfile: () => Promise<Profile | null>;
  /** Where the app shell should send the visitor once signed out. */
  signedOutRedirect: string;
  /** Supabase: ends the session. Demo: leaves demo mode (sample data stays in this browser). */
  signOut: () => Promise<void>;
  /** Turns on demo mode, seeding sample data if the browser has none. */
  enterDemo: () => Promise<void>;
  /** Demo only: wipes this browser's demo data and seeds a fresh copy. */
  resetDemo: () => Promise<void>;
}

const DataStoreContext = React.createContext<DataStoreContextValue | null>(null);

type SupabaseClientLike = ReturnType<typeof getBrowserSupabase>;

/**
 * Wraps a store so profile writes are reflected in provider state. Methods are
 * bound to the real store, so class internals keep working.
 */
function trackProfile(store: DataStore, onProfile: (p: Profile | null) => void): DataStore {
  return new Proxy(store, {
    get(target, prop) {
      if (prop === "saveProfile") {
        return async (...args: Parameters<DataStore["saveProfile"]>) => {
          const saved = await target.saveProfile(...args);
          onProfile(saved);
          return saved;
        };
      }
      if (prop === "deleteAllData") {
        return async () => {
          await target.deleteAllData();
          // A deleted real account is signed out by the store; the auth listener
          // moves the app to "signed_out". Clearing the profile first would make
          // the shell flash the onboarding screen before that happens.
          if (target.mode !== "supabase") onProfile(null);
        };
      }
      const value: unknown = Reflect.get(target, prop, target);
      return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  });
}

interface ResolvedState {
  status: DataStoreStatus;
  store: DataStore | null;
  rawStore: DataStore | null;
  mode: StoreMode | null;
  email: string | null;
  profile: Profile | null;
  signedOutRedirect: string;
}

const initialState: ResolvedState = {
  status: "loading",
  store: null,
  rawStore: null,
  mode: null,
  email: null,
  profile: null,
  signedOutRedirect: "/login",
};

export function DataStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<ResolvedState>(initialState);
  const supabaseRef = React.useRef<SupabaseClientLike | null>(null);
  const userIdRef = React.useRef<string | null>(null);
  // Guards against out-of-order async resolutions.
  const generation = React.useRef(0);

  const setProfile = React.useCallback((profile: Profile | null) => {
    setState((s) => ({ ...s, profile }));
  }, []);

  const activate = React.useCallback(
    async (raw: DataStore, email: string | null) => {
      const gen = ++generation.current;
      setState((s) => ({ ...s, status: "loading" }));
      let profile: Profile | null = null;
      try {
        profile = await raw.getProfile();
      } catch (err) {
        // Let pages surface errors; the shell still renders so the user can retry.
        console.error("Couldn't load profile", err);
      }
      if (gen !== generation.current) return;
      setState({
        status: "ready",
        store: trackProfile(raw, setProfile),
        rawStore: raw,
        mode: raw.mode,
        email,
        profile,
        signedOutRedirect: "/login",
      });
    },
    [setProfile],
  );

  const toSignedOut = React.useCallback((redirect: string) => {
    generation.current++;
    userIdRef.current = null;
    setState({ ...initialState, status: "signed_out", signedOutRedirect: redirect });
  }, []);

  const fromSession = React.useCallback(
    async (session: Session | null) => {
      const supabase = supabaseRef.current;
      if (supabase && session?.user) {
        if (userIdRef.current === session.user.id) return; // token refresh etc.
        userIdRef.current = session.user.id;
        clearOtherReadCaches(browserStorage(), session.user.id);
        const store = withReadCache(new SupabaseDataStore(supabase, session.user.id), browserStorage());
        await activate(store, session.user.email ?? null);
        void warmReadCache(store, browserStorage());
        return;
      }
      userIdRef.current = null;
      if (isDemoFlagSet()) {
        await activate(new LocalDataStore(), null);
      } else {
        toSignedOut("/login");
      }
    },
    [activate, toSignedOut],
  );

  React.useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    async function resolve() {
      let session: Session | null = null;
      if (isSupabaseConfigured()) {
        try {
          const supabase = getBrowserSupabase();
          supabaseRef.current = supabase;
          const { data, error } = await supabase.auth.getSession();
          session = data.session;
          // Offline with an expired access token: Supabase can't refresh it, but the
          // saved sign-in is still on this device. Open the app on it (reads come
          // from the per-account cache, writes queue) and let Supabase refresh the
          // token once the connection is back.
          if (!session && error && offlineError(error)) session = storedSession();
          const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
            if (cancelled || event === "INITIAL_SESSION") return;
            if (event === "SIGNED_IN" && next) clearDemoFlag();
            // Defer: Supabase recommends not awaiting other work inside this callback.
            setTimeout(() => {
              if (!cancelled) void fromSession(next);
            }, 0);
          });
          unsubscribe = () => sub.subscription.unsubscribe();
        } catch (err) {
          console.error("Couldn't reach the account service", err);
        }
      }
      if (!cancelled) await fromSession(session);
    }

    void resolve();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [fromSession]);

  const refreshProfile = React.useCallback(async () => {
    const raw = state.rawStore;
    if (!raw) return null;
    const profile = await raw.getProfile();
    setProfile(profile);
    return profile;
  }, [state.rawStore, setProfile]);

  const [unsynced, setUnsynced] = React.useState<{
    count: number;
    decide: (d: UnsyncedChoice) => void;
  } | null>(null);

  const signOut = React.useCallback(async () => {
    if (state.mode === "supabase" && supabaseRef.current) {
      const userId = userIdRef.current;
      const storage = browserStorage();
      const waiting = userId ? pendingFor(storage, userId).length : 0;
      let choice: UnsyncedChoice = "keep";
      if (waiting > 0) {
        choice = await new Promise<UnsyncedChoice>((resolve) =>
          setUnsynced({ count: waiting, decide: resolve }),
        );
        setUnsynced(null);
        if (choice === "stay") return;
      }
      try {
        await supabaseRef.current.auth.signOut();
      } catch (err) {
        // Even if the network call fails, drop the local session view.
        console.error("Sign-out request failed", err);
      }
      clearDemoFlag();
      // Saved reads are this account's data: never leave them for the next person.
      clearReadCache(storage, userId);
      // Unsynced sets stay only if the user chose to keep them. They are tagged
      // with this account's id, so another account on this device never sees or
      // sends them; they sync when this account signs in again.
      if (choice === "discard" && userId) dropUserPending(storage, userId);
      toSignedOut("/login");
      return;
    }
    clearDemoFlag();
    toSignedOut("/");
  }, [state.mode, toSignedOut]);

  const enterDemo = React.useCallback(async () => {
    const store = await startDemo();
    if (state.mode === "supabase") return; // a real session always wins
    await activate(store, null);
  }, [activate, state.mode]);

  const resetDemo = React.useCallback(async () => {
    if (state.mode !== "demo" || !(state.rawStore instanceof LocalDataStore)) return;
    const store = await resetDemoData(state.rawStore);
    await activate(store, null);
  }, [activate, state.mode, state.rawStore]);

  const value = React.useMemo<DataStoreContextValue>(
    () => ({
      status: state.status,
      store: state.store,
      mode: state.mode,
      email: state.email,
      profile: state.profile,
      signedOutRedirect: state.signedOutRedirect,
      refreshProfile,
      signOut,
      enterDemo,
      resetDemo,
    }),
    [state, refreshProfile, signOut, enterDemo, resetDemo],
  );

  return (
    <DataStoreContext.Provider value={value}>
      {children}
      <Dialog
        open={!!unsynced}
        onOpenChange={(o) => {
          if (!o) unsynced?.decide("stay");
        }}
        title="Some sets haven't synced yet"
        description={
          unsynced
            ? `${unsynced.count} ${unsynced.count === 1 ? "change is" : "changes are"} saved only on this device. Stay signed in so ${unsynced.count === 1 ? "it syncs" : "they sync"} when you're back online, or sign out and choose what happens to ${unsynced.count === 1 ? "it" : "them"}.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => unsynced?.decide("stay")}>
              Stay signed in
            </Button>
            <Button variant="secondary" onClick={() => unsynced?.decide("keep")}>
              Sign out, keep for later
            </Button>
            <Button variant="danger" onClick={() => unsynced?.decide("discard")}>
              Sign out and delete
            </Button>
          </>
        }
      />
    </DataStoreContext.Provider>
  );
}

/** Full data-layer state: status, store, mode, profile and session actions. */
export function useDataStore(): DataStoreContextValue {
  const ctx = React.useContext(DataStoreContext);
  if (!ctx) throw new Error("useDataStore must be used inside <DataStoreProvider>.");
  return ctx;
}

/**
 * The ready DataStore. Use in pages under /app, which the shell only renders
 * once the store is ready.
 */
export function useStore(): DataStore {
  const { store } = useDataStore();
  if (!store) throw new Error("The data store isn't ready yet.");
  return store;
}

/** Session-style view of the provider for auth-aware UI. */
export function useSession() {
  const { status, mode, email, signOut } = useDataStore();
  return { status, mode, email, isDemo: mode === "demo", signOut };
}
