import { test } from "@playwright/test";
import { enterDemo } from "./helpers";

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
});
