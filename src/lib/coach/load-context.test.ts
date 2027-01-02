import { describe, expect, it } from "vitest";

import { LocalDataStore, MemoryStorage } from "@/lib/data/local-store";
import { addDaysIso } from "@/lib/domain/coach/context";

import { loadCoachContext, MissingProfileError } from "./load-context";
import { demoContext } from "./test-fixtures";

describe("loadCoachContext", () => {
  it("loads windowed data through the DataStore", async () => {
    const { data } = await demoContext();
    expect(data.sessions.length).toBeGreaterThan(0);
    const starts = data.sessions.map((s) => s.session.startedAt);
    expect(starts).toEqual([...starts].sort().reverse()); // newest first
    expect(data.foodEntries.every((e) => e.eatenOn >= addDaysIso(data.today, -13))).toBe(true);
    expect(data.checkins.every((c) => c.checkinDate >= addDaysIso(data.today, -27))).toBe(true);
    expect(data.targets?.proteinG).toBeGreaterThan(0);
    expect(data.program).not.toBeNull();
  });

  it("throws a clear error when there is no profile yet", async () => {
    await expect(loadCoachContext(new LocalDataStore(new MemoryStorage()))).rejects.toBeInstanceOf(
      MissingProfileError,
    );
  });
});
