import { describe, expect, it } from "vitest";

import { DASHBOARD_MODULES, DEFAULT_HIDDEN_MODULES } from "@/lib/types";

import { desktopSpans, moduleSpans, packRows } from "./layout";

describe("packRows", () => {
  it("fills every row exactly, without holes", () => {
    expect(packRows([8, 4, 12, 4, 4, 4], 12)).toEqual([8, 4, 12, 4, 4, 4]);
    // A lone module takes the full row; spare columns are shared out.
    expect(packRows([8], 12)).toEqual([12]);
    expect(packRows([4, 4, 8], 12)).toEqual([6, 6, 12]);
    expect(packRows([4, 8, 4], 12)).toEqual([4, 8, 12]);
    expect(packRows([1, 1, 2, 1], 2)).toEqual([1, 1, 2, 2]);
  });

  it("sums each row to the column count", () => {
    const spans = packRows([4, 8, 12, 4, 4, 4, 4, 8, 4, 4], 12);
    let row = 0;
    for (const s of spans) {
      row += s;
      expect(row).toBeLessThanOrEqual(12);
      if (row === 12) row = 0;
    }
    expect(row).toBe(0);
  });
});

describe("dashboard layout", () => {
  it("puts today's training and readiness side by side in the default order", () => {
    const spans = desktopSpans(DASHBOARD_MODULES);
    expect(spans.slice(0, 2)).toEqual([8, 4]);
    // The default order packs into full rows with no stretched orphans.
    expect(spans).toEqual([8, 4, 4, 4, 4, 4, 8, 8, 4]);
  });

  it("packs the default visible set into full rows", () => {
    const shown = DASHBOARD_MODULES.filter((m) => !DEFAULT_HIDDEN_MODULES.includes(m));
    // today + readiness | nutrition + this week + records | insight (full width)
    expect(desktopSpans(shown)).toEqual([8, 4, 4, 4, 4, 12]);
    // Without records (hidden when there are none): three equal cards in row two.
    expect(desktopSpans(shown.filter((m) => m !== "strength"))).toEqual([8, 4, 4, 4, 4]);
  });

  it("puts readiness and nutrition side by side on phones and everything else full width", () => {
    const shown = DASHBOARD_MODULES.filter((m) => !DEFAULT_HIDDEN_MODULES.includes(m));
    const map = moduleSpans(shown);
    expect(map.get("readiness")).toMatch(/^col-span-1 /);
    expect(map.get("nutrition")).toMatch(/^col-span-1 /);
    for (const m of ["today_workout", "weekly_summary", "strength", "insight"] as const) {
      expect(map.get(m)).toMatch(/^col-span-2 /);
    }
    // A lone half-width card stretches instead of leaving a hole.
    expect(moduleSpans(["readiness", "today_workout"]).get("readiness")).toMatch(/^col-span-2 /);
  });

  it("keeps today's training at least hero-sized wherever it is moved", () => {
    const order = [...DASHBOARD_MODULES.filter((m) => m !== "today_workout"), "today_workout" as const];
    const spans = desktopSpans(order);
    expect(spans[spans.length - 1]).toBeGreaterThanOrEqual(8);
  });

  it("returns a class for every module", () => {
    const map = moduleSpans(DASHBOARD_MODULES);
    for (const m of DASHBOARD_MODULES)
      expect(map.get(m)).toMatch(/^col-span-\d md:col-span-\d+ lg:col-span-\d+$/);
  });
});
