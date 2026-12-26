import "server-only";
/**
 * Server-only Supabase helpers.
 *
 * The service-role key bypasses row-level security, so it is used only for
 * writes users must not be able to make themselves (the AI usage ledger and
 * cache) and for validating access tokens. `import "server-only"` makes the
 * Next.js build fail if a client component ever imports this module.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { safeServerKey } from "./keys";

let adminClient: SupabaseClient | null | undefined;

/**
 * Elevated client, or null when the URL or server key is not configured.
 * The key is SUPABASE_SECRET_KEY (`sb_secret_…`) or the legacy
 * SUPABASE_SERVICE_ROLE_KEY; a publishable or anon key is refused here.
 */
export function getAdminSupabase(): SupabaseClient | null {
  if (adminClient !== undefined) return adminClient;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = safeServerKey(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceKey) {
    adminClient = null;
    return null;
  }
  adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient;
}

/** Extracts the token from an `Authorization: Bearer <token>` header value. */
export function bearerToken(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

/**
 * Validates a Supabase access token with the Auth server and returns the
 * user id, or null when the token is missing, invalid, expired, or Supabase
 * is not configured. Accepts either a raw token or a full "Bearer …" header.
 */
export async function getUserFromBearer(token: string | null | undefined): Promise<string | null> {
  const raw = token ? (bearerToken(token) ?? token.trim()) : "";
  if (!raw) return null;
  const admin = getAdminSupabase();
  if (!admin) return null;
  try {
    const { data, error } = await admin.auth.getUser(raw);
    if (error || !data?.user) return null;
    return data.user.id;
  } catch {
    return null;
  }
}
