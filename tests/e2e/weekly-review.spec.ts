import { expect, test } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

type Doc = {
  programs: { isActive: boolean; plan: { days: { exercises: { sets: number }[] }[] } }[];
  sessions: { id: string; startedAt: string }[];
  sets: { sessionId: string; exerciseId: string; setNumber: number }[];
};

test.describe("weekly review", () => {
  test("opens from the dashboard and shows the week without inventing data", async ({ page }) => {
    await enterDemo(page);
    const week = page.locator('[data-module="weekly_summary"]');
    await expect(week.getByRole("heading", { name: "This week" })).toBeVisible();
    await week.getByRole("link", { name: /week/i }).last().click();
    await expect(page).toHaveURL(/\/app\/review$/);
    await expect(page.getByRole("heading", { name: "Weekly review", level: 1 })).toBeVisible();
    for (const name of ["The week in brief", "Muscle coverage", "Strength", "Nutrition and recovery"]) {
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    await expect(page.getByText("Written by fixed rules from what you logged, not by AI.")).toBeVisible();

    await page.getByRole("radio", { name: "Last week" }).click();
    await expect(page.getByText("Finished week")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Suggestions for next week" })).toBeVisible();
  });

  test("applies a suggested plan change only after approval, and undoes it", async ({ page }) => {
    await enterDemo(page);
    // Make last week fall short on a plan that is itself short: one set per
    // exercise in the plan, and only the first set of each exercise logged.
    await page.evaluate(() => {
      const key = "ep-demo-v1";
      const doc = JSON.parse(window.localStorage.getItem(key) ?? "{}");
      const now = new Date();
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
      const lastMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7);
      for (const p of doc.programs) {
        if (!p.isActive) continue;
        for (const d of p.plan.days) for (const e of d.exercises) e.sets = 1;
      }
      const lastWeek = new Set(
        doc.sessions
          .filter((s: { startedAt: string }) => {
            const t = new Date(s.startedAt);
            return t >= lastMonday && t < monday;
          })
          .map((s: { id: string }) => s.id),
      );
      doc.sets = doc.sets.filter(
        (s: { sessionId: string; setNumber: number }) => !lastWeek.has(s.sessionId) || s.setNumber === 1,
      );
      window.localStorage.setItem(key, JSON.stringify(doc));
    });
    await page.goto("/app/review");
    await page.getByRole("radio", { name: "Last week" }).click();
    await expect(page.getByText("Finished week")).toBeVisible();

    const totalSets = async () => {
      const doc = (await demoDoc(page)) as unknown as Doc;
      const active = doc.programs.find((p) => p.isActive)!;
      return active.plan.days.flatMap((d) => d.exercises).reduce((n, e) => n + e.sets, 0);
    };
    const before = await totalSets();

    await page.getByRole("button", { name: "Review the change" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/This changes your plan from your next workout on/)).toBeVisible();
    // Nothing is saved while the dialog is open.
    expect(await totalSets()).toBe(before);
    await dialog.getByRole("button", { name: /Apply/ }).click();
    await expect(page.getByText("Plan updated from this review.")).toBeVisible();
    await expect.poll(totalSets).toBeGreaterThan(before);

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("Plan updated from this review.")).toBeHidden();
    await expect.poll(totalSets).toBe(before);
  });
});
