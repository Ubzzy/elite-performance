import { writeFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { test, type Page } from "@playwright/test";

import { demoDoc, enterDemo } from "./helpers";

// Speed and accessibility measurements of the main screens on a throttled
// phone profile (4x CPU slowdown, 150 ms latency, 1.6 Mbps down), written to
// screenshots/<project>/audit.json. Run with: AUDIT=1 npx playwright test audit
test.skip(!process.env.AUDIT, "audit only when AUDIT=1");
test.setTimeout(300_000);

interface PageAudit {
  path: string;
  lcpMs: number | null;
  cls: number;
  longTaskMs: number;
  jsKb: number;
  totalKb: number;
  domNodes: number;
  horizontalOverflowPx: number;
  smallTargets: string[];
  axe: string[];
}

async function throttle(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
}

async function measure(page: Page, path: string): Promise<PageAudit> {
  await page.addInitScript(() => {
    const w = window as unknown as { __m: { lcp: number | null; cls: number; long: number } };
    w.__m = { lcp: null, cls: 0, long: 0 };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__m.lcp = e.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
        if (!e.hadRecentInput) w.__m.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__m.long += Math.max(0, e.duration - 50);
    }).observe({ type: "longtask", buffered: true });
  });
  await page.goto(path, { waitUntil: "load" });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  const m = await page.evaluate(() => {
    const w = window as unknown as { __m: { lcp: number | null; cls: number; long: number } };
    const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const js = res.filter((r) => r.name.endsWith(".js") || r.initiatorType === "script");
    const small: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      "a, button, input, select, textarea, [role=button]",
    )) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || el.closest("[aria-hidden=true]")) continue;
      if (r.width < 24 || r.height < 24)
        small.push(
          `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`,
        );
    }
    return {
      lcpMs: w.__m.lcp === null ? null : Math.round(w.__m.lcp),
      cls: Math.round(w.__m.cls * 1000) / 1000,
      longTaskMs: Math.round(w.__m.long),
      jsKb: Math.round(js.reduce((n, r) => n + (r.transferSize || 0), 0) / 1024),
      totalKb: Math.round(
        (res.reduce((n, r) => n + (r.transferSize || 0), 0) + (nav?.transferSize ?? 0)) / 1024,
      ),
      domNodes: document.getElementsByTagName("*").length,
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      smallTargets: small.slice(0, 15),
    };
  });
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return {
    path,
    ...m,
    axe: axe.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.nodes[0]?.target.join(" ")}`),
  };
}

test("audit main screens", async ({ browser }, info) => {
  const out: PageAudit[] = [];
  // Landing: a fresh visitor with an empty cache.
  {
    const ctx = await browser.newContext({ ...info.project.use });
    const page = await ctx.newPage();
    await throttle(page);
    out.push(await measure(page, "/"));
    await ctx.close();
  }
  const ctx = await browser.newContext({ ...info.project.use });
  const setup = await ctx.newPage();
  await enterDemo(setup);
  const doc = await demoDoc(setup);
  const programs = doc.programs as { isActive: boolean; plan: { days: { key: string; kind: string }[] } }[];
  const day = programs.find((p) => p.isActive)?.plan.days.find((d) => d.kind === "training")?.key;
  await setup.close();
  const paths = [
    "/app",
    `/app/training/workout?day=${day}`,
    "/app/nutrition",
    "/app/progress",
    "/app/recovery",
    "/app/settings",
    "/app/training",
  ];
  for (const path of paths) {
    const page = await ctx.newPage();
    await throttle(page);
    out.push(await measure(page, path));
    await page.close();
  }
  await ctx.close();
  writeFileSync(`screenshots/${info.project.name}/audit.json`, JSON.stringify(out, null, 2));
});
