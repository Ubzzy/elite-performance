/**
 * Plate math: which plates go on each side of the bar for a target weight.
 *
 * Works in the unit the lifter sees (kg or lb); callers convert. Plates come
 * in pairs (one per side). Finds the exact load with the fewest plates; when
 * the exact weight can't be built from the plates available, it says so and
 * gives the nearest loads below and above. Nothing is rounded silently.
 */
import type { UnitSystem } from "@/lib/types";

export interface PlateSetup {
  /** Bar weight in the display unit. */
  bar: number;
  /** Plate sizes available, in the display unit. */
  plates: number[];
  /** Pairs available per size; missing = plenty (10). */
  pairs?: Record<string, number>;
}

export const DEFAULT_SETUPS: Record<UnitSystem, PlateSetup> = {
  metric: { bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
  imperial: { bar: 45, plates: [45, 35, 25, 10, 5, 2.5] },
};

export const BAR_CHOICES: Record<UnitSystem, number[]> = {
  metric: [20, 15, 10],
  imperial: [45, 35, 33, 25, 15],
};

export const PLATE_CHOICES: Record<UnitSystem, number[]> = {
  metric: [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5],
  imperial: [55, 45, 35, 25, 15, 10, 5, 2.5, 1.25],
};

export interface Load {
  /** Total on the bar, bar included. */
  total: number;
  /** Plates on ONE side, heaviest first. */
  perSide: number[];
}

export type PlateResult =
  | { kind: "empty" }
  | { kind: "below-bar"; bar: number }
  | { kind: "bar-only"; bar: number }
  | { kind: "exact"; load: Load }
  | { kind: "inexact"; target: number; below: Load | null; above: Load | null };

const STEP = 0.05; // resolution: fine enough for 1.25 / 0.5 / 2.5 plates and kg↔lb display values
const toUnits = (x: number) => Math.round(x / STEP);
const fromUnits = (u: number) => Math.round(u * STEP * 100) / 100;

/**
 * Fewer plates wins; on a tie, the heaviest plates first (how lifters load a
 * bar: 45 + 25 rather than 35 + 35).
 */
function better(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return a.length < b.length;
  const x = [...a].sort((p, q) => q - p);
  const y = [...b].sort((p, q) => q - p);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! > y[i]!;
  return false;
}

/**
 * Per-side totals reachable with the plates available, each with the fewest
 * plates that make it. Bounded knapsack over plate counts.
 */
function reachable(setup: PlateSetup, maxSideUnits: number): Map<number, number[]> {
  const sizes = [...new Set(setup.plates.filter((p) => p > 0))].sort((a, b) => b - a);
  let best = new Map<number, number[]>([[0, []]]);
  for (const size of sizes) {
    const u = toUnits(size);
    const limit = setup.pairs?.[String(size)] ?? 10;
    const next = new Map(best);
    for (const [sum, plates] of best) {
      for (let k = 1; k <= limit; k++) {
        const s = sum + u * k;
        if (s > maxSideUnits) break;
        const candidate = [...plates, ...Array<number>(k).fill(size)];
        const cur = next.get(s);
        if (!cur || better(candidate, cur)) next.set(s, candidate);
      }
    }
    best = next;
  }
  return best;
}

export function platesFor(target: number | null, setup: PlateSetup): PlateResult {
  if (target === null || !Number.isFinite(target) || target <= 0) return { kind: "empty" };
  const bar = setup.bar;
  if (toUnits(target) < toUnits(bar)) return { kind: "below-bar", bar };
  if (toUnits(target) === toUnits(bar)) return { kind: "bar-only", bar };

  const sideTarget = toUnits(target - bar) / 2;
  const heaviest = Math.max(0, ...setup.plates);
  const maxSide = Math.ceil(sideTarget) + toUnits(heaviest);
  const options = reachable(setup, maxSide);
  const load = (sideUnits: number): Load => ({
    total: fromUnits(toUnits(bar) + 2 * sideUnits),
    perSide: [...(options.get(sideUnits) ?? [])].sort((a, b) => b - a),
  });

  if (Number.isInteger(sideTarget) && options.has(sideTarget))
    return { kind: "exact", load: load(sideTarget) };

  let below: number | null = null;
  let above: number | null = null;
  for (const side of options.keys()) {
    if (side < sideTarget && (below === null || side > below)) below = side;
    if (side > sideTarget && (above === null || side < above)) above = side;
  }
  return {
    kind: "inexact",
    target,
    below: below === null ? null : load(below),
    above: above === null ? null : load(above),
  };
}

/** "2 × 45, 10" style text for one side. */
export function describeSide(perSide: number[]): string {
  const groups: [number, number][] = [];
  for (const p of perSide) {
    const last = groups[groups.length - 1];
    if (last && last[0] === p) last[1]++;
    else groups.push([p, 1]);
  }
  return groups.map(([p, n]) => (n > 1 ? `${n} × ${formatPlate(p)}` : formatPlate(p))).join(", ");
}

export function formatPlate(p: number): string {
  return Number.isInteger(p) ? String(p) : String(Math.round(p * 100) / 100);
}

// --- remembered on this device ---------------------------------------------------

const KEY = (units: UnitSystem) => `ep-plates:${units}`;

export function loadSetup(
  units: UnitSystem,
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
): PlateSetup {
  try {
    const raw = storage?.getItem(KEY(units));
    if (raw) {
      const s = JSON.parse(raw) as Partial<PlateSetup>;
      if (
        typeof s.bar === "number" &&
        Array.isArray(s.plates) &&
        s.plates.every((p) => typeof p === "number")
      )
        return { bar: s.bar, plates: s.plates };
    }
  } catch {
    /* fall back to defaults */
  }
  return DEFAULT_SETUPS[units];
}

export function saveSetup(
  units: UnitSystem,
  setup: PlateSetup,
  storage: Pick<Storage, "setItem"> | null = safeStorage(),
): void {
  try {
    storage?.setItem(KEY(units), JSON.stringify({ bar: setup.bar, plates: setup.plates }));
  } catch {
    /* storage blocked: lasts until reload */
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}
