import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { demoDoc, enterDemo } from "./helpers";

// Automated WCAG 2.x A/AA checks (axe-core) on the main screens in demo mode.
// Automated checks catch only part of WCAG; see docs/ACCESSIBILITY.md for the manual review.
const PAGES = [
  "/app",
  "/app/training",
  "/app/training/muscles",
  "/app/training/library",
  "/app/nutrition",
  "/app/recovery",
  "/app/progress",
  "/app/review",
  "/app/coach",
  "/app/settings",
];

// Both themes: the device's light or dark setting picks the palette.
for (const colorScheme of ["light", "dark"] as const)
  test.describe(`accessibility (axe, WCAG 2.2 AA rules, ${colorScheme} theme)`, () => {
    test.use({ colorScheme });

    for (const path of ["/", "/privacy", "/terms"])
      test(`${path} has no detectable violations`, async ({ page }) => {
        await page.goto(path);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.nodes[0]?.target.join(" ")}`),
        ).toEqual([]);
      });

    for (const path of PAGES) {
      test(`${path} has no detectable violations`, async ({ page }) => {
        await enterDemo(page);
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(800);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        const summary = results.violations.map(
          (v) => `${v.id} (${v.impact}): ${v.nodes.length} × ${v.nodes[0]?.target.join(" ")}`,
        );
        expect(summary).toEqual([]);
      });
    }

    test("workout logger has no detectable violations", async ({ page }) => {
      await enterDemo(page);
      const doc = await demoDoc(page);
      const programs = doc.programs as {
        isActive: boolean;
        plan: { days: { key: string; kind: string }[] };
      }[];
      const day = programs.find((p) => p.isActive)?.plan.days.find((d) => d.kind === "training")?.key;
      await page.goto(`/app/training/workout?day=${day}`);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(800);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.nodes[0]?.target.join(" ")}`),
      ).toEqual([]);
    });
  });
