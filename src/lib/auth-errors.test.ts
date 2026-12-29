import { describe, expect, it } from "vitest";

import { friendlyAuthError, resetRequestError } from "./auth-errors";

describe("auth messages", () => {
  it("explains a used or expired link", () => {
    expect(friendlyAuthError("Email link is invalid or has expired")).toMatch(/expired or was already used/);
    expect(friendlyAuthError("Token has expired or is invalid")).toMatch(/expired or was already used/);
  });

  it("keeps the service's own words for a rejected password", () => {
    const m = "New password should be different from the old password.";
    expect(friendlyAuthError(m)).toBe(m);
  });

  it("hides anything it doesn't recognise", () => {
    expect(friendlyAuthError("pq: relation foo")).toBe("Something went wrong. Please try again.");
  });

  it("never says whether an address has an account", () => {
    expect(resetRequestError(undefined)).toBeNull();
    expect(resetRequestError("User not found")).toBeNull();
    expect(resetRequestError("Email address not authorized")).toMatch(/couldn't send/);
    expect(resetRequestError("email rate limit exceeded")).toMatch(/Too many attempts/);
  });
});
