import { describe, expect, it } from "vitest";

import { keyKind, safePublicKey, safeServerKey } from "./keys";

// Fake keys shaped like Supabase's; none of these are real.
const jwt = (role: string) =>
  `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role, iss: "supabase" })).toString("base64url")}.sig`;
const PUBLISHABLE = "sb_publishable_test123";
const SECRET = "sb_secret_test123";

describe("Supabase key checks", () => {
  it("recognises new and legacy key formats", () => {
    expect(keyKind(PUBLISHABLE)).toBe("publishable");
    expect(keyKind(SECRET)).toBe("secret");
    expect(keyKind(jwt("anon"))).toBe("anon");
    expect(keyKind(jwt("service_role"))).toBe("service_role");
    expect(keyKind("something-else")).toBe("unknown");
    expect(keyKind(undefined)).toBe("unknown");
  });

  it("never lets a secret or service-role key into the browser", () => {
    expect(safePublicKey(PUBLISHABLE)).toBe(PUBLISHABLE);
    expect(safePublicKey(jwt("anon"))).toBe(jwt("anon"));
    expect(safePublicKey(SECRET)).toBeNull();
    expect(safePublicKey(jwt("service_role"))).toBeNull();
    expect(safePublicKey("")).toBeNull();
  });

  it("refuses a low-privilege key where the server needs elevated access", () => {
    expect(safeServerKey(SECRET)).toBe(SECRET);
    expect(safeServerKey(jwt("service_role"))).toBe(jwt("service_role"));
    expect(safeServerKey(PUBLISHABLE)).toBeNull();
    expect(safeServerKey(jwt("anon"))).toBeNull();
    expect(safeServerKey(undefined)).toBeNull();
  });
});
