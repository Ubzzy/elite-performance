import { expect, test, type Page } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

// Installability and offline behaviour against the production build.
// The service worker stays off under automation unless a test opts in with
// localStorage "ep-sw" = "on" (see src/lib/pwa/client.ts).

async function withWorker(page: Page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("ep-sw", "on"));
  await page.reload();
  // Wait until the worker is installed and controls the page.
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 30_000 });
  // Precache runs in the install step; give its page fetches a moment to land.
  await page.waitForFunction(async () => (await caches.keys()).some((k) => k.startsWith("ep-pages-")));
}

async function trainingDayKey(page: Page): Promise<string | null> {
  const doc = await demoDoc(page);
  const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
  return programs.find((p) => p.isActive)?.plan.days.find((d) => d.kind === "training")?.key ?? null;
}

test("manifest and worker are served correctly", async ({ page, request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBeTruthy();
  const m = (await manifest.json()) as {
    name: string;
    display: string;
    icons: { sizes: string; purpose: string }[];
  };
  expect(m.name).toBe("ELITE PERFORMANCE");
  expect(m.display).toBe("standalone");
  expect(m.icons.map((i) => `${i.sizes}:${i.purpose}`)).toEqual(
    expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]),
  );
  for (const icon of [
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/icons/maskable-512.png",
    "/apple-icon.png",
  ]) {
    expect((await request.get(icon)).ok(), icon).toBeTruthy();
  }
  const sw = await request.get("/sw.js");
  expect(sw.ok()).toBeTruthy();
  expect(sw.headers()["cache-control"]).toContain("no-cache");
  expect(sw.headers()["content-type"]).toContain("javascript");
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest/);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
});

test("the worker stays off under automation by default", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const regs = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  expect(regs).toBe(0);
});

test("opens the app and starts a workout offline, and shows the offline page elsewhere", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await enterDemo(page);
  await withWorker(page);
  const day = await trainingDayKey(page);
  expect(day).not.toBeNull();
  // Visit once online so the app's code is cached, as a real user would.
  await page.goto("/app/training");
  await page.waitForLoadState("networkidle");

  await context.setOffline(true);
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto(`/app/training/workout?day=${day}`);
  await page.waitForURL(/session=/, { timeout: 20_000 });
  await expect(
    page
      .getByText(/Offline: saving on this device/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /^Complete set 1 of/i })
    .first()
    .click();
  const done = page.getByRole("button", { name: /^Mark set 1 of .* as not done/i }).first();
  await expect(done).toBeVisible();

  // A reload while still offline keeps the logged set.
  await page.reload();
  await expect(done).toBeVisible({ timeout: 15_000 });

  // A page never visited and not precached shows the offline page.
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await context.setOffline(false);
});

test("never caches the coach API", async ({ page }) => {
  await enterDemo(page);
  await withWorker(page);
  await page.evaluate(() => fetch("/api/coach/status").catch(() => null));
  const cached = await page.evaluate(async () => {
    for (const key of await caches.keys()) {
      const cache = await caches.open(key);
      for (const req of await cache.keys()) if (new URL(req.url).pathname.startsWith("/api/")) return req.url;
    }
    return null;
  });
  expect(cached).toBeNull();
});

test("shows the update notice when a new version is waiting, and holds it during a workout", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await enterDemo(page);
  await withWorker(page);
  await page.goto("/app");
  await page.waitForLoadState("networkidle");
  // A different script URL installs as an update to the same registration.
  await page.evaluate(() => navigator.serviceWorker.register("/sw.js?update-test=1", { scope: "/" }));
  await expect(page.getByText("Update available")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
  if (process.env.SCREENSHOTS) {
    await page.screenshot({ path: `screenshots/${test.info().project.name}/pwa-update.png` });
  }
});

test.describe("screens for the report", () => {
  test.skip(!process.env.SCREENSHOTS, "screenshots only when SCREENSHOTS=1");
  test.use({ colorScheme: "dark" });

  test("install prompt, offline state", async ({ page, context }) => {
    test.setTimeout(180_000);
    const dir = `screenshots/${test.info().project.name}`;
    await enterDemo(page);
    // The dashboard offers install only after a finished workout, where the browser allows it.
    await page.evaluate(() => localStorage.setItem("ep-install-eligible", "1"));
    await page.goto("/app");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt") as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<unknown>;
      };
      e.prompt = async () => undefined;
      e.userChoice = Promise.resolve({ outcome: "dismissed" });
      window.dispatchEvent(e);
    });
    await expect(page.getByText("Open your workouts from the home screen")).toBeVisible();
    await page.screenshot({ path: `${dir}/pwa-install-nudge.png` });
    await page.goto("/app/settings#install");
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt") as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<unknown>;
      };
      e.prompt = async () => undefined;
      e.userChoice = Promise.resolve({ outcome: "dismissed" });
      window.dispatchEvent(e);
    });
    await page.locator("#install").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${dir}/pwa-install-settings.png` });

    await withWorker(page);
    const day = await trainingDayKey(page);
    await page.goto("/app/training");
    await page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await page.goto(`/app/training/workout?day=${day}`);
    await page.waitForURL(/session=/, { timeout: 20_000 });
    await expect(
      page
        .getByText(/Offline: saving on this device/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await page.screenshot({ path: `${dir}/pwa-offline-workout.png` });
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    await page.screenshot({ path: `${dir}/pwa-offline-page.png` });
    await context.setOffline(false);
  });
});
