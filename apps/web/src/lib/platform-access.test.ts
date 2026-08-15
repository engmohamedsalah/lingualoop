import { describe, expect, it } from "vitest";
import { isPlatformRole, sessionDestination } from "./platform-access";

describe("platform access", () => {
  it("routes a System Admin without a class membership to administration", () => {
    expect(
      sessionDestination({ platformRole: "system_admin", role: null, membershipCount: 0 }),
    ).toBe("/admin");
  });

  it("routes class identities without granting platform authority", () => {
    expect(sessionDestination({ platformRole: null, role: "teacher", membershipCount: 1 })).toBe(
      "/teach",
    );
    expect(sessionDestination({ platformRole: null, role: "learner", membershipCount: 1 })).toBe(
      "/app",
    );
    expect(sessionDestination({ platformRole: null, role: null, membershipCount: 2 })).toBe(
      "/choose-class",
    );
    expect(sessionDestination({ platformRole: null, role: null, membershipCount: 0 })).toBe(
      "/join",
    );
  });

  it("accepts only the explicit platform role", () => {
    expect(isPlatformRole("system_admin")).toBe(true);
    expect(isPlatformRole("admin")).toBe(false);
    expect(isPlatformRole("teacher")).toBe(false);
  });
});
