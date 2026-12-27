import type { DashboardModule } from "@/lib/types";

/**
 * Dashboard grid layout.
 *
 * Decision on reordering: the user may move every module, including
 * "Today's training", anywhere in the order. Instead of pinning the hero
 * first, each module has a preferred width and the grid is packed row by row
 * in the user's order. A row that can't take the next module is closed and its
 * spare columns are shared out among the modules already in it, so there are
 * never empty holes and a module that ends up alone in a row spans the full
 * width. "Today's training" is always at least hero-sized (8 of 12 columns), so
 * it stays prominent wherever it lands. Visual order always equals DOM order
 * (no grid-flow-dense), which keeps keyboard focus order and reading order
 * the same as what people see. Phones use two columns so the two small
 * status cards (readiness and nutrition) sit side by side; every other module
 * takes the full width.
 */

/** Preferred span on the 12-column desktop grid. */
const LG_SPAN: Record<DashboardModule, number> = {
  today_workout: 8,
  readiness: 4,
  weekly_summary: 4,
  // Body map and chips sit side by side, which needs the width.
  muscle_map: 8,
  nutrition: 4,
  hydration_supplements: 4,
  strength: 4,
  trend: 8,
  insight: 4,
};

/** Preferred span on the 2-column tablet grid. */
const MD_SPAN: Record<DashboardModule, number> = {
  today_workout: 2,
  readiness: 1,
  weekly_summary: 1,
  muscle_map: 2,
  nutrition: 1,
  hydration_supplements: 1,
  strength: 1,
  trend: 2,
  insight: 1,
};

/** Preferred span on the 2-column phone grid: only the two status cards share a row. */
const SM_SPAN: Record<DashboardModule, number> = {
  today_workout: 2,
  readiness: 1,
  weekly_summary: 2,
  muscle_map: 2,
  nutrition: 1,
  hydration_supplements: 2,
  strength: 2,
  trend: 2,
  insight: 2,
};

/**
 * Pack items into rows of `columns` and stretch each row to fill it.
 * Returns the final span of each item, in input order.
 */
export function packRows(spans: readonly number[], columns: number): number[] {
  const out: number[] = [];
  let row: number[] = [];
  let used = 0;
  const close = () => {
    if (row.length === 0) return;
    const leftover = columns - used;
    const share = Math.floor(leftover / row.length);
    let extra = leftover - share * row.length;
    // Spare columns go evenly; any remainder goes to the widest (then first) items.
    const order = row.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s || a.i - b.i);
    const grown = row.map((s) => s + share);
    for (const { i } of order) {
      if (extra === 0) break;
      grown[i] += 1;
      extra -= 1;
    }
    out.push(...grown);
    row = [];
    used = 0;
  };
  for (const raw of spans) {
    const s = Math.max(1, Math.min(columns, Math.round(raw)));
    if (used + s > columns) close();
    row.push(s);
    used += s;
  }
  close();
  return out;
}

// Literal class names so Tailwind generates them.
const LG_CLASS: Record<number, string> = {
  1: "lg:col-span-1",
  2: "lg:col-span-2",
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  5: "lg:col-span-5",
  6: "lg:col-span-6",
  7: "lg:col-span-7",
  8: "lg:col-span-8",
  9: "lg:col-span-9",
  10: "lg:col-span-10",
  11: "lg:col-span-11",
  12: "lg:col-span-12",
};

const MD_CLASS: Record<number, string> = { 1: "md:col-span-1", 2: "md:col-span-2" };
const SM_CLASS: Record<number, string> = { 1: "col-span-1", 2: "col-span-2" };

/** Grid classes for the module container. */
export const DASHBOARD_GRID = "grid grid-cols-2 gap-4 lg:grid-cols-12 lg:gap-6";

/** Column-span classes for each module, in the given (visible) order. */
export function moduleSpans(modules: readonly DashboardModule[]): Map<DashboardModule, string> {
  const lg = packRows(
    modules.map((m) => LG_SPAN[m]),
    12,
  );
  const md = packRows(
    modules.map((m) => MD_SPAN[m]),
    2,
  );
  const sm = packRows(
    modules.map((m) => SM_SPAN[m]),
    2,
  );
  return new Map(modules.map((m, i) => [m, `${SM_CLASS[sm[i]]} ${MD_CLASS[md[i]]} ${LG_CLASS[lg[i]]}`]));
}

/** The final desktop span of each module (exported for tests). */
export function desktopSpans(modules: readonly DashboardModule[]): number[] {
  return packRows(
    modules.map((m) => LG_SPAN[m]),
    12,
  );
}
