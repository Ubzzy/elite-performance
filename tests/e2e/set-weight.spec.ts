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
  // The field's label names its exercise, e.g. "Weight, Barbell Bench Press set 1".
  const label = await weight.evaluate((el) => (el as HTMLInputElement).labels?.[0]?.textContent ?? "");
  const exercise = label.replace(/^Weight, /, "").replace(/ set 1$/, "");
  expect(exercise.length).toBeGreaterThan(0);

  await weight.fill("");
  await weight.pressSequentially("77.5");
  // Click without moving focus away from the weight field.
  await page
    .getByRole("button", { name: `Complete set 1 of ${exercise}`, exact: true })
    .dispatchEvent("click");
  await expect(
    page.getByRole("button", { name: `Mark set 1 of ${exercise} as not done`, exact: true }),
  ).toBeVisible();

  // "Set 1" is the first working set; a warm-up before it can make its set number 2.
  const sessionId = new URL(page.url()).searchParams.get("session");
  await expect
    .poll(
      async () => {
        const d = await demoDoc(page);
        const sets = d.sets as {
          sessionId: string;
          setNumber: number;
          completed: boolean;
          weightKg: number | null;
          isWarmup: boolean;
        }[];
        // Returned in full so a failure shows what was saved.
        return sets
          .filter((s) => s.sessionId === sessionId && s.completed)
          .map((s) => ({ setNumber: s.setNumber, weightKg: s.weightKg, isWarmup: s.isWarmup }));
      },
      { timeout: 8_000 },
    )
    .toContainEqual(expect.objectContaining({ weightKg: 77.5 }));

  // Clearing the weight on the completed set shows the missing-weight note.
  // A logged set folds to a slim row; tapping it opens the fields again.
  const names = await page.getByRole("button").evaluateAll((els) =>
    els.map((e) => e.getAttribute("aria-label") ?? e.textContent?.trim() ?? "").filter((n) => /set 1|Edit/.test(n)),
  );
  console.log("set-1 buttons:", JSON.stringify(names));
  await page.getByRole("button", { name: new RegExp(`^Edit set 1 of ${exercise}`) }).dispatchEvent("click");
  await weight.fill("");
  await weight.blur();
  await expect(page.getByText(/No weight logged for set 1/).first()).toBeVisible();
});
