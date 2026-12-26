import { describe, expect, it } from "vitest";
import { DASHBOARD_MODULES, orderDashboardModules } from "./types";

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
