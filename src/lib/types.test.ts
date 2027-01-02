import { describe, expect, it } from "vitest";
import {
  DASHBOARD_MODULES,
  DEFAULT_HIDDEN_MODULES,
  effectiveHiddenModules,
  hasDefaultDashboard,
  orderDashboardModules,
  usesStockDashboard,
  withDefaultDashboard,
  type DashboardModule,
} from "./types";

describe("orderDashboardModules", () => {
  it("returns the default order when nothing is saved", () => {
    expect(orderDashboardModules([])).toEqual([...DASHBOARD_MODULES]);
    expect(orderDashboardModules(null)).toEqual([...DASHBOARD_MODULES]);
  });
  it("puts saved modules first and appends the rest in default order", () => {
    const order = orderDashboardModules(["insight", "trend"]);
    expect(order.slice(0, 2)).toEqual(["insight", "trend"]);
    expect(order).toHaveLength(DASHBOARD_MODULES.length);
    expect(new Set(order).size).toBe(order.length);
  });
  it("drops unknown ids and duplicates", () => {
    expect(orderDashboardModules(["weather", "trend", "trend"])[0]).toBe("trend");
  });
});

describe("default dashboard", () => {
  it("hides only known modules and keeps the essentials visible", () => {
    for (const m of DEFAULT_HIDDEN_MODULES) expect(DASHBOARD_MODULES).toContain(m);
    expect(DEFAULT_HIDDEN_MODULES).toEqual(["muscle_map", "trend", "hydration_supplements"]);
    const shown = DASHBOARD_MODULES.filter((m) => !DEFAULT_HIDDEN_MODULES.includes(m));
    expect(shown).toEqual([
      "today_workout",
      "readiness",
      "nutrition",
      "weekly_summary",
      "strength",
      "insight",
    ]);
  });

  it("moves dashboards nobody customised to the current default, and keeps real choices", () => {
    // Never customised: empty, or a default an earlier version stored.
    expect(usesStockDashboard({ hiddenModules: [], dashboardOrder: [] })).toBe(true);
    expect(
      usesStockDashboard({
        hiddenModules: ["hydration_supplements", "strength", "trend"],
        dashboardOrder: [],
      }),
    ).toBe(true);
    expect(effectiveHiddenModules({ hiddenModules: ["trend", "strength", "hydration_supplements"] })).toEqual(
      [...DEFAULT_HIDDEN_MODULES],
    );
    // Customize always saves an order, so any saved order is a real choice.
    const chosen = { hiddenModules: [], dashboardOrder: [...DASHBOARD_MODULES] };
    expect(usesStockDashboard(chosen)).toBe(false);
    expect(effectiveHiddenModules(chosen)).toEqual([]);
    // A hidden set no version used as default is a choice too.
    expect(usesStockDashboard({ hiddenModules: ["insight"], dashboardOrder: [] })).toBe(false);
    expect(effectiveHiddenModules({ hiddenModules: ["insight", "unknown"], dashboardOrder: [] })).toEqual([
      "insight",
    ]);
  });

  it("treats a profile with no saved choice as default", () => {
    expect(hasDefaultDashboard({ hiddenModules: [], dashboardOrder: [] })).toBe(true);
    expect(hasDefaultDashboard({ hiddenModules: null, dashboardOrder: undefined })).toBe(true);
    expect(hasDefaultDashboard({ hiddenModules: ["trend"], dashboardOrder: [] })).toBe(false);
    expect(hasDefaultDashboard({ hiddenModules: [], dashboardOrder: ["insight"] })).toBe(false);
  });

  it("applies the default hidden set only when nothing was chosen", () => {
    const fresh = withDefaultDashboard({ hiddenModules: [], dashboardOrder: [] });
    expect(fresh.hiddenModules).toEqual([...DEFAULT_HIDDEN_MODULES]);
    // A saved order means the user chose to show everything: keep it.
    const chosen = { hiddenModules: [] as DashboardModule[], dashboardOrder: [...DASHBOARD_MODULES] };
    expect(withDefaultDashboard(chosen)).toBe(chosen);
    const hidden = {
      hiddenModules: ["insight"] as DashboardModule[],
      dashboardOrder: [] as DashboardModule[],
    };
    expect(withDefaultDashboard(hidden).hiddenModules).toEqual(["insight"]);
  });

  it("returns a copy so the shared constant is never mutated", () => {
    const empty: DashboardModule[] = [];
    const fresh = withDefaultDashboard({ hiddenModules: [...empty], dashboardOrder: [...empty] });
    fresh.hiddenModules.push("insight");
    expect(DEFAULT_HIDDEN_MODULES).not.toContain("insight");
  });
});
