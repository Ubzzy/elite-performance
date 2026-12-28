import { afterEach, describe, expect, it, vi } from "vitest";

import { buildVisit, isOwnerVisit, LIVE_HOST, sendVisit, VISIT_URL, visitPage, visitRef } from "./visit-ping";

const live = {
  production: true,
  hostname: LIVE_HOST,
  protocol: "https:",
  origin: `https://${LIVE_HOST}`,
  pathname: "/",
  search: "",
  referrer: "",
  automated: false,
};

describe("visit notice", () => {
  it("sends only from the production build on the live host", () => {
    expect(buildVisit(live)).toEqual({ site: "ELITE PERFORMANCE", page: "/", ref: "", me: false });
    expect(buildVisit({ ...live, production: false })).toBeNull();
    expect(
      buildVisit({ ...live, hostname: "localhost", origin: "http://localhost:3000", protocol: "http:" }),
    ).toBeNull();
    expect(buildVisit({ ...live, hostname: "127.0.0.1" })).toBeNull();
    expect(
      buildVisit({ ...live, hostname: "elite-performance-git-finish-left-ubzzy.vercel.app" }),
    ).toBeNull();
    expect(buildVisit({ ...live, automated: true })).toBeNull();
  });

  it("never sends the query or hash, and shortens every /app page to /app", () => {
    expect(visitPage("/privacy")).toBe("/privacy");
    expect(visitPage("/login?next=/app/settings#x")).toBe("/login");
    expect(visitPage("/app")).toBe("/app");
    expect(visitPage("/app/training/history/2f1c0e1e-1111-4a4a-9b9b-123456789abc")).toBe("/app");
    expect(visitPage("/app/recovery")).toBe("/app");
    expect(visitPage("/apparel")).toBe("/apparel");
    const v = buildVisit({ ...live, pathname: "/app/nutrition", search: "?me&food=oats", referrer: "" })!;
    expect(JSON.stringify(v)).not.toMatch(/oats|nutrition|food/);
    expect(v.page).toBe("/app");
  });

  it("sends the referrer's origin only, and nothing for a move within the site", () => {
    expect(visitRef("https://www.linkedin.com/in/someone?trk=abc#top", live.origin)).toBe(
      "https://www.linkedin.com",
    );
    expect(visitRef(`${live.origin}/login?x=1`, live.origin)).toBe("");
    expect(visitRef("", live.origin)).toBe("");
    expect(visitRef("not a url", live.origin)).toBe("");
  });

  it("marks the owner's own visits with ?me, without sending the rest of the query", () => {
    expect(isOwnerVisit("?me")).toBe(true);
    expect(isOwnerVisit("?a=1&me=1")).toBe(true);
    expect(isOwnerVisit("?meal=1")).toBe(false);
    expect(isOwnerVisit("")).toBe(false);
    const v = buildVisit({ ...live, search: "?me&secret=1" })!;
    expect(v.me).toBe(true);
    expect(JSON.stringify(v)).not.toContain("secret");
  });
});

describe("sending", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses sendBeacon as text/plain, falls back to fetch, and never throws", async () => {
    const beacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { sendBeacon: beacon });
    sendVisit({ site: "s", page: "/", ref: "", me: false });
    expect(beacon).toHaveBeenCalledWith(VISIT_URL, expect.any(Blob));
    const blob = (beacon.mock.calls[0] as unknown as [string, Blob])[1];
    expect(blob.type).toBe("text/plain");

    const f = vi.fn(() => Promise.reject(new Error("offline")));
    vi.stubGlobal("navigator", { sendBeacon: () => false });
    vi.stubGlobal("fetch", f);
    expect(() => sendVisit({ site: "s", page: "/", ref: "", me: false })).not.toThrow();
    expect(f).toHaveBeenCalledWith(VISIT_URL, expect.objectContaining({ mode: "no-cors", keepalive: true }));

    vi.stubGlobal("navigator", {
      sendBeacon: () => {
        throw new Error("blocked");
      },
    });
    expect(() => sendVisit({ site: "s", page: "/", ref: "", me: false })).not.toThrow();
  });
});
