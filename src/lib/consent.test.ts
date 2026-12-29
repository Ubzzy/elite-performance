import { describe, expect, it } from "vitest";

import { LIMITS } from "@/lib/profile/schema";

import { healthMetadata, MIN_AGE, needsConsent, readConsent, termsMetadata } from "./consent";

const now = new Date("2027-01-05T12:00:00.000Z");

describe("consent", () => {
  it("asks an account that has agreed to nothing", () => {
    for (const meta of [undefined, null, {}, { display_name: "A" }]) {
      expect(readConsent(meta)).toEqual({ terms: false, health: false });
      expect(needsConsent(readConsent(meta))).toBe(true);
    }
  });

  it("remembers each agreement on its own", () => {
    expect(readConsent(termsMetadata(now))).toEqual({ terms: true, health: false });
    expect(readConsent(healthMetadata(now))).toEqual({ terms: false, health: true });
    expect(needsConsent(readConsent({ ...termsMetadata(now), ...healthMetadata(now) }))).toBe(false);
  });

  it("asks again when the wording has a newer version", () => {
    const old = { ...termsMetadata(now), ...healthMetadata(now), terms_version: "2020-01" };
    expect(readConsent(old)).toEqual({ terms: false, health: true });
  });

  it("does not take a truthy value for a yes", () => {
    expect(readConsent({ ...termsMetadata(now), adult_confirmed: "yes" }).terms).toBe(false);
  });

  it("records when it was given", () => {
    expect(termsMetadata(now).terms_agreed_at).toBe("2027-01-05T12:00:00.000Z");
    expect(healthMetadata(now).health_consent_at).toBe("2027-01-05T12:00:00.000Z");
  });

  it("uses the same minimum age as the profile form", () => {
    expect(LIMITS.age.min).toBe(MIN_AGE);
  });
});
