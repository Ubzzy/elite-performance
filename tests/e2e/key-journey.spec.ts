import { expect, type Page, test } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

/**
 * The key journey in one browser session (demo mode): set up again → plan
 * generated → workout logged and saved → muscle map and progress update →
 * food logged → dashboard reflects it. Values are compared before and after,
 * so the test doesn't depend on the synthetic history.
 */

async function muscleSetsTotal(page: Page): Promise<number> {
  await page.goto("/app/training/muscles");
  const items = page
    .getByRole("list", { name: /: values$/ })
    .first()
    .getByRole("listitem");
  await expect(items.first()).toBeAttached();
  const texts = await items.allTextContents();
  return texts.reduce((sum, t) => sum + Number(t.match(/,\s*([\d.]+) sets?\b/)?.[1] ?? 0), 0);
}

async function sessionCount(page: Page): Promise<number> {
  await page.goto("/app/progress");
  const hint = page.getByText(/\d+ sessions (since|in) /).first();
  await expect(hint).toBeVisible();
  return Number((await hint.textContent())?.match(/(\d+) sessions/)?.[1] ?? NaN);
}

async function caloriesToday(page: Page): Promise<number> {
  await page.goto("/app");
  const ring = page.getByRole("progressbar", { name: "Calories today" });
  await expect(ring).toBeVisible();
  const text = (await ring.getAttribute("aria-valuetext")) ?? "";
  return Number(text.replace(/,/g, "").match(/^(\d+)/)?.[1] ?? NaN);
}

test("key journey: setup, plan, workout, muscle map, nutrition, dashboard, progress", async ({ page }) => {
  test.setTimeout(120_000);
  await enterDemo(page);

  const setsBefore = await muscleSetsTotal(page);
  const sessionsBefore = await sessionCount(page);
  const kcalBefore = await caloriesToday(page);
  const programsBefore = ((await demoDoc(page)).programs as unknown[]).length;

  // 1. Go through setup again, skipping every optional step, and get a new plan.
  await page.goto("/app/onboarding");
  await page.getByRole("button", { name: "Go through setup again" }).click();
  for (let i = 0; i < 8; i++) {
    const finish = page.getByRole("button", { name: "Skip and finish" });
    if (await finish.isVisible()) {
      await finish.click();
      break;
    }
    const build = page.getByRole("button", { name: /Build my plan/ });
    if (await build.isVisible()) {
      await build.click();
      break;
    }
    const skip = page.getByRole("button", { name: /^Skip$/ });
    if (await skip.isVisible()) await skip.click();
    else await page.getByRole("button", { name: /^Next/ }).click();
  }
  await expect(page.getByRole("heading", { name: /Your plan is ready/ })).toBeVisible();
  const doc = await demoDoc(page);
  const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
  expect(programs.length).toBe(programsBefore + 1);

  // 2. Log a set from the new plan and finish the workout.
  const day = programs.find((p) => p.isActive)!.plan.days.find((d) => d.kind === "training")!;
  await page.goto(`/app/training/workout?day=${day.key}`);
  await page.waitForURL(/session=/, { timeout: 15_000 });
  await page
    .getByRole("button", { name: /^Complete set 1 of/i })
    .first()
    .click();
  await expect(page.getByRole("button", { name: /^Mark set 1 of .* as not done/i }).first()).toBeVisible();
  await page
    .getByRole("button", { name: /Finish workout/i })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Finish workout/i })
    .click();
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.getByText(/Workout complete/i).first()).toBeVisible();

  // 3. The muscle map and progress reflect it in the same session.
  expect(await muscleSetsTotal(page)).toBeGreaterThan(setsBefore);
  expect(await sessionCount(page)).toBe(sessionsBefore + 1);

  // 4. Log food; the dashboard shows it.
  await page.goto("/app/nutrition");
  await page
    .getByRole("button", { name: /Quick add/i })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Name/i).fill("Journey test bowl");
  await dialog.getByLabel(/^Calories/i).fill("450");
  await dialog.getByLabel(/^Protein/i).fill("30");
  await dialog.getByRole("button", { name: /Add entry/i }).click();
  await expect(page.getByText("Journey test bowl").first()).toBeVisible();
  expect(await caloriesToday(page)).toBe(kcalBefore + 450);
});
