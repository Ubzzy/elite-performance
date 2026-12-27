import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

// Adding an exercise during a workout: it goes to the end of this workout only,
// can be removed until a set is logged, survives a reload and works offline.
// With SCREENSHOTS=1 it also saves phone pictures of the button and the picker.

const shot = async (page: Page, name: string) => {
  if (!process.env.SCREENSHOTS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `screenshots/${test.info().project.name}/add-exercise-${name}.png` });
};

async function startWorkout(page: Page) {
  const doc = await demoDoc(page);
  const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
  const day = programs.find((p) => p.isActive)?.plan.days.find((d) => d.kind === "training");
  await page.goto(`/app/training/workout?day=${day!.key}`);
  await page.waitForURL(/session=/, { timeout: 20_000 });
  await expect(page.getByRole("button", { name: /^Log set 1 of/i }).first()).toBeVisible();
}

/** Opens the picker, searches and picks the first result; returns the exercise's name. */
async function addExercise(page: Page, query: string): Promise<string> {
  const add = page.getByRole("button", { name: "Add exercise" });
  await add.scrollIntoViewIfNeeded();
  await shot(page, "button");
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Add an exercise" });
  await expect(
    dialog.getByText("It goes at the end of this workout only. Your plan stays the same."),
  ).toBeVisible();
  await dialog.getByLabel("Search the exercise library").fill(query);
  // Let the results settle on the search before reading the first one.
  const results = dialog.getByRole("list").getByRole("button");
  await expect(results.first()).toContainText(new RegExp(query, "i"));
  await page.waitForTimeout(300);
  await shot(page, "picker");
  const name = ((await results.first().locator("span.font-medium").textContent()) ?? "").trim();
  await results.filter({ hasText: name }).first().click();
  await expect(page.getByText(`Added ${name}`, { exact: true })).toBeVisible();
  return name;
}

const card = (page: Page, name: string) =>
  page.getByRole("region", { name: new RegExp(`^${escape(name)}`) }).last();

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Unfolds the exercise's card if it's folded. */
async function openCard(page: Page, name: string) {
  const folded = card(page, name).getByRole("button", {
    expanded: false,
    name: new RegExp(`^${escape(name)}`),
  });
  if ((await folded.count()) > 0) await folded.first().click();
}

async function logFirstSetOf(page: Page, name: string) {
  await openCard(page, name);
  await page.getByRole("button", { name: new RegExp(`^Log set 1 of ${escape(name)}$`) }).click();
  await expect(
    page.getByRole("button", { name: new RegExp(`^Mark set 1 of ${escape(name)} as not done`) }),
  ).toBeVisible();
}

test("adds an exercise to the end of the workout, and it stays after a reload and in history", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await enterDemo(page);
  await startWorkout(page);
  const sessionId = new URL(page.url()).searchParams.get("session");
  const before = (await demoDoc(page)).programs as {
    isActive: boolean;
    plan: { days: { kind: string; exercises: unknown[] }[] };
  }[];
  const planLength = before.find((p) => p.isActive)!.plan.days.find((d) => d.kind === "training")!.exercises
    .length;
  const name = await addExercise(page, "curl");
  // It sits last, marked as added, with the usual controls and planned-looking sets.
  await expect(card(page, name)).toContainText("Added today");
  await openCard(page, name);
  await expect(page.getByRole("button", { name: new RegExp(`^Swap ${escape(name)}$`) })).toBeVisible();
  await expect(page.getByRole("button", { name: `Remove ${name} from this workout` })).toBeVisible();
  // It isn't offered twice.
  await page.getByRole("button", { name: "Add exercise" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an exercise" });
  await dialog.getByLabel("Search the exercise library").fill(name);
  await expect(
    dialog.getByRole("list").getByRole("button", { name: new RegExp(`^${escape(name)}`) }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await logFirstSetOf(page, name);
  // Once a set is logged it can't be removed, only its sets.
  await expect(page.getByRole("button", { name: `Remove ${name} from this workout` })).toHaveCount(0);

  await page.reload();
  await expect(card(page, name)).toContainText("Added today", { timeout: 15_000 });

  // Finishing counts the added set in the summary and history.
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("Workout complete")).toBeVisible({ timeout: 15_000 });

  // The plan is unchanged: the day still has only its own exercises, and the added one was saved
  // with this session.
  const doc = await demoDoc(page);
  const programs = doc.programs as {
    isActive: boolean;
    plan: { days: { kind: string; exercises: { exerciseId: string }[] }[] };
  }[];
  const day = programs.find((p) => p.isActive)!.plan.days.find((d) => d.kind === "training")!;
  const sets = doc.sets as { exerciseId: string; completed: boolean; sessionId: string }[];
  const dayIds = new Set(day.exercises.map((e) => e.exerciseId));
  expect(day.exercises.length).toBe(planLength);
  expect(sets.some((s) => s.sessionId === sessionId && s.completed && !dayIds.has(s.exerciseId))).toBe(true);

  // The finished session in history lists it with its logged set.
  await page.goto(`/app/training/history?session=${sessionId}`);
  await expect(page.getByText(name).first()).toBeVisible({ timeout: 15_000 });
});

test("removes an added exercise while nothing is logged, with undo", async ({ page }) => {
  await enterDemo(page);
  await startWorkout(page);
  const name = await addExercise(page, "plank");
  await openCard(page, name);
  await page.getByRole("button", { name: `Remove ${name} from this workout` }).click();
  await expect(card(page, name)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card(page, name)).toContainText("Added today");
  await openCard(page, name);
  await page.getByRole("button", { name: `Remove ${name} from this workout` }).click();
  await expect(card(page, name)).toHaveCount(0);
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Log set 1 of/i }).first()).toBeVisible({ timeout: 15_000 });
  await expect(card(page, name)).toHaveCount(0);
});

test("adds an exercise offline and keeps it through an offline reload", async ({ page, context }) => {
  test.setTimeout(120_000);
  await enterDemo(page);
  await page.evaluate(() => localStorage.setItem("ep-sw", "on"));
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 30_000 });
  await page.waitForFunction(async () => (await caches.keys()).some((k) => k.startsWith("ep-pages-")));
  await startWorkout(page);

  await context.setOffline(true);
  const name = await addExercise(page, "curl");
  await logFirstSetOf(page, name);
  await page.reload();
  await expect(card(page, name)).toContainText("Added today", { timeout: 15_000 });
  await context.setOffline(false);
});

test("the picker and an added exercise have no detectable accessibility violations", async ({ page }) => {
  await enterDemo(page);
  await startWorkout(page);
  await page.getByRole("button", { name: "Add exercise" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an exercise" });
  await expect(dialog).toBeVisible();
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
  const inPicker = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(inPicker.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
  await dialog.getByLabel("Search the exercise library").fill("curl");
  await dialog.getByRole("list").getByRole("button").first().click();
  await expect(page.getByText("Added today")).toBeVisible();
  await page.waitForTimeout(500);
  const withAdded = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(withAdded.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
});
