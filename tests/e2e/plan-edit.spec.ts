import { expect, test } from "@playwright/test";

import { enterDemo } from "./helpers";

test.describe("plan editor (demo mode)", () => {
  test("change the sets of the first exercise, save, and see it after a reload", async ({ page }) => {
    await enterDemo(page);
    await page.goto("/app/training");
    await page.getByRole("link", { name: "Edit plan", exact: true }).first().click();
    await page.waitForURL(/\/app\/training\/edit$/);

    const sets = page.getByRole("spinbutton", { name: /^Sets for / }).first();
    await expect(sets).toBeVisible();
    const before = Number(await sets.inputValue());
    const target = before >= 8 ? 7 : before + 1;
    await sets.fill(String(target));
    await sets.press("Enter");
    await expect(sets).toHaveValue(String(target));
    await expect(page.getByText("Unsaved changes")).toBeVisible();

    await page.getByRole("button", { name: "Save plan", exact: true }).click();
    await page.waitForURL(/\/app\/training$/);
    await expect(page.getByText("Plan saved").first()).toBeVisible();

    await page.goto("/app/training/edit");
    await page.reload();
    await expect(page.getByRole("spinbutton", { name: /^Sets for / }).first()).toHaveValue(String(target));
  });
});
