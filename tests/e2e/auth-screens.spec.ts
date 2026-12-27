import { test } from "@playwright/test";

// Captures the real sign-in and create-account form, which only renders when the
// build has Supabase settings. The screenshots workflow builds once more with
// placeholder values for this; nothing is submitted, so no request is made.
// Run with: AUTH_SCREENS=1 npx playwright test auth-screens
test.skip(!process.env.AUTH_SCREENS, "auth screenshots only when AUTH_SCREENS=1");

for (const colorScheme of ["dark", "light"] as const) {
  test(`capture sign-in screens (${colorScheme})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    const dir = `screenshots/${info.project.name}`;
    const suffix = colorScheme === "light" ? "-light" : "";
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${dir}/login${suffix}.png`, fullPage: false });
    await page.getByRole("radio", { name: "Create account" }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/signup${suffix}.png`, fullPage: false });
  });
}
