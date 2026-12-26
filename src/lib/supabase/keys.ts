/**
 * Checks on Supabase API keys before they are used.
 *
 * Supabase has two key families: the newer `sb_publishable_…` / `sb_secret_…`
 * keys and the legacy JWT `anon` / `service_role` keys. Both work with
 * supabase-js. The browser must only ever get a low-privilege key, so a
 * secret or service-role key in a public variable is refused, and the server
 * refuses a publishable or anon key where it needs elevated access.
 */

export type KeyKind = "publishable" | "secret" | "anon" | "service_role" | "unknown";

function jwtRole(key: string): string | null {
  const parts = key.split(".");
  if (parts.length !== 3) return null;
  try {
    const json = JSON.parse(
      typeof atob === "function"
        ? atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
        : Buffer.from(parts[1], "base64url").toString("utf8"),
    ) as { role?: unknown };
    return typeof json.role === "string" ? json.role : null;
  } catch {
    return null;
  }
}

export function keyKind(key: string | null | undefined): KeyKind {
  const k = (key ?? "").trim();
  if (k.startsWith("sb_publishable_")) return "publishable";
  if (k.startsWith("sb_secret_")) return "secret";
  const role = jwtRole(k);
  if (role === "anon") return "anon";
  if (role === "service_role") return "service_role";
  return "unknown";
}

/** The public (browser) key, or null when it's missing or must not reach a browser. */
export function safePublicKey(key: string | null | undefined): string | null {
  const k = (key ?? "").trim();
  if (!k) return null;
  const kind = keyKind(k);
  return kind === "secret" || kind === "service_role" ? null : k;
}

/** The server key, or null when it's missing or can't bypass row-level security. */
export function safeServerKey(key: string | null | undefined): string | null {
  const k = (key ?? "").trim();
  if (!k) return null;
  const kind = keyKind(k);
  return kind === "publishable" || kind === "anon" ? null : k;
}
