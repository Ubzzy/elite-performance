import { test, type Page } from "@playwright/test";

import { enterDemo } from "./helpers";

// Dashboard pictures for design review: dark and light, a training day, a rest
// day, and a new account (a plan, nothing logged yet). Writes
// screenshots/<project>/scene-<theme>-<case>.png. Run with SCENE=1.
test.skip(!process.env.SCENE, "design pictures only when SCENE=1");

const CASES = [
  { name: "training", at: "2026-12-28T09:00:00" }, // a Monday: a training day in the demo plan
  { name: "rest", at: "2026-12-27T09:00:00" }, // a Sunday: a rest day
  { name: "new", at: "2026-12-28T09:00:00", empty: true },
] as const;

async function emptyHistory(page: Page) {
  await page.evaluate(() => {
    const doc = JSON.parse(window.localStorage.getItem("ep-demo-v1") ?? "{}");
    for (const k of ["sessions", "sets", "bodyMetrics", "foodEntries", "dailyLogs", "recoveryCheckins"])
      doc[k] = [];
    window.localStorage.setItem("ep-demo-v1", JSON.stringify(doc));
  });
}

for (const colorScheme of ["dark", "light"] as const)
  for (const c of CASES)
    test(`dashboard scene: ${colorScheme}, ${c.name}`, async ({ page }, info) => {
      await page.clock.setFixedTime(new Date(c.at));
      await page.emulateMedia({ colorScheme });
      await enterDemo(page);
      if ("empty" in c) {
        await emptyHistory(page);
        await page.goto("/app");
      }
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `screenshots/${info.project.name}/scene-${colorScheme}-${c.name}.png` });
    });
