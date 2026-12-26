import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { enterDemo } from "./helpers";

interface DatasetFile {
  meta: { status: string };
  foods: { id: string; name: string }[];
}

// Read the bundled dataset so the test always searches for a food that is really in it.
const dataset = JSON.parse(
  readFileSync(join(__dirname, "../../src/lib/domain/nutrition/foods/foods.json"), "utf8"),
) as DatasetFile;
const sample = dataset.foods[0];

test.describe("food database search (demo mode)", () => {
  // Decided at collection time, so no browser is started for a skipped case.
  test.skip(!sample, "foods.json has not been built yet (see docs/data/FOODS.md)");

  test("search a food, add a portion and see it badged as Database", async ({ page }) => {
    await enterDemo(page);
    await page.goto("/app/nutrition");

    await page.getByLabel("Search foods").fill(sample.name);
    const results = page.getByRole("list", { name: "Food search results" });
    await results
      .getByRole("button", { name: new RegExp(escape(sample.name)) })
      .first()
      .click();

    const picker = page.getByRole("region", { name: sample.name });
    await expect(picker.getByText(/kcal/).first()).toBeVisible();
    await picker.getByRole("button", { name: /^Add$/ }).click();

    const entry = page
      .getByRole("listitem")
      .filter({ hasText: sample.name })
      .filter({ hasText: /Source:\s*Verified · database/ });
    await expect(entry.first()).toBeVisible();
  });
});

test.describe("food database empty state (demo mode)", () => {
  test.skip(!!sample, "dataset is built; covered by the search test");

  test("shows a clean empty state when the dataset is not built", async ({ page }) => {
    await enterDemo(page);
    await page.goto("/app/nutrition");
    await expect(page.getByText(/food database isn't available yet/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /From a label/i })).toBeVisible();
  });
});

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
