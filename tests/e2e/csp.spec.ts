import { expect, test } from "@playwright/test";

import { enterDemo } from "./helpers";

// The Content-Security-Policy ships as Report-Only (see next.config.ts and
// docs/SECURITY.md). This walks the main pages, the theme script and the
// worker and fails if the browser reports anything the policy would block,
// so it can be switched to enforcing with confidence.

const PAGES = [
  "/app",
  "/app/training",
  "/app/nutrition",
  "/app/progress",
  "/app/recovery",
  "/app/supplements",
  "/app/training/muscles",
  "/app/review",
  "/app/coach",
  "/app/settings",
];

test("the Report-Only policy is sent and nothing on the main pages would be blocked", async ({
  page,
  request,
}) => {
  const res = await request.get("/");
  const csp = res.headers()["content-security-policy-report-only"] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toContain("delawala.net");

  // Nothing leaves for another site, and the visitor counter runs only on the live host.
  const pings: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith("http") && url.hostname !== "127.0.0.1") pings.push(r.url());
    if (url.pathname.startsWith("/_vercel/")) pings.push(r.url());
  });
  const violations: string[] = [];
  page.on("console", (msg) => {
    const text = msg.text();
    if (/Content.Security.Policy/i.test(text)) violations.push(text);
  });
  await page.goto("/");
  await enterDemo(page);
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  // The theme script also runs on a light-theme load.
  await page.evaluate(() => localStorage.setItem("ep-theme", "light"));
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(violations).toEqual([]);
  expect(pings).toEqual([]);
});
