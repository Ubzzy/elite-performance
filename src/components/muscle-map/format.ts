/** Display helpers for the muscle map (local dates, no locale data needed). */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** "Mon, Dec 21" for a YYYY-MM-DD local date. */
export function shortDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** Whole days from `iso` to `today` (both YYYY-MM-DD local dates). */
export function daysBetween(iso: string, today: string): number {
  const a = parseIsoDate(iso);
  const b = parseIsoDate(today);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** "Today", "Yesterday", "3 days ago", or a short date beyond two weeks. */
export function relativeDay(iso: string, today: string): string {
  const n = daysBetween(iso, today);
  if (n <= 0) return "Today";
  if (n === 1) return "Yesterday";
  if (n < 14) return `${n} days ago`;
  return shortDate(iso);
}
