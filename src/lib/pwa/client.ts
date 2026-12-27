"use client";

/**
 * Browser-side PWA state: service worker registration and updates, and the
 * install prompt. One small store shared by the update notice, the install
 * banner and Settings through useSyncExternalStore.
 *
 * The worker registers only in production builds. It stays off when:
 * - NEXT_PUBLIC_SW is "off" at build time (kill switch: existing workers are
 *   unregistered and their caches deleted on the next visit), or
 * - the browser is driven by automation (navigator.webdriver), unless the
 *   page sets localStorage "ep-sw" to "on" (the offline end-to-end test does),
 * - or localStorage "ep-sw" is "off" (a per-device switch for debugging).
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface PwaState {
  /** A new version is installed and waiting for the user to reload. */
  updateReady: boolean;
  /** Chromium's install prompt is available. */
  canPrompt: boolean;
  /** Already running as an installed app. */
  standalone: boolean;
  /** iPhone or iPad Safari, where install is Share → Add to Home Screen. */
  ios: boolean;
  /** The worker controls this page (offline pages are available). */
  offlineReady: boolean;
}

const SW_FLAG = "ep-sw";
let state: PwaState = {
  updateReady: false,
  canPrompt: false,
  standalone: false,
  ios: false,
  offlineReady: false,
};
const listeners = new Set<() => void>();
let registration: ServiceWorkerRegistration | null = null;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let reloadRequested = false;
let started = false;

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function getSnapshot(): PwaState {
  return state;
}
const SERVER_STATE: PwaState = state;
export function getServerSnapshot(): PwaState {
  return SERVER_STATE;
}

function flag(): string | null {
  try {
    return window.localStorage.getItem(SW_FLAG);
  } catch {
    return null;
  }
}

export function serviceWorkerWanted(
  env: { nodeEnv?: string; killSwitch?: string },
  nav: { webdriver?: boolean },
  local: string | null,
): boolean {
  if (env.nodeEnv !== "production") return false;
  if (env.killSwitch === "off") return false;
  if (local === "off") return false;
  if (nav.webdriver && local !== "on") return false;
  return true;
}

async function turnOff() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map((r) => r.unregister()));
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith("ep-")).map((k) => caches.delete(k)));
}

function watch(reg: ServiceWorkerRegistration) {
  registration = reg;
  const markWaiting = () => {
    if (reg.waiting && navigator.serviceWorker.controller) set({ updateReady: true });
  };
  markWaiting();
  reg.addEventListener("updatefound", () => {
    const next = reg.installing;
    next?.addEventListener("statechange", () => {
      if (next.state === "installed") markWaiting();
      if (next.state === "activated") set({ offlineReady: true });
    });
  });
}

/** Starts the worker and install-prompt listeners once per page load. */
export function startPwa(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  set({ standalone, ios });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    set({ canPrompt: true });
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    set({ canPrompt: false, standalone: true });
  });

  if (!("serviceWorker" in navigator)) return;
  const wanted = serviceWorkerWanted(
    { nodeEnv: process.env.NODE_ENV, killSwitch: process.env.NEXT_PUBLIC_SW },
    { webdriver: navigator.webdriver },
    flag(),
  );
  if (!wanted) {
    if (process.env.NEXT_PUBLIC_SW === "off" || flag() === "off") void turnOff().catch(() => undefined);
    return;
  }
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloadRequested) window.location.reload();
    else set({ offlineReady: true });
  });
  if (navigator.serviceWorker.controller) set({ offlineReady: true });
  navigator.serviceWorker
    .register("/sw.js", { scope: "/" })
    .then((reg) => {
      watch(reg);
      // Look for a new version when the app comes back to the foreground.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void reg.update().catch(() => undefined);
      });
    })
    .catch((err: unknown) => console.warn("Service worker registration failed", err));
}

/** Activates the waiting version and reloads once it takes over. */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (!waiting) {
    window.location.reload();
    return;
  }
  reloadRequested = true;
  waiting.postMessage({ type: "SKIP_WAITING" });
}

/** Shows Chromium's install dialog. Returns true if the user accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const e = deferredPrompt;
  deferredPrompt = null;
  set({ canPrompt: false });
  await e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === "accepted";
}
