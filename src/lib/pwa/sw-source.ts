/**
 * Source of the service worker served at /sw.js (see src/app/sw.js/route.ts).
 *
 * Kept as plain ES2017 in a string so it ships exactly as written: no bundler
 * runtime, no imports. The build version is injected so every deploy produces
 * a byte-different worker, which is what makes the browser install the update.
 *
 * Strategy
 * - Hashed build files, fonts, icons and landing screens: cache first.
 * - Page navigations: network first with a short timeout, falling back to the
 *   cached copy of that page, then to /offline. Pages are static shells (no
 *   user data is rendered on the server), so a cached page is the same for
 *   every account.
 * - Never handled: other origins (Supabase auth and data), /api/* (the coach),
 *   React Server Component fetches, and anything that isn't GET.
 */

/** Pages stored at install so the app opens with no signal. */
export const PRECACHE_PAGES = [
  "/",
  "/offline",
  "/login",
  "/demo",
  "/app",
  "/app/training",
  "/app/training/workout",
  "/app/training/history",
  "/app/training/library",
  "/app/nutrition",
  "/app/recovery",
  "/app/progress",
  "/app/review",
  "/app/settings",
  "/app/coach",
] as const;

export function serviceWorkerSource(version: string): string {
  return `/* ELITE PERFORMANCE service worker, build ${version} */
"use strict";
const VERSION = ${JSON.stringify(version)};
const STATIC_CACHE = "ep-static-" + VERSION;
const PAGE_CACHE = "ep-pages-" + VERSION;
const PAGES = ${JSON.stringify(PRECACHE_PAGES)};
const NAV_TIMEOUT_MS = 3500;
const ASSET_RE = /\\/_next\\/static\\/[^"'\\s)\\\\]+/g;

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/screens/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/apple-icon.png" ||
    url.pathname === "/manifest.webmanifest"
  );
}

function cacheable(response) {
  return response && response.ok && response.type === "basic";
}

async function precache() {
  const pages = await caches.open(PAGE_CACHE);
  const assets = await caches.open(STATIC_CACHE);
  const found = new Set();
  await Promise.all(
    PAGES.map(async (path) => {
      try {
        const res = await fetch(path, { cache: "reload", credentials: "same-origin" });
        if (!cacheable(res)) return;
        const html = await res.clone().text();
        await pages.put(path, res);
        for (const m of html.match(ASSET_RE) || []) found.add(m);
      } catch (e) {
        /* a page that fails now is cached on its next visit */
      }
    }),
  );
  await Promise.all(
    [...found].map(async (path) => {
      try {
        if (await assets.match(path)) return;
        const res = await fetch(path, { credentials: "same-origin" });
        if (cacheable(res)) await assets.put(path, res);
      } catch (e) {}
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("ep-") && k !== STATIC_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data && event.data.type === "VERSION" && event.ports[0]) event.ports[0].postMessage(VERSION);
});

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request, { ignoreSearch: false });
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) cache.put(request, res.clone());
  return res;
}

async function pageFromCache(url) {
  const cache = await caches.open(PAGE_CACHE);
  return (
    (await cache.match(url.pathname, { ignoreSearch: true })) ||
    (await cache.match(url.pathname.replace(/\\/$/, "") || "/", { ignoreSearch: true })) ||
    (await cache.match("/offline"))
  );
}

async function networkFirstPage(request, url) {
  const cache = await caches.open(PAGE_CACHE);
  const network = fetch(request).then((res) => {
    if (cacheable(res) && !res.redirected) cache.put(url.pathname, res.clone());
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS));
  try {
    const first = await Promise.race([network, timeout]);
    if (first) return first;
    const cached = await pageFromCache(url);
    if (cached) {
      network.catch(() => {});
      return cached;
    }
    return await network;
  } catch (e) {
    const cached = await pageFromCache(url);
    if (cached) return cached;
    return new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname === "/sw.js") return;
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request, url));
    return;
  }
  if (isStaticAsset(url)) event.respondWith(cacheFirst(request));
});
`;
}
