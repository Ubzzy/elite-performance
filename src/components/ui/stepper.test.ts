import { describe, expect, it } from "vitest";

import { draftValue } from "./stepper";

describe("draftValue", () => {
  it("reads numbers as they are typed", () => {
    expect(draftValue("9")).toBe(9);
    expect(draftValue("90")).toBe(90);
    expect(draftValue("90.")).toBe(90);
    expect(draftValue("92.5")).toBe(92.5);
    expect(draftValue(" 60 ")).toBe(60);
  });
  it("treats an empty field as no value and half-typed text as not ready", () => {
    expect(draftValue("")).toBeNull();
    expect(draftValue("  ")).toBeNull();
    expect(draftValue(".")).toBeUndefined();
    expect(draftValue("-")).toBeUndefined();
  });
});
