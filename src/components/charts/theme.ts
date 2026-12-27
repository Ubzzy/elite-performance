/**
 * Shared chart styling. Colours are the app's CSS variables, so charts follow
 * the design tokens. Series colours are used for marks only; text stays in
 * the text tokens. Targets and limits are dashed reference lines in the muted
 * text colour, never a series colour.
 */
export const CHART = {
  accent: "var(--accent-ink)",
  secondary: "var(--secondary)",
  /** Neutral comparison marks (e.g. "plan" bars beside actuals). */
  neutral: "var(--border-strong)",
  grid: "var(--border)",
  axis: "var(--subtle)",
  reference: "var(--muted)",
  surface: "var(--surface)",
  fontSize: 12,
} as const;

export type ChartTone = "accent" | "secondary" | "neutral";

export const toneColor = (tone: ChartTone = "accent"): string => CHART[tone];

export const axisTick = { fill: CHART.axis, fontSize: CHART.fontSize } as const;

/** Compact number for axis ticks: 950 → "950", 12_500 → "12.5K". */
export function compactNumber(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${trimZero(n / 1_000_000)}M`;
  if (abs >= 10_000) return `${trimZero(n / 1_000)}K`;
  return Number.isInteger(n) ? n.toLocaleString("en-US") : trimZero(n);
}

function trimZero(n: number): string {
  return String(Math.round(n * 10) / 10);
}

/** "2026-12-16" → "Dec 16" (no locale/timezone surprises). */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[m - 1]} ${d}`;
}
