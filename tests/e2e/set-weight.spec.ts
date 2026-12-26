import { expect, test } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

interface DemoProgram {
  isActive: boolean;
  plan: { days: { key: string; kind: string }[] };
}

/**
 * A weight typed into a set and completed without the field losing focus (as
 * on iPhone, where tapping a button doesn't blur an input) must still be
 * saved. A weighted set completed with no weight shows a note.
 */
test("a typed weight is saved even if the field never loses focus", async ({ page }) => {
  await enterDemo(page);
  const doc = await demoDoc(page);
  const day = (doc.programs as DemoProgram[])
    .find((p) => p.isActive)!
    .plan.days.find((d) => d.kind === "training")!;
  await page.goto(`/app/training/workout?day=${day.key}`);
  await page.waitForURL(/session=/, { timeout: 15_000 });

  const weight = page.getByRole("spinbutton", { name: /^Weight, .* set 1$/ }).first();
  await expect(weight).toBeVisible();
  const label = (await weight.getAttribute("aria-label")) ?? "";
  const exercise = label.replace(/^Weight, /, "").replace(/ set 1$/, "");

  await weight.fill("");
  await weight.pressSequentially("77.5");
  // Click without moving focus away from the weight field.
  await page.getByRole("button", { name: `Complete set 1 of ${exercise}` }).dispatchEvent("click");
  await expect(page.getByRole("button", { name: `Mark set 1 of ${exercise} as not done` })).toBeVisible();

  await expect
    .poll(async () => {
      const d = await demoDoc(page);
      const sets = d.sets as { completed: boolean; setNumber: number; weightKg: number | null }[];
      return sets.some((s) => s.completed && s.setNumber === 1 && s.weightKg === 77.5);
    })
    .toBe(true);

  // Clearing the weight on the completed set shows the missing-weight note.
  await weight.fill("");
  await weight.blur();
  await expect(page.getByText(/No weight logged for set 1/).first()).toBeVisible();
});
