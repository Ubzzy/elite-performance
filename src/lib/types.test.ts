import { describe, expect, it } from "vitest";
import {
  DASHBOARD_MODULES,
  DEFAULT_HIDDEN_MODULES,
  hasDefaultDashboard,
  orderDashboardModules,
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
    expect(DEFAULT_HIDDEN_MODULES).toEqual(["hydration_supplements", "strength", "trend"]);
    const shown = DASHBOARD_MODULES.filter((m) => !DEFAULT_HIDDEN_MODULES.includes(m));
    expect(shown).toEqual([
      "today_workout",
      "readiness",
      "weekly_summary",
      "muscle_map",
      "nutrition",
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
