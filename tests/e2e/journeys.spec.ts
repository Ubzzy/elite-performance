import { expect, test } from "@playwright/test";
import { demoDoc, enterDemo } from "./helpers";

test.describe("critical journeys (demo mode)", () => {
  test("landing page leads into the demo dashboard", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page
      .getByRole("link", { name: /Try the demo|Explore the demo/i })
      .first()
      .click();
    await page.waitForURL(/\/app$/);
    await expect(page.getByText(/Demo mode/i).first()).toBeVisible();
  });

  test("log a set and finish a workout", async ({ page }) => {
    await enterDemo(page);
    const doc = await demoDoc(page);
    const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
    const day = programs.find((p) => p.isActive)!.plan.days.find((d) => d.kind === "training")!;
    await page.goto(`/app/training/workout?day=${day.key}`);
    // An unfinished session may prompt to resume; start the new one if asked.
    await page.waitForURL(/session=/, { timeout: 15_000 });
    const complete = page.getByRole("button", { name: /^Log set 1 of/i }).first();
    await expect(complete).toBeVisible();
    await complete.click();
    await expect(page.getByRole("button", { name: /^Mark set 1 of .* as not done/i }).first()).toBeVisible();
    // Completing a working set starts the rest timer, which can be paused and resumed.
    const rest = page.getByRole("region", { name: "Rest timer" });
    await expect(rest).toBeVisible();
    await rest.getByRole("button", { name: "Pause rest" }).click();
    await expect(rest.getByText("Rest paused")).toBeVisible();
    await rest.getByRole("button", { name: "Resume rest" }).click();
    await expect(rest.getByRole("button", { name: "Pause rest" })).toBeVisible();
    // The set is persisted to the browser store (autosave).
    await expect
      .poll(async () => {
        const d = await demoDoc(page);
        return (d.sets as { completed: boolean; updatedAt: string }[]).filter((s) => s.completed).length;
      })
      .toBeGreaterThan(0);
    await page
      .getByRole("button", { name: /Finish workout/i })
      .first()
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Finish workout/i })
      .click();
    await expect(page.getByText(/volume/i).first()).toBeVisible();
  });

  test("the rest timer ends with a Rest over bar that names the next set", async ({ page }) => {
    await enterDemo(page);
    const doc = await demoDoc(page);
    const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
    const day = programs.find((p) => p.isActive)!.plan.days.find((d) => d.kind === "training")!;
    await page.goto(`/app/training/workout?day=${day.key}`);
    await page.waitForURL(/session=/, { timeout: 15_000 });
    await page
      .getByRole("button", { name: /^Log set 1 of/i })
      .first()
      .click();
    const rest = page.getByRole("region", { name: "Rest timer" });
    await expect(rest).toBeVisible();
    // Shorten the rest to about a second, then let it run out.
    for (let i = 0; i < 24; i++) await rest.getByRole("button", { name: "Subtract 15 seconds" }).click();
    const over = page.getByRole("region", { name: "Rest over" });
    await expect(over).toBeVisible({ timeout: 5_000 });
    await expect(over.getByText(/^Next: /)).toBeVisible();
    await over.getByRole("button", { name: "Dismiss rest over" }).click();
    await expect(over).toBeHidden();
  });

  test("quick-add a food entry", async ({ page }) => {
    await enterDemo(page);
    await page.goto("/app/nutrition");
    await page
      .getByRole("button", { name: /Quick add/i })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Name/i).fill("E2E test wrap");
    await dialog.getByLabel(/^Calories/i).fill("450");
    await dialog.getByLabel(/^Protein/i).fill("35");
    await dialog.getByRole("button", { name: /Add entry/i }).click();
    await expect(page.getByText("E2E test wrap").first()).toBeVisible();
  });

  test("recovery check-in gives a readiness estimate", async ({ page }) => {
    await enterDemo(page);
    await page.goto("/app/recovery");
    // The demo already has today's check-in, so the result shows with an Edit button.
    const edit = page.getByRole("button", { name: /^Edit/i });
    const save = page.getByRole("button", { name: /(Save|Update) check-in/i });
    await expect(edit.or(save).first()).toBeVisible();
    if (await edit.isVisible()) await edit.click();
    else {
      // A new check-in needs all four ratings before it can be saved.
      await expect(save).toBeDisabled();
      for (const name of ["Sleep quality", "Energy", "Soreness", "Stress"]) {
        await page
          .getByRole("radiogroup", { name: new RegExp(`^${name}`) })
          .getByRole("radio")
          .nth(2)
          .click();
      }
    }
    await save.click();
    await expect(page.getByText(/estimate/i).first()).toBeVisible();
  });

  test("coach answers with built-in guidance in demo mode", async ({ page }) => {
    await enterDemo(page);
    await page.goto("/app/coach");
    await page.getByRole("textbox").first().fill("Summarize my week");
    await page.getByRole("button", { name: /Send question/i }).click();
    await expect(page.getByText(/Built-in guidance/i).first()).toBeVisible();
  });

  test("signed-out visitors are sent to sign in", async ({ page }) => {
    await page.goto("/app/progress");
    await page.waitForURL(/\/login/);
    await expect(page.getByText(/Accounts aren.t enabled|Sign in/i).first()).toBeVisible();
  });

  test("coach API rejects unauthenticated requests", async ({ request }) => {
    const res = await request.post("/api/coach", { data: { question: "hi" } });
    expect(res.status()).toBe(401);
  });
});

test("starting a different day from the plan leaves the workout usable", async ({ page }) => {
  // "Start a different day" shows on rest days only, so pin a day the demo plan rests.
  await page.clock.setFixedTime(new Date("2026-12-27T17:00:00"));
  await enterDemo(page);
  await page.goto("/app/training");
  await page
    .getByRole("button", { name: /^Start a different day$|^Start a workout$/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Start a workout" });
  await dialog.getByRole("link").first().click();
  await page.waitForURL(/\/app\/training\/workout\?session=/);
  // Before the fix, the dialog stayed open on the route kept in the background and
  // left the whole page inert, so nothing on the workout could be pressed.
  await page
    .getByRole("button", { name: /^Log set 1 of/i })
    .first()
    .click({ timeout: 5000 });
  await expect(page.getByRole("button", { name: /^Mark set 1 of .* as not done/i }).first()).toBeAttached();
});
