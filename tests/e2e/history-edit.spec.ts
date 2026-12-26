import { expect, test } from "@playwright/test";

import { enterDemo } from "./helpers";

test.describe("editing a past workout (demo mode)", () => {
  test("correct the reps of a logged set", async ({ page }) => {
    await enterDemo(page);
    await page.goto("/app/training/history");
    await page.locator('a[href*="/app/training/history?session="]').first().click();
    await page.waitForURL(/history\?session=/);

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const reps = page.getByRole("spinbutton", { name: /^Reps for set 1 of / }).first();
    await expect(reps).toBeVisible();
    const before = Number(await reps.inputValue());
    const target = before === 17 ? 18 : 17;
    await reps.fill(String(target));
    await reps.press("Enter");
    await expect(reps).toHaveValue(String(target));

    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(page.getByText("Workout updated").first()).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByRole("spinbutton", { name: /^Reps for set 1 of / }).first()).toHaveValue(
      String(target),
    );
  });
});
