/**
 * Which line the sync banner under the header shows. On the workout screen
 * (`hidden`), only a clash with another device shows: the workout has its own
 * offline line, and a refused set is marked Not saved on its own row and fixed
 * there, so the logger, which holds the set in memory, never re-sends an old value.
 */
export type SyncBannerKind = "conflict" | "refused" | "offline" | "waiting" | null;

export function syncBannerKind(s: {
  conflicts: number;
  refused: number;
  waiting: number;
  online: boolean;
  hidden: boolean;
}): SyncBannerKind {
  if (s.conflicts > 0) return "conflict";
  if (s.hidden) return null;
  if (s.refused > 0) return "refused";
  if (!s.online) return "offline";
  if (s.waiting > 0) return "waiting";
  return null;
}
