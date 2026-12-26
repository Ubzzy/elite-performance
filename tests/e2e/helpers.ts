import { expect, type Page } from "@playwright/test";

/** Starts demo mode (seeds six weeks of synthetic data in localStorage) and lands on the dashboard. */
export async function enterDemo(page: Page) {
  await page.goto("/demo");
  await page.waitForURL(/\/app$/);
  await expect(page.getByText(/Demo mode/i).first()).toBeVisible();
}

/** Reads the demo document from localStorage. */
export async function demoDoc(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => JSON.parse(window.localStorage.getItem("ep-demo-v1") ?? "{}"));
}
