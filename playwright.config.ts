import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3005);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testMatch:
        /(screenshots|mobile|auth-screens|pwa|overnight|before|audit|scene|add-exercise|measures|auth-flows)\.spec\.ts/,
    },
    // A common small Android width, for layout checks in the screenshot run.
    {
      name: "narrow",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 760 } },
      testMatch: /(screenshots|auth-screens|audit|scene)\.spec\.ts/,
    },
    {
      name: "tablet",
      use: { ...devices["iPad Mini"], browserName: "chromium" },
      testMatch: /screenshots\.spec\.ts/,
    },
  ],
  webServer: {
    // Expects `npm run build` to have run first.
    command: `npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
