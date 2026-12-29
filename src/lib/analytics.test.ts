import { describe, expect, it } from "vitest";

import { analyticsAllowed, countedUrl } from "./analytics";
import { LIVE_HOST } from "./brand";
import { cleanSource, rememberSource, SOURCE_KEY, storedSource } from "./signup-source";

const live = { production: true, hostname: LIVE_HOST, protocol: "https:", automated: false };

describe("visitor counter", () => {
  it("runs only on the live site, for real browsers", () => {
    expect(analyticsAllowed(live)).toBe(true);
    expect(analyticsAllowed({ ...live, production: false })).toBe(false);
    expect(analyticsAllowed({ ...live, hostname: "localhost", protocol: "http:" })).toBe(false);
    expect(analyticsAllowed({ ...live, hostname: "elite-performance-git-x.vercel.app" })).toBe(false);
    expect(analyticsAllowed({ ...live, automated: true })).toBe(false);
  });

  it("never sends which app page was opened, a query or a hash", () => {
    const o = `https://${LIVE_HOST}`;
    expect(countedUrl(`${o}/app/recovery`)).toBe(`${o}/app`);
    expect(countedUrl(`${o}/app/training/library?exercise=squat`)).toBe(`${o}/app`);
    expect(countedUrl(`${o}/reset?token_hash=secret&type=recovery#x`)).toBe(`${o}/reset`);
    expect(countedUrl(`${o}/applause`)).toBe(`${o}/applause`);
    expect(countedUrl("not a url")).toBeNull();
  });

  it("keeps the name of the link that brought them, cleaned", () => {
    const o = `https://${LIVE_HOST}`;
    expect(countedUrl(`${o}/?from=CS-Club&token=1`)).toBe(`${o}/?from=cs-club`);
    expect(countedUrl(`${o}/?from=a@b.com`)).toBe(`${o}/`);
  });
});

describe("sign-up source", () => {
  function store() {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  }

  it("accepts short plain labels only", () => {
    expect(cleanSource("reddit")).toBe("reddit");
    expect(cleanSource(" CS-Club ")).toBe("cs-club");
    for (const bad of ["", null, "-x", "a b", "<script>", "me@x.com", "a".repeat(31)])
      expect(cleanSource(bad)).toBeNull();
  });

  it("remembers the first link, not a later one", () => {
    const s = store();
    rememberSource("", s);
    expect(storedSource(s)).toBeNull();
    rememberSource("?from=reddit", s);
    rememberSource("?from=discord", s);
    expect(storedSource(s)).toBe("reddit");
  });

  it("ignores a stored value that was tampered with, and blocked storage", () => {
    const s = store();
    s.setItem(SOURCE_KEY, "not ok!");
    expect(storedSource(s)).toBeNull();
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(storedSource(blocked)).toBeNull();
    expect(() => rememberSource("?from=x", blocked)).not.toThrow();
  });
});
