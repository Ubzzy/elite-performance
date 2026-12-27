import { describe, expect, it } from "vitest";

import { syncBannerKind } from "./sync-banner";

const base = { conflicts: 0, refused: 0, waiting: 0, online: true, hidden: false };

describe("sync banner", () => {
  it("offers Fix for a refused set outside the workout", () => {
    expect(syncBannerKind({ ...base, refused: 1 })).toBe("refused");
  });

  it("hides Fix during a workout, where the row says Not saved", () => {
    expect(syncBannerKind({ ...base, refused: 1, hidden: true })).toBeNull();
    expect(syncBannerKind({ ...base, refused: 1, waiting: 2, online: false, hidden: true })).toBeNull();
  });

  it("still shows a clash everywhere, first", () => {
    expect(syncBannerKind({ ...base, conflicts: 1, refused: 1, hidden: true })).toBe("conflict");
  });

  it("shows offline and waiting lines outside the workout", () => {
    expect(syncBannerKind({ ...base, online: false })).toBe("offline");
    expect(syncBannerKind({ ...base, waiting: 3 })).toBe("waiting");
    expect(syncBannerKind(base)).toBeNull();
  });
});
