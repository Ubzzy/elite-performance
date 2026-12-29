import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type Route, test } from "@playwright/test";

// Sign-up, consent and password reset against a stand-in for Supabase. These
// screens only render when the build has Supabase settings, so CI builds once
// more with placeholder values and answers every request here; nothing leaves
// the machine. Run with: AUTH_FLOWS=1 npx playwright test auth-flows
test.skip(!process.env.AUTH_FLOWS, "needs a build with placeholder Supabase settings (AUTH_FLOWS=1)");

const API = "https://placeholder.supabase.co";
const EMAIL = "tester@example.com";
const PASSWORD = "long-enough-1";

interface Call {
  method: string;
  path: string;
  query: string;
  body: Record<string, unknown>;
}

type Handler = (call: Call) => { status: number; json?: unknown } | undefined;

/** Answers like Supabase for one signed-out person, and records what was asked. */
async function fakeSupabase(page: Page, override: Handler = () => undefined) {
  const calls: Call[] = [];
  let metadata: Record<string, unknown> = {};
  const user = () => ({
    id: "00000000-0000-4000-8000-000000000001",
    aud: "authenticated",
    role: "authenticated",
    email: EMAIL,
    app_metadata: {},
    user_metadata: metadata,
    created_at: "2027-01-01T00:00:00.000Z",
  });
  const session = () => ({
    access_token: "fake.access.token",
    refresh_token: "fake-refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: user(),
  });
  await page.route(`${API}/**`, async (route: Route) => {
    const req = route.request();
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const url = new URL(req.url());
    let body: Record<string, unknown> = {};
    try {
      body = (req.postDataJSON() as Record<string, unknown>) ?? {};
    } catch {
      /* no JSON body */
    }
    const call = { method: req.method(), path: url.pathname, query: url.search, body };
    calls.push(call);
    let reply = override(call);
    if (!reply) {
      if (call.path === "/auth/v1/signup" || (call.path === "/auth/v1/user" && call.method === "PUT"))
        metadata = { ...metadata, ...((body.data as Record<string, unknown>) ?? {}) };
      if (["/auth/v1/signup", "/auth/v1/verify", "/auth/v1/token"].includes(call.path))
        reply = { status: 200, json: session() };
      else if (call.path === "/auth/v1/user") reply = { status: 200, json: user() };
      else if (call.path === "/auth/v1/logout") reply = { status: 204 };
      else if (call.path.startsWith("/auth/")) reply = { status: 200, json: {} };
      else reply = { status: 200, json: [] };
    }
    return route.fulfill({
      status: reply.status,
      headers: { ...headers, "content-type": "application/json" },
      body: reply.json === undefined ? "" : JSON.stringify(reply.json),
    });
  });
  const sent = (path: string, method = "POST") => calls.filter((c) => c.path === path && c.method === method);
  return { calls, sent };
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
}

async function shot(page: Page, name: string, project: string) {
  await page.screenshot({ path: `screenshots/${project}/${name}.png`, fullPage: true });
}

test("a new person confirms their age, agrees to health details, then reaches setup", async ({
  page,
}, info) => {
  const api = await fakeSupabase(page);
  await page.goto("/?from=CS-Club");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await page.getByRole("radio", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);

  // Nothing is sent until the box is ticked.
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(/Tick the box to confirm you're 18 or older/)).toBeVisible();
  expect(api.sent("/auth/v1/signup")).toHaveLength(0);

  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await shot(page, "flow-signup", info.project.name);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { name: "Before you start" })).toBeVisible();
  const [signup] = api.sent("/auth/v1/signup");
  expect(signup?.body.data).toMatchObject({ adult_confirmed: true, signup_source: "cs-club" });

  // The age and terms box was already ticked at sign-up; only the health question is left.
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expectAccessible(page);
  await shot(page, "flow-consent", info.project.name);
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await expect(page.getByText(/can't build or log your training without this/)).toBeVisible();
  expect(api.sent("/auth/v1/user", "PUT")).toHaveLength(0);

  await page.getByRole("checkbox", { name: /storing the health details/ }).check();
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await expect(page.getByRole("heading", { name: "What are you training for?" })).toBeVisible();
  const [saved] = api.sent("/auth/v1/user", "PUT");
  expect(saved?.body.data).toHaveProperty("health_consent_at");
  expect(saved?.body.data).not.toHaveProperty("terms_agreed_at");

  // Nothing about health was written before the answer.
  const firstWrite = api.calls.findIndex((c) => c.path.startsWith("/rest/") && c.method !== "GET");
  expect(firstWrite).toBe(-1);
});

test("asking for a reset link never says whether the address has an account", async ({ page }, info) => {
  const api = await fakeSupabase(page, (c) =>
    c.path === "/auth/v1/recover" ? { status: 404, json: { code: 404, msg: "User not found" } } : undefined,
  );
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByText("Enter your email address.")).toBeVisible();
  // The sign-in page stays in the document, hidden, after moving here.
  await page.getByLabel("Email").filter({ visible: true }).fill(EMAIL);
  await expect(page.getByText("Enter your email address.")).toBeHidden();
  await shot(page, "flow-reset-request", info.project.name);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  expect(api.sent("/auth/v1/recover")).toHaveLength(1);
  expect(decodeURIComponent(api.sent("/auth/v1/recover")[0]!.query)).toContain("/reset");
});

test("the emailed link sets a new password and signs in, in any browser", async ({ page }, info) => {
  const api = await fakeSupabase(page);
  await page.goto("/reset?token_hash=one-time-token&type=recovery");
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  // The token leaves the address bar, and opening the page alone doesn't use it up.
  await expect(page).toHaveURL(/\/reset$/);
  expect(api.sent("/auth/v1/verify")).toHaveLength(0);

  await page.getByLabel("New password").fill("short");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Use at least 8 characters." })).toBeVisible();
  expect(api.sent("/auth/v1/verify")).toHaveLength(0);

  await page.getByLabel("New password").fill(PASSWORD);
  await expect(page.getByText("Use at least 8 characters.")).toBeHidden();
  await shot(page, "flow-reset-new", info.project.name);
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await page.waitForURL(/\/app/);
  expect(api.sent("/auth/v1/verify")[0]?.body).toMatchObject({
    token_hash: "one-time-token",
    type: "recovery",
  });
  expect(api.sent("/auth/v1/user", "PUT")[0]?.body).toMatchObject({ password: PASSWORD });
  expect(api.sent("/auth/v1/logout")[0]?.query).toContain("scope=others");
});

test("a used or expired link leads to asking for a new one", async ({ page }) => {
  await fakeSupabase(page, (c) =>
    c.path === "/auth/v1/verify"
      ? { status: 403, json: { code: "otp_expired", msg: "Email link is invalid or has expired" } }
      : undefined,
  );
  await page.goto("/reset?token_hash=old&type=recovery");
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByText(/expired or was already used/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send the link" })).toBeVisible();
});
