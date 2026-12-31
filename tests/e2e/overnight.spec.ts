import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

// Swap after the first set, meal change from the toast, chart tables,
// lifting units and the plate calculator, in demo mode.
// With SCREENSHOTS=1 it also saves phone pictures.

const sample = (
  JSON.parse(readFileSync(join(__dirname, "../../src/lib/domain/nutrition/foods/foods.json"), "utf8")) as {
    foods: { name: string }[];
  }
).foods[0];

const shot = async (page: Page, name: string) => {
  if (!process.env.SCREENSHOTS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `screenshots/${test.info().project.name}/after-${name}.png` });
};

async function startWorkout(page: Page) {
  const doc = await demoDoc(page);
  const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
  const day = programs.find((p) => p.isActive)?.plan.days.find((d) => d.kind === "training");
  await page.goto(`/app/training/workout?day=${day!.key}`);
  await page.waitForURL(/session=/, { timeout: 20_000 });
}

test("swap an exercise after its first set: the logged set stays, the rest change", async ({ page }) => {
  await enterDemo(page);
  await startWorkout(page);
  await page
    .getByRole("button", { name: /^Log set 1 of/i })
    .first()
    .click();
  await expect(page.getByRole("button", { name: /^Mark set 1 of .* as not done/i }).first()).toBeVisible();
  const swap = page.getByRole("button", { name: /^Swap the remaining sets of/i }).first();
  await expect(swap).toBeEnabled();
  const original = ((await swap.getAttribute("aria-label")) ?? "").replace(
    /^Swap the remaining sets of /,
    "",
  );
  await swap.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/only the sets left change/)).toBeVisible();
  await shot(page, "swap-dialog");
  await dialog.getByRole("list").getByRole("button").first().click();
  await expect(page.getByText(/^Swapped the (last set|last \d+ sets) to/)).toBeVisible();
  // The logged set stays on the original exercise, now folded as finished (1/1 sets),
  // and the swapped exercise is the one to do next.
  const kept = page.getByText("1/1 sets").first();
  await expect(kept).toBeVisible();
  await expect(page.getByText(new RegExp(`^${escape(original)}$`, "i")).first()).toBeVisible();
  await shot(page, "swap-done");
  // A reload keeps both.
  await page.reload();
  await expect(page.getByText("1/1 sets").first()).toBeVisible({ timeout: 15_000 });
});

test("move a food to another meal from the toast", async ({ page }) => {
  test.skip(!sample, "food dataset not built");
  await enterDemo(page);
  await page.goto("/app/nutrition");
  await page.getByLabel("Search foods").fill(sample!.name);
  await page
    .getByRole("list", { name: "Food search results" })
    .getByRole("button", { name: new RegExp(escape(sample!.name)) })
    .first()
    .click();
  await page.getByRole("region", { name: sample!.name }).getByRole("button", { name: /^Add$/ }).click();
  await expect(page.getByText("Wrong meal? Move it to:")).toBeVisible();
  await shot(page, "meal-toast");
  const target = page.getByRole("group", { name: "Wrong meal? Move it to:" }).getByRole("button").first();
  const meal = ((await target.textContent()) ?? "").trim();
  await target.click();
  await expect(page.getByText(new RegExp(`^Moved to ${meal.toLowerCase()}`))).toBeVisible();
});

