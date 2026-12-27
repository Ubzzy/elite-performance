import { mkdirSync, writeFileSync } from "node:fs";

import { test, type Page } from "@playwright/test";

import { enterDemo } from "./helpers";

// Dashboard pictures for design review: dark and light, a push, pull and legs
// day, a rest day, and a new account (a plan, nothing logged yet). The phone
// project also takes a short phone (640 px tall). Writes
// screenshots/<project>/scene-<theme>-<case>.png, and where the date and the
// greeting sit (for measuring contrast on the picture) in scene-<...>.json.
// Run with SCENE=1.
test.skip(!process.env.SCENE, "design pictures only when SCENE=1");

const CASES = [
  { name: "training", at: "2026-12-28T09:00:00" }, // Monday: chest, side delts and triceps (push)
  { name: "pull", at: "2026-12-29T09:00:00" }, // Tuesday: back, rear delts and biceps
  { name: "legs", at: "2026-12-30T09:00:00" }, // Wednesday: legs and abs
  { name: "rest", at: "2026-12-27T09:00:00" }, // Sunday: a rest day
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

async function shoot(page: Page, file: string) {
  await page.screenshot({ path: `${file}.png` });
  const boxes = await page.evaluate(() => {
    const h1 = document.querySelector("main h1");
    const eyebrow = h1?.parentElement?.querySelector("p, span, div");
    const box = (el: Element | null | undefined) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, color: getComputedStyle(el).color };
    };
    return { dpr: window.devicePixelRatio, greeting: box(h1), date: box(eyebrow) };
  });
  writeFileSync(`${file}.json`, JSON.stringify(boxes));
}

for (const colorScheme of ["dark", "light"] as const)
  for (const c of CASES)
    test(`dashboard scene: ${colorScheme}, ${c.name}`, async ({ page }, info) => {
      const project = info.project.name;
      // Other sizes: the dark theme is enough to check the layout.
      if (project !== "mobile" && (colorScheme === "light" || "empty" in c)) test.skip();
      const dir = `screenshots/${project}`;
      mkdirSync(dir, { recursive: true });
      await page.clock.setFixedTime(new Date(c.at));
      await page.emulateMedia({ colorScheme });
      await enterDemo(page);
      if ("empty" in c) {
        await emptyHistory(page);
        await page.goto("/app");
      }
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1200);
      await shoot(page, `${dir}/scene-${colorScheme}-${c.name}`);
      if (project === "mobile" && colorScheme === "dark" && !("empty" in c)) {
        await page.setViewportSize({ width: 360, height: 640 });
        await page.waitForTimeout(600);
        await shoot(page, `${dir}/scene-short-${c.name}`);
      }
    });

// The training plan page: a training day with earlier days done this week (Wednesday), and a rest day.
const PLAN_CASES = [
  { name: "legs", at: "2026-12-30T09:00:00" },
  { name: "rest", at: "2026-12-27T09:00:00" },
] as const;

for (const colorScheme of ["dark", "light"] as const)
  for (const c of PLAN_CASES)
    test(`plan scene: ${colorScheme}, ${c.name}`, async ({ page }, info) => {
      const project = info.project.name;
      if (project !== "mobile" && colorScheme === "light") test.skip();
      const dir = `screenshots/${project}`;
      mkdirSync(dir, { recursive: true });
      await page.clock.setFixedTime(new Date(c.at));
      await page.emulateMedia({ colorScheme });
      await enterDemo(page);
      await page.goto("/app/training");
      await page.waitForLoadState("networkidle");
      await page.getByRole("heading", { name: "Your week" }).waitFor();
      await page.waitForTimeout(1200);
      await shoot(page, `${dir}/plan-${colorScheme}-${c.name}`);
      if (project === "mobile") {
        await page.getByRole("heading", { name: "Your week" }).evaluate((el) => el.scrollIntoView());
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${dir}/plan-${colorScheme}-${c.name}-week.png` });
        if (colorScheme === "dark") {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.setViewportSize({ width: 360, height: 640 });
          await page.waitForTimeout(600);
          await shoot(page, `${dir}/plan-short-${c.name}`);
        }
      }
    });
