import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

// Temporary: "before" pictures for the overnight report, on the live code.
test.skip(!process.env.SCREENSHOTS, "screenshots only");

const sample = (
  JSON.parse(readFileSync(join(__dirname, "../../src/lib/domain/nutrition/foods/foods.json"), "utf8")) as {
    foods: { name: string }[];
  }
).foods[0];
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `screenshots/${test.info().project.name}/before-${name}.png` });

test("before pictures", async ({ page }) => {
  test.setTimeout(120_000);
  await enterDemo(page);
  const doc = await demoDoc(page);
  const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
  const day = programs.find((p) => p.isActive)?.plan.days.find((d) => d.kind === "training");
  await page.goto(`/app/training/workout?day=${day!.key}`);
  await page.waitForURL(/session=/, { timeout: 20_000 });
  await page
    .getByRole("button", { name: /^Complete set 1 of/i })
    .first()
    .click();
  await expect(page.getByRole("button", { name: /^Mark set 1 of .* as not done/i }).first()).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, "swap");

  await page.goto("/app/nutrition");
  await page.getByLabel("Search foods").fill(sample!.name);
  await page.getByRole("list", { name: "Food search results" }).getByRole("button").first().click();
  await page.getByRole("region", { name: sample!.name }).getByRole("button", { name: /^Add$/ }).click();
  await expect(page.getByText(/^Added to /)).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, "meal-toast");

  await page.goto("/app/progress");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(600);
  await shot(page, "chart");
});
