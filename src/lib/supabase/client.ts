/**
 * Browser-side Supabase client.
 *
 * Uses only the public URL and the publishable key (or the legacy anon key),
 * which are safe to ship to the browser because row-level security in
 * PostgreSQL is what restricts each user to their own rows. A secret or
 * service-role key put in a public variable by mistake is refused.
 *
 * The env vars are read through direct `process.env.NEXT_PUBLIC_…` property
 * access so Next.js can inline them at build time.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { safePublicKey } from "./keys";

/** NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, or the legacy NEXT_PUBLIC_SUPABASE_ANON_KEY. */
function publicKey(): string | null {
  return safePublicKey(
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

/** True when the URL and a safe public key are present (otherwise the app runs in demo mode). */
export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && publicKey());
}

let browserClient: SupabaseClient | null = null;

/**
 * Lazily created singleton with a persisted, auto-refreshing session.
 * Throws a clear error when Supabase is not configured; callers should check
 * isSupabaseConfigured() first and fall back to demo mode.
 */
export function getBrowserSupabase(): SupabaseClient {
  if (browserClient) return browserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = publicKey();
  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY " +
        "(see .env.example), or use demo mode.",
    );
  }
  browserClient = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  });
  return browserClient;
}
