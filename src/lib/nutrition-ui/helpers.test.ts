import { describe, expect, it, vi } from "vitest";

import type { DailyLog, FoodEntry, RecoveryCheckin } from "@/lib/types";

import { addWater, toggleTaken, updateDailyLog } from "./daily-log";
import { addDays, relativeDayLabel } from "./dates";
import {
  buildEntry,
  cleanMacros,
  copyEntries,
  defaultSlotForTime,
  entryFromSavedMeal,
  groupBySlot,
  savedMealFromEntry,
} from "./entries";
import { checkinFromDraft, draftFrom } from "./recovery";
import { hasOverrides, parseTargetsForm } from "./targets-form";

const entry = (over: Partial<FoodEntry>): FoodEntry => ({
  id: "e1",
  userId: "u",
  eatenOn: "2026-12-25",
  meal: "lunch",
  name: "Chili",
  savedMealId: null,
  isEstimate: true,
  source: "estimate",
  foodRef: null,
  portionGrams: null,
  createdAt: "2026-12-25T12:00:00.000Z",
  calories: 500,
  proteinG: 35,
  carbsG: 50,
  fatG: 14,
  fiberG: 12,
  ...over,
});

describe("dates", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-26", 0)).toBe("2026-12-26");
  });
  it("labels relative days", () => {
    expect(relativeDayLabel("2026-12-26", "2026-12-26")).toBe("Today");
    expect(relativeDayLabel("2026-12-25", "2026-12-26")).toBe("Yesterday");
    expect(relativeDayLabel("2026-12-27", "2026-12-26")).toBe("Tomorrow");
  });
});

describe("entries", () => {
  it("picks a slot from the time of day", () => {
    expect(defaultSlotForTime(new Date(2026, 0, 1, 7, 0))).toBe("breakfast");
    expect(defaultSlotForTime(new Date(2026, 0, 1, 12, 30))).toBe("lunch");
    expect(defaultSlotForTime(new Date(2026, 0, 1, 16, 0))).toBe("snack");
    expect(defaultSlotForTime(new Date(2026, 0, 1, 19, 0))).toBe("dinner");
    expect(defaultSlotForTime(new Date(2026, 0, 1, 23, 0))).toBe("snack");
  });

  it("groups by slot, oldest first, with every slot present", () => {
    const g = groupBySlot([
      entry({ id: "b", createdAt: "2026-12-25T13:00:00.000Z" }),
      entry({ id: "a", createdAt: "2026-12-25T12:00:00.000Z" }),
      entry({ id: "s", meal: "snack" }),
    ]);
    expect(g.lunch.map((e) => e.id)).toEqual(["a", "b"]);
    expect(g.snack).toHaveLength(1);
    expect(g.breakfast).toEqual([]);
    expect(g.dinner).toEqual([]);
  });

  it("cleans invalid macros to 0", () => {
    expect(cleanMacros({ calories: -5, proteinG: Number.NaN, carbsG: 10.04 })).toEqual({
      calories: 0,
      proteinG: 0,
      carbsG: 10,
      fatG: 0,
      fiberG: 0,
    });
  });

  it("builds a quick-add entry with a fallback name", () => {
    const e = buildEntry(
      { id: "x", userId: "u", eatenOn: "2026-12-26", meal: "snack", createdAt: "t" },
      { name: "  ", calories: 200, proteinG: 20, isEstimate: true },
    );
    expect(e.name).toBe("Quick add");
    expect(e.isEstimate).toBe(true);
    expect(e.fatG).toBe(0);
  });

  it("round-trips saved meals", () => {
    const saved = savedMealFromEntry(entry({}), "m1");
    expect(saved).toMatchObject({ id: "m1", name: "Chili", calories: 500, proteinG: 35 });
    const back = entryFromSavedMeal(
      { id: "e9", userId: "u", eatenOn: "2026-12-26", meal: "dinner", createdAt: "t" },
      saved,
    );
    expect(back).toMatchObject({ savedMealId: "m1", isEstimate: false, meal: "dinner", calories: 500 });
  });

  it("copies a day or a slot with fresh ids and the new date", () => {
    let n = 0;
    const src = [entry({ id: "a" }), entry({ id: "b", meal: "dinner" })];
    const all = copyEntries(src, {
      toDate: "2026-12-26",
      newId: () => `n${++n}`,
      now: "2026-12-26T08:00:00.000Z",
    });
    expect(all.map((e) => [e.id, e.eatenOn])).toEqual([
      ["n1", "2026-12-26"],
      ["n2", "2026-12-26"],
    ]);
    expect(all[0].createdAt < all[1].createdAt).toBe(true);
    const dinner = copyEntries(src, {
      toDate: "2026-12-26",
      slot: "dinner",
      newId: () => "z",
      now: "2026-12-26T08:00:00.000Z",
    });
    expect(dinner).toHaveLength(1);
    expect(dinner[0].meal).toBe("dinner");
    expect(src[0].id).toBe("a");
  });
});

