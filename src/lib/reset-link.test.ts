import { describe, expect, it } from "vitest";

import { readResetLink } from "./reset-link";

const at = (rest: string) => readResetLink(`https://example.com/reset${rest}`);

describe("reset link", () => {
  it("reads the token from the email's link", () => {
    expect(at("?token_hash=abc123&type=recovery")).toEqual({ kind: "token", tokenHash: "abc123" });
  });

  it("ignores a token meant for something else", () => {
    expect(at("?token_hash=abc123&type=email")).toEqual({ kind: "none" });
  });

  it("understands Supabase's default link and its errors", () => {
    expect(at("?code=xyz")).toEqual({ kind: "code" });
    expect(at("?error=access_denied&error_code=otp_expired")).toEqual({ kind: "error" });
    expect(at("#error=access_denied&error_code=otp_expired")).toEqual({ kind: "error" });
  });

  it("shows the request form for a plain visit", () => {
    expect(at("")).toEqual({ kind: "none" });
    expect(readResetLink("nope")).toEqual({ kind: "none" });
  });
});
