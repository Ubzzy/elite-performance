import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

// Holds, carries and cardio count seconds, metres or minutes, not reps. A plan
// saved before this change (stretches at 6–10 reps) shows the hold instead,
// and the stored plan isn't rewritten. With SCREENSHOTS=1 it saves a phone
// picture of a stretch in the logger.

const STRETCHES = ["Doorway Pec Stretch", "Half-Kneeling Hip Flexor Stretch"];

interface Planned {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  note?: string;
}
interface Doc {
  programs: { isActive: boolean; plan: { days: { key: string; kind: string; exercises: Planned[] }[] } }[];
}

/** Puts the active plan's stretches back to the old 6–10 rep prescription, as an older saved plan has them. */
async function makeOldPlan(page: Page) {
  await page.evaluate(() => {
    const key = "ep-demo-v1";
    const doc = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    for (const p of doc.programs) {
      for (const d of p.plan.days) {
        for (const pe of d.exercises) {
          if (pe.exerciseId === "hip-flexor-stretch" || pe.exerciseId === "doorway-pec-stretch") {
            pe.sets = 2;
            pe.repMin = 6;
            pe.repMax = 10;
            pe.note = "Slow, comfortable range — 6–10 reps (or breaths) per side. Mobility, not a workout.";
          }
        }
      }
    }
    window.localStorage.setItem(key, JSON.stringify(doc));
  });
}

async function recoveryDayWithStretch(page: Page): Promise<{ key: string; name: string }> {
  const doc = (await demoDoc(page)) as unknown as Doc;
  const plan = doc.programs.find((p) => p.isActive)!.plan;
  for (const d of plan.days) {
    const pe = d.exercises.find(
      (e) => e.exerciseId === "hip-flexor-stretch" || e.exerciseId === "doorway-pec-stretch",
    );
    if (pe) return { key: d.key, name: pe.exerciseId === "hip-flexor-stretch" ? STRETCHES[1] : STRETCHES[0] };
  }
  throw new Error("No stretch in the demo plan");
}

test("a stretch is a 30-second hold per side in the logger, also from an older plan", async ({ page }) => {
  await enterDemo(page);
  await makeOldPlan(page);
  const { key, name } = await recoveryDayWithStretch(page);

  await page.goto(`/app/training/workout?day=${key}`);
  await page.waitForURL(/session=/, { timeout: 20_000 });
  const card = page.getByRole("region", { name: new RegExp(`^${name}`) }).last();
  const folded = card.getByRole("button", { expanded: false, name: new RegExp(`^${name}`) });
  if ((await folded.count()) > 0) await folded.first().click();

  await expect(card.getByText(/2 × 30 s per side/)).toBeVisible();
  await expect(card.getByText(/reps \(or breaths\)/)).toHaveCount(0);
  // The first set opens with the hold already filled in, labelled in seconds.
  const first = card.getByRole("button", { name: `Log set 1 of ${name}` });
  if ((await first.count()) === 0)
    await card.getByRole("button", { name: new RegExp(`^Edit set 1 of ${name}`) }).click();
  await expect(card.getByRole("spinbutton", { name: `Seconds, ${name} set 1` })).toHaveValue("30");
  await card.scrollIntoViewIfNeeded();
  if (process.env.SCREENSHOTS) {
    await page.waitForTimeout(400);
    await card.screenshot({ path: `screenshots/${test.info().project.name}/measures-stretch.png` });
    await page.screenshot({ path: `screenshots/${test.info().project.name}/measures-stretch-page.png` });
  }

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);

  // Logging it saves 30 (seconds) and the stored plan still holds the old numbers.
  await card.getByRole("button", { name: `Log set 1 of ${name}` }).click();
  await expect(card.getByRole("button", { name: new RegExp(`^Edit set 1 of ${name}: 30 s`) })).toBeVisible();
  const after = (await demoDoc(page)) as unknown as Doc;
  const stored = after.programs
    .find((p) => p.isActive)!
    .plan.days.flatMap((d) => d.exercises)
    .find((e) => e.exerciseId === "hip-flexor-stretch" || e.exerciseId === "doorway-pec-stretch")!;
  expect(stored.repMax).toBe(10);
});

test("the plan page shows an older stretch as a hold", async ({ page }) => {
  await enterDemo(page);
  await makeOldPlan(page);
  await page.goto("/app/training");
  const row = page.getByRole("button", { name: /Active Recovery/ }).first();
  await row.click();
  await expect(page.getByText(/2 × 30 s per side/).first()).toBeVisible();
});
