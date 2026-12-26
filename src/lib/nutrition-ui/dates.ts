/**
 * Small calendar helpers for the nutrition / recovery / supplements screens.
 * All dates are local ISO dates (YYYY-MM-DD), matching `toIsoDate` in the store.
 */

/** Parse a local ISO date at local noon (noon avoids DST edge cases). */
export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

function fmt(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Shift a local ISO date by whole days. */
export function addDays(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return fmt(d);
}

/** "Today", "Yesterday", "Tomorrow", otherwise e.g. "Mon 21 Dec". */
export function relativeDayLabel(iso: string, today: string): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, -1)) return "Yesterday";
  if (iso === addDays(today, 1)) return "Tomorrow";
  return shortDate(iso);
}

/** e.g. "Mon 21 Dec" (the user's locale decides the order). */
export function shortDate(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** e.g. "21 Dec" for chart axes. */
export function dayMonth(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
