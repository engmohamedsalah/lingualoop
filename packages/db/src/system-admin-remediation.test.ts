import { describe, expect, it } from "vitest";
import { planLegacyAdminRemediation } from "./system-admin-remediation";

describe("legacy class administrator remediation", () => {
  it("auto-removes only the known development seed membership", () => {
    expect(
      planLegacyAdminRemediation(
        [
          { membershipId: "seed-membership", userId: "seed-admin", email: "admin@lingualoop.dev" },
          { membershipId: "other-membership", userId: "other-admin", email: "owner@example.com" },
        ],
        "seed-admin",
      ),
    ).toEqual({
      autoRemoveMembershipIds: ["seed-membership"],
      unresolved: [
        { membershipId: "other-membership", userId: "other-admin", email: "owner@example.com" },
      ],
    });
  });

  it("leaves every membership unresolved when the seed identity is absent", () => {
    const record = {
      membershipId: "membership-1",
      userId: "admin-1",
      email: "owner@example.com",
    };

    expect(planLegacyAdminRemediation([record], null)).toEqual({
      autoRemoveMembershipIds: [],
      unresolved: [record],
    });
  });
});
