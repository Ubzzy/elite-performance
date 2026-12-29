import { describe, expect, it } from "vitest";

import manifest from "@/app/manifest";

import { APP_NAME, APP_SHORT_NAME } from "@/lib/brand";

import { serviceWorkerWanted } from "./client";
import { CRITICAL_PAGES, PRECACHE_PAGES, serviceWorkerSource } from "./sw-source";

describe("manifest", () => {
  it("is installable: name, standalone, start URL and PNG icons including maskable", () => {
    const m = manifest();
    expect(m.name).toBe(APP_NAME);
    expect(m.short_name).toBe(APP_SHORT_NAME);
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/app");
    const sizes = (m.icons ?? []).map((i) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toEqual(expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]));
    expect(m.theme_color).toBe("#0c0b0a");
  });
});

describe("service worker source", () => {
  const src = serviceWorkerSource("abc123");

  it("embeds the build version in its cache names", () => {
    expect(src).toContain('const VERSION = "abc123"');
    expect(src).toContain('"ep-static-" + VERSION');
  });

  it("never handles the coach API, other origins, RSC fetches or non-GET requests", () => {
    expect(src).toContain('url.pathname.startsWith("/api/")) return;');
    expect(src).toContain("url.origin !== self.location.origin) return;");
    expect(src).toContain('request.method !== "GET") return;');
    expect(src).toContain('url.searchParams.has("_rsc")) return;');
  });

  it("deletes old caches on activate and waits for the user before updating", () => {
    expect(src).toContain('k.startsWith("ep-") && k !== STATIC_CACHE && k !== PAGE_CACHE');
    expect(src).toContain('event.data.type === "SKIP_WAITING"');
    // The only skipWaiting is the one the Reload button asks for.
    expect(src.match(/skipWaiting/g)).toHaveLength(1);
  });

  it("precaches the workout screens and the offline page, and nothing under /api", () => {
    expect(PRECACHE_PAGES).toEqual(expect.arrayContaining(["/app", "/app/training/workout", "/offline"]));
    expect(PRECACHE_PAGES.some((p) => p.startsWith("/api"))).toBe(false);
  });

  it("fails the install, keeping the old worker, if a core offline page or its files don't store", () => {
    expect(CRITICAL_PAGES).toEqual(["/offline", "/app", "/app/training", "/app/training/workout"]);
    expect(src).toContain("if (critical) missing.push(path);");
    expect(src).toContain("if (required.has(path)) missing.push(path);");
    expect(src).toMatch(/if \(missing\.length > 0\) \{[^}]*throw new Error/);
  });

  it("parses as JavaScript", () => {
    expect(() => new Function(src)).not.toThrow();
  });
});

describe("when the worker registers", () => {
  const prod = { nodeEnv: "production" };
  it("only in production builds", () => {
    expect(serviceWorkerWanted({ nodeEnv: "development" }, {}, null)).toBe(false);
    expect(serviceWorkerWanted(prod, {}, null)).toBe(true);
  });
  it("never when the build switch or the device switch is off", () => {
    expect(serviceWorkerWanted({ ...prod, killSwitch: "off" }, {}, "on")).toBe(false);
    expect(serviceWorkerWanted(prod, {}, "off")).toBe(false);
  });
  it("not under test automation unless a test opts in", () => {
    expect(serviceWorkerWanted(prod, { webdriver: true }, null)).toBe(false);
    expect(serviceWorkerWanted(prod, { webdriver: true }, "on")).toBe(true);
  });
});