describe("daily log updates", () => {
  it("serialises updates and re-reads the latest log", async () => {
    let stored: DailyLog = { userId: "u", logDate: "2026-12-26", waterMl: 0, supplementsTaken: [] };
    const store = {
      getDailyLog: vi.fn(async () => {
        await new Promise((r) => setTimeout(r, 5));
        return { ...stored };
      }),
      saveDailyLog: vi.fn(async (log: DailyLog) => {
        await new Promise((r) => setTimeout(r, 5));
        stored = log;
        return log;
      }),
    };
    await Promise.all([
      updateDailyLog(store, "2026-12-26", (l) => addWater(l, 250)),
      updateDailyLog(store, "2026-12-26", (l) => addWater(l, 500)),
      updateDailyLog(store, "2026-12-26", (l) => toggleTaken(l, "s1", true)),
    ]);
    expect(stored.waterMl).toBe(750);
    expect(stored.supplementsTaken).toEqual(["s1"]);
  });

  it("keeps going after a failed update", async () => {
    let fail = true;
    const store = {
      getDailyLog: async () => ({ userId: "u", logDate: "d", waterMl: 0, supplementsTaken: [] }),
      saveDailyLog: async (log: DailyLog) => {
        if (fail) {
          fail = false;
          throw new Error("offline");
        }
        return log;
      },
    };
    await expect(updateDailyLog(store, "d", (l) => addWater(l, 250))).rejects.toThrow("offline");
    await expect(updateDailyLog(store, "d", (l) => addWater(l, 250))).resolves.toMatchObject({
      waterMl: 250,
    });
  });

  it("never lets water go negative and toggles supplements", () => {
    const log: DailyLog = { userId: "u", logDate: "d", waterMl: 200, supplementsTaken: ["a"] };
    expect(addWater(log, -500).waterMl).toBe(0);
    expect(toggleTaken(log, "a", false).supplementsTaken).toEqual([]);
    expect(toggleTaken(log, "a", true).supplementsTaken).toEqual(["a"]);
  });
});

describe("recovery draft", () => {
  const existing: RecoveryCheckin = {
    id: "c1",
    userId: "u",
    checkinDate: "2026-12-26",
    sleepHours: 7,
    sleepQuality: 4,
    energy: 9,
    soreness: 2,
    stress: 1,
    painFlag: false,
    note: "ok",
  };
  it("prefills from an existing check-in and clamps scales", () => {
    expect(draftFrom(existing, 8)).toMatchObject({ sleepHours: 7, energy: 5, note: "ok" });
  });
  it("defaults sleep to the typical hours", () => {
    expect(draftFrom(null, 7.5)).toMatchObject({ sleepHours: 7.5, sleepQuality: 3, painFlag: false });
    expect(draftFrom(null, null).sleepHours).toBeNull();
  });
  it("normalises a draft into a check-in", () => {
    const c = checkinFromDraft(
      { ...draftFrom(null, 7.3), note: "   " },
      { id: "n", userId: "u", checkinDate: "2026-12-26" },
    );
    expect(c.sleepHours).toBe(7.5);
    expect(c.note).toBeNull();
  });
});

describe("targets form", () => {
  const empty = { calories: "", proteinG: "", carbsG: "", fatG: "", fiberG: "", waterMl: "" };
  it("treats empty fields as calculated", () => {
    expect(parseTargetsForm(empty, "metric")).toEqual({ overrides: {}, errors: {} });
    expect(hasOverrides({})).toBe(false);
  });
  it("parses numbers and converts water from fl oz", () => {
    const { overrides, errors } = parseTargetsForm(
      { ...empty, calories: "2400", proteinG: "160.4", waterMl: "100" },
      "imperial",
    );
    expect(errors).toEqual({});
    expect(overrides).toEqual({ calories: 2400, proteinG: 160, waterMl: 2957 });
    expect(hasOverrides(overrides)).toBe(true);
  });
  it("rejects negatives, garbage and implausible values", () => {
    const { overrides, errors } = parseTargetsForm(
      { ...empty, calories: "-1", fatG: "abc", proteinG: "9000" },
      "metric",
    );
    expect(overrides).toEqual({});
    expect(Object.keys(errors).sort()).toEqual(["calories", "fatG", "proteinG"]);
  });
});
