/** Y-axis scale helpers for the progress charts (pure, no React). */
import { compactNumber } from "@/components/charts/theme";

// ---------------------------------------------------------------------------
// Ticks
// ---------------------------------------------------------------------------

export interface NiceScale {
  domain: [number, number];
  ticks: number[];
  /** Decimal places that keep every tick label distinct. */
  decimals: number;
}

/**
 * Evenly spaced, distinct ticks covering [min, max] with a 1/2/2.5/5 × 10^k
 * step. `zero` anchors the scale at 0 (bars must start at a baseline).
 */
export function niceScale(values: number[], opts: { zero?: boolean; count?: number } = {}): NiceScale {
  const finite = values.filter((v) => Number.isFinite(v));
  let min = finite.length ? Math.min(...finite) : 0;
  let max = finite.length ? Math.max(...finite) : 1;
  if (opts.zero) min = Math.min(0, min);
  if (max === min) {
    const pad = Math.max(Math.abs(max) * 0.02, 1);
    max += pad;
    min = opts.zero ? min : min - pad;
  }
  const count = opts.count ?? 4;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag) as number;
  const lo = opts.zero && min >= 0 ? 0 : Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  const stepDecimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const decimals = Number.isInteger(Math.round(step * 10 ** stepDecimals * 1e6) / 1e6)
    ? stepDecimals
    : stepDecimals + 1;
  return { domain: [lo, hi], ticks, decimals: Math.min(decimals, 2) };
}

export function tickText(v: number, decimals: number): string {
  if (Math.abs(v) >= 10_000) return compactNumber(v);
  return decimals > 0 ? v.toFixed(decimals) : compactNumber(Math.round(v));
}
