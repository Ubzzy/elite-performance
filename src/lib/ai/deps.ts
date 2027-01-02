import "server-only";
/**
 * Production wiring for the coach handlers: env-configured provider, the
 * service-role usage ledger, the profile consent lookup and a per-instance
 * burst limiter. Built lazily per request so env changes in development are
 * picked up; the burst limiter is module-level so it survives between
 * requests on the same instance.
 */
import { getAdminSupabase, getUserFromBearer } from "@/lib/supabase/admin";

import { SupabaseUsageLedger } from "./budget";
import { createBurstLimiter } from "./burst";
import { budgetConfigFromEnv } from "./config";
import type { CoachDeps } from "./handler";
import { createProviderFromEnv } from "./providers";

const burst = createBurstLimiter({ limit: 5, windowMs: 60_000 });

export function getCoachDeps(): CoachDeps {
  const env = process.env;
  const admin = getAdminSupabase();
  const provider = createProviderFromEnv(env);
  return {
    authConfigured: admin !== null,
    verifyToken: (token) => getUserFromBearer(token),
    async getConsent(userId) {
      if (!admin) throw new Error("not configured");
      const { data, error } = await admin
        .from("profiles")
        .select("ai_consent")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw new Error("profile unreadable");
      return (data as { ai_consent?: unknown } | null)?.ai_consent === true;
    },
    provider,
    ledger: admin ? new SupabaseUsageLedger(admin) : null,
    config: budgetConfigFromEnv(env, provider?.model),
    burst,
    log(event, detail) {
      // Event names and coarse codes only: never keys, tokens, questions or replies.
      console.warn(`[coach] ${event}`, detail ?? "");
    },
  };
}
