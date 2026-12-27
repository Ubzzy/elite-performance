import { expect, test } from "@playwright/test";
import { enterDemo } from "./helpers";

test("mobile: bottom navigation reaches every main section", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "mobile layout only");
  await enterDemo(page);
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true }).last();
  for (const label of ["Training", "Nutrition", "Progress", "Recovery", "Dashboard"]) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  }
  // The coach sits in the top bar beside Settings.
  await page.getByRole("link", { name: "Coach", exact: true }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/app\/coach$/);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  // No horizontal overflow on the dashboard.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
