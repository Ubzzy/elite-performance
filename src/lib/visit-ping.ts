/**
 * Visit notice: when someone opens the live site, a one-line note goes to the
 * owner's own site (delawala.net/api/visit), like his other projects. It carries
 * only the site name, the page path, the referring site's origin and whether the
 * address had ?me (his own visits). Every page under /app is sent as "/app", so
 * no record id, and nothing about which health page was opened, leaves the app.
 * Nothing about accounts, workouts, food or health is ever sent.
 */
export const VISIT_URL = "https://delawala.net/api/visit";
export const VISIT_SITE = "ELITE PERFORMANCE";
/** Only the production site sends; dev, CI, tests and Vercel previews never do. */
export const LIVE_HOST = "elite-performance-ashy.vercel.app";

export interface VisitPayload {
  site: string;
  page: string;
  ref: string;
  me: boolean;
}

/** The path that may leave the app: never the query or hash, and /app pages collapsed. */
export function visitPage(pathname: string): string {
  const path = (pathname || "/").split(/[?#]/)[0] || "/";
  if (path === "/app" || path.startsWith("/app/")) return "/app";
  return path.slice(0, 100);
}

/** The referrer's origin only, and nothing for a move within this site. */
export function visitRef(referrer: string, ownOrigin: string): string {
  try {
    const origin = new URL(referrer).origin;
    return origin === "null" || origin === ownOrigin ? "" : origin;
  } catch {
    return "";
  }
}

/** True when the query has a `me` key (?me, ?me=1, &me). */
export function isOwnerVisit(search: string): boolean {
  return /[?&]me(=|&|$)/.test(search || "");
}

/** The note to send for this page load, or null when nothing should be sent. */
export function buildVisit(env: {
  production: boolean;
  hostname: string;
  protocol: string;
  origin: string;
  pathname: string;
  search: string;
  referrer: string;
  automated: boolean;
}): VisitPayload | null {
  if (!env.production || env.automated) return null;
  if (env.hostname !== LIVE_HOST || env.protocol !== "https:") return null;
  return {
    site: VISIT_SITE,
    page: visitPage(env.pathname),
    ref: visitRef(env.referrer, env.origin),
    me: isOwnerVisit(env.search),
  };
}

/** Sends the note without delaying the page; any failure is silent. */
export function sendVisit(payload: VisitPayload): void {
  try {
    const body = JSON.stringify(payload);
    const sent =
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon(VISIT_URL, new Blob([body], { type: "text/plain" }));
    if (!sent) {
      void fetch(VISIT_URL, { method: "POST", body, mode: "no-cors", keepalive: true }).catch(
        () => undefined,
      );
    }
  } catch {
    /* best effort */
  }
}
