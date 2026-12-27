import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { test } from "@playwright/test";
import { demoDoc, enterDemo } from "./helpers";

// Captures README screenshots from the real app running on demo data.
// Run with: SCREENSHOTS=1 npx playwright test screenshots
test.skip(!process.env.SCREENSHOTS, "screenshots only when SCREENSHOTS=1");
test.use({ colorScheme: "dark" });
test.setTimeout(240_000);

const PAGES: [string, string][] = [
  ["dashboard", "/app"],
  ["training", "/app/training"],
  ["progress", "/app/progress"],
  ["progress-strength", "/app/progress?tab=strength"],
  ["nutrition", "/app/nutrition"],
  ["recovery", "/app/recovery"],
  ["coach", "/app/coach"],
  ["library", "/app/training/library"],
  ["review", "/app/review"],
  ["history", "/app/training/history"],
  ["settings", "/app/settings"],
];

const FULL_PAGES: [string, string][] = [
  ["dashboard", "/app"],
  ["review", "/app/review"],
];

test("capture screenshots", async ({ page }, info) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `screenshots/${info.project.name}/landing.png`, fullPage: false });
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `screenshots/${info.project.name}/login.png`, fullPage: false });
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
    await page
      .getByRole("button", { name: /^Complete set 1 of/i })
      .first()
      .click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `screenshots/${info.project.name}/workout-resting.png`, fullPage: false });
  }

  // The light theme (device set to light) on the screens that carry the brand most.
  if (process.env.BRAND_PREVIEW) {
    const dir = `screenshots/${info.project.name}`;
    const workoutUrl = page.url();
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${dir}/workout-light.png`, fullPage: false });
    for (const [name, path] of PAGES) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${dir}/${name}-light.png`, fullPage: false });
    }
    await page.goto("/app");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${dir}/dashboard-light-full.png`, fullPage: true });
    await page.goto("/");
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/landing-light.png`, fullPage: false });
    await page.goto("/login");
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/login-light.png`, fullPage: false });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/landing-full.png`, fullPage: true });
    await page.goto(pathToFileURL(resolve("docs/brand/board.html")).href);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/brand-board.png`, fullPage: true });
  }
});
