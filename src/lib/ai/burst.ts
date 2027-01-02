/**
 * Per-user burst limiter (sliding window, in memory).
 *
 * Best-effort only: on serverless platforms each instance has its own memory
 * and instances come and go, so this is an extra guard against rapid-fire
 * requests, not the real cap. The durable caps live in the usage ledger
 * (src/lib/ai/budget.ts).
 */
export interface BurstLimiter {
  /** Records an attempt and returns false when the user is over the limit. */
  take(userId: string, now: number): boolean;
}

export function createBurstLimiter(
  opts: { limit?: number; windowMs?: number; maxKeys?: number } = {},
): BurstLimiter {
  const limit = opts.limit ?? 5;
  const windowMs = opts.windowMs ?? 60_000;
  const maxKeys = opts.maxKeys ?? 10_000;
  const hits = new Map<string, number[]>();

  return {
    take(userId, now) {
      const since = now - windowMs;
      const recent = (hits.get(userId) ?? []).filter((t) => t > since);
      if (recent.length >= limit) {
        hits.set(userId, recent);
        return false;
      }
      recent.push(now);
      hits.delete(userId); // re-insert so Map order tracks recency
      hits.set(userId, recent);
      if (hits.size > maxKeys) {
        const oldest = hits.keys().next().value;
        if (oldest !== undefined) hits.delete(oldest);
      }
      return true;
    },
  };
}
