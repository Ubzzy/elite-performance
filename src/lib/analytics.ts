/**
 * Visitor counts, through Vercel Web Analytics: no cookies, totals only, and
 * the script comes from this site's own address. It runs only on the live host.
 *
 * What people do inside the app (setup finished, first and second workout) is
 * never sent anywhere: those are counted as totals from the database.
 */
import { LIVE_HOST } from "@/lib/brand";
import { cleanSource } from "@/lib/signup-source";

export const ANALYTICS_SRC = "/_vercel/insights/script.js";

export function analyticsAllowed(env: {
  production: boolean;
  hostname: string;
  protocol: string;
  automated: boolean;
}): boolean {
  return env.production && !env.automated && env.protocol === "https:" && env.hostname === LIVE_HOST;
}

/**
 * The address that may be counted. Every page under /app is sent as /app, so
 * nobody can tell which health page was opened, and the query and hash are
 * dropped (a password-reset link carries a one-time token there). Only ?from=,
 * the name of the post that linked here, is kept.
 */
export function countedUrl(href: string): string | null {
  try {
    const url = new URL(href);
    const path = url.pathname === "/app" || url.pathname.startsWith("/app/") ? "/app" : url.pathname;
    const from = cleanSource(url.searchParams.get("from"));
    return `${url.origin}${path}${from ? `?from=${from}` : ""}`;
  } catch {
    return null;
  }
}
