import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { test } from "@playwright/test";
import { demoDoc, enterDemo } from "./helpers";

// Captures README screenshots from the real app running on demo data.
// Run with: SCREENSHOTS=1 npx playwright test screenshots
test.skip(!process.env.SCREENSHOTS, "screenshots only when SCREENSHOTS=1");

const PAGES: [string, string][] = [
  ["dashboard", "/app"],
  ["training", "/app/training"],
  ["progress", "/app/progress"],
  ["progress-strength", "/app/progress?tab=strength"],
  ["nutrition", "/app/nutrition"],
  ["recovery", "/app/recovery"],
  ["coach", "/app/coach"],
  ["library", "/app/training/library"],
];

const FULL_PAGES: [string, string][] = [
  ["dashboard", "/app"],
  ["review", "/app/review"],
];

test("capture screenshots", async ({ page }, info) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `screenshots/${info.project.name}/landing.png`, fullPage: false });
  await enterDemo(page);
  for (const [name, path] of PAGES) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200); // charts animate in
    await page.screenshot({ path: `screenshots/${info.project.name}/${name}.png`, fullPage: false });
  }
  // Whole-page captures show how far each screen scrolls.
  for (const [name, path] of FULL_PAGES) {
    const res = await page.goto(path);
    if (!res || res.status() >= 400) continue;
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `screenshots/${info.project.name}/${name}-full.png`, fullPage: true });
  }
  // The workout logger, with one set done so the rest timer shows.
  const doc = await demoDoc(page);
  const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
  const day = programs.find((p) => p.isActive)?.plan.days.find((d) => d.kind === "training");
  if (day) {
    await page.goto(`/app/training/workout?day=${day.key}`);
    await page.waitForURL(/session=/, { timeout: 15_000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `screenshots/${info.project.name}/workout.png`, fullPage: false });
    await page.getByRole("button", { name: /^Complete set 1 of/i }).first().click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `screenshots/${info.project.name}/workout-resting.png`, fullPage: false });
  }

  // Brand board, and the dashboard in the alternative "Daylight" direction (preview only).
  if (process.env.BRAND_PREVIEW) {
    await page.goto("/app");
    await page.addStyleTag({ content: DAYLIGHT });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `screenshots/${info.project.name}/dashboard-daylight.png`, fullPage: false });
    await page.goto(pathToFileURL(resolve("docs/brand/board.html")).href);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `screenshots/${info.project.name}/brand-board.png`, fullPage: true });
  }
});

const DAYLIGHT = `:root{color-scheme:light;--background:#f5f3ee;--surface:#ffffff;--surface-2:#efece6;--surface-3:#e4e0d8;--border:#dcd7ce;--border-strong:#c4beb3;--field-border:#8a8376;--foreground:#16140f;--muted:#57524a;--subtle:#6b655b;--accent:#2a44f5;--accent-hover:#1f37d6;--accent-foreground:#ffffff;--accent-soft:rgb(42 68 245/.1);--secondary:#0f7fa8;--secondary-soft:rgb(15 127 168/.1);--success:#1f8a57;--success-soft:rgb(31 138 87/.12);--warning:#9a6400;--warning-soft:rgb(154 100 0/.12);--danger:#c8303f;--danger-soft:rgb(200 48 63/.1);--ring:#2a44f5}`;