test("charts can be read as tables", async ({ page }) => {
  await enterDemo(page);
  await page.goto("/app/progress");
  const toggle = page.getByRole("button", { name: "Show as table" }).first();
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  const table = page.getByRole("table").first();
  await expect(table).toBeVisible();
  await expect(table.getByRole("row").nth(1)).toBeVisible();
  await expect(page.getByRole("button", { name: "Show as chart" }).first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await table.scrollIntoViewIfNeeded();
  await shot(page, "chart-table");
});

test("lifting weights in pounds while the rest stays metric, with plates per side", async ({ page }) => {
  await enterDemo(page);
  await page.goto("/app/settings#units");
  await page.getByRole("radio", { name: "lb", exact: true }).click();
  await shot(page, "lift-units-settings");
  await startWorkout(page);
  // The first exercise in the demo plan is a barbell lift.
  const weight = page.getByRole("spinbutton", { name: /^Weight, / }).first();
  await weight.fill("135");
  await weight.blur();
  await expect(page.getByText(/Per side: 45/).first()).toBeVisible();
  await shot(page, "plates-line");
  await page
    .getByText(/Per side: 45/)
    .first()
    .click();
  await expect(page.getByRole("dialog", { name: /Plates for 135 lb/ })).toBeVisible();
  await shot(page, "plates-dialog");
  await page.getByRole("button", { name: "Done" }).click();
  await weight.fill("137");
  await weight.blur();
  await expect(page.getByText(/Can't load 137 lb exactly/).first()).toBeVisible();
  // 135 lb survives a reload (stored in kg).
  await weight.fill("135");
  await weight.blur();
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: /^Weight, / }).first()).toHaveValue(/^135(\.0)?$/, {
    timeout: 15_000,
  });
});

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("a lift with a dumbbell in each hand is logged per dumbbell", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await enterDemo(page);
  const doc = await demoDoc(page);
  const programs = doc.programs as {
    isActive: boolean;
    plan: { days: { key: string; kind: string; exercises: { exerciseId: string }[] }[] };
  }[];
  // Lifts logged with a dumbbell in each hand, by name.
  const pairs = new Map([
    ["dumbbell-bench-press", "Dumbbell Bench Press"],
    ["incline-dumbbell-press", "Incline Dumbbell Press"],
    ["seated-dumbbell-shoulder-press", "Seated Dumbbell Shoulder Press"],
    ["dumbbell-lateral-raise", "Dumbbell Lateral Raise"],
    ["dumbbell-reverse-fly", "Dumbbell Reverse Fly"],
    ["chest-supported-row", "Chest-Supported Dumbbell Row"],
    ["dumbbell-curl", "Dumbbell Curl"],
    ["hammer-curl", "Hammer Curl"],
    ["dumbbell-romanian-deadlift", "Dumbbell Romanian Deadlift"],
    ["bulgarian-split-squat", "Bulgarian Split Squat"],
  ]);
  const day = programs
    .find((p) => p.isActive)!
    .plan.days.find((d) => d.kind === "training" && d.exercises.some((e) => pairs.has(e.exerciseId)));
  test.skip(!day, "The demo plan has no two-dumbbell lift.");
  const id = day!.exercises.find((e) => pairs.has(e.exerciseId))!.exerciseId;
  const name = pairs.get(id)!;
  // Make last time a three-digit weight with a decimal: 60.01 kg reads as 132.3 lb.
  await page.evaluate((exerciseId) => {
    const doc = JSON.parse(window.localStorage.getItem("ep-demo-v1") ?? "{}");
    for (const s of doc.sets as {
      exerciseId: string;
      completed: boolean;
      weightKg: number | null;
      reps: number | null;
    }[])
      if (s.exerciseId === exerciseId && s.completed) Object.assign(s, { weightKg: 60.01, reps: 10 });
    window.localStorage.setItem("ep-demo-v1", JSON.stringify(doc));
  }, id);
  await page.goto(`/app/training/workout?day=${day!.key}`);
  await page.waitForURL(/session=/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name }).first()).toBeVisible({ timeout: 15_000 });
  // Open its card if it isn't the current exercise, then its first set.
  const header = page.getByRole("heading", { name }).getByRole("button", { expanded: false });
  if (await header.count()) await header.first().click();
  const set1 = page.getByRole("button", { name: new RegExp(`^Edit set 1 of ${escape(name)}`) });
  if (await set1.count()) await set1.first().click();
  const weight = page.getByRole("spinbutton", { name: /^Weight per dumbbell, / }).first();
  await weight.scrollIntoViewIfNeeded();
  await weight.fill("25");
  await weight.blur();
  await expect(page.getByText("Per dumbbell", { exact: true }).first()).toBeVisible();
  // The label sits under the field, inside the phone's width.
  const box = await page.getByText("Per dumbbell", { exact: true }).first().boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  // Last time's weight × reps reads in full, in the open set and the folded rows.
  for (const text of ["132.3 lb × 10", "last 132.3 lb × 10"]) {
    const el = page.getByText(text, { exact: true }).first();
    await expect(el).toBeVisible();
    const fits = await el.evaluate((n) => {
      const r = n.getBoundingClientRect();
      return n.scrollWidth <= n.clientWidth + 1 && r.right <= 360;
    });
    expect(fits, text).toBe(true);
  }
  await weight.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(page, "per-dumbbell");
});

test("the seated calf raise machine has its own card, found by its label", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await enterDemo(page);
  await page.goto("/app/training/library?exercise=seated-calf-raise");
  const dialog = page.getByRole("dialog", { name: /Seated Calf Raise/ });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByText(/Log only the plates you add/)).toBeVisible();
  await expect(dialog.getByText(/soleus/)).toBeVisible();
  await shot(page, "seated-calf-card");
  await dialog
    .getByText(/Log only the plates you add/)
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(page, "seated-calf-card-guide");
});
