import { describe, expect, it, vi } from "vitest";
import { listClassMemberships, roleDestination, selectClassMembership, sessionDestination } from "./service";

function membership(overrides: Partial<ReturnType<typeof activeMembership>> = {}) {
  return { ...activeMembership(), ...overrides };
}

function activeMembership() {
  return {
    id: "m1",
    userId: "u1",
    role: "learner",
    status: "active",
    classGroupId: "c1",
    classGroup: {
      id: "c1",
      name: "Morning Cohort",
      org: { id: "o1", name: "Morning Language Academy" },
    },
  };
}

function membershipDb(records: ReturnType<typeof activeMembership>[]) {
  return {
    membership: {
      findMany: vi.fn().mockResolvedValue(records),
      findFirst: vi.fn().mockResolvedValue(records[0] ?? null),
    },
  };
}

describe("listClassMemberships", () => {
  it("returns only active memberships owned by the identity with recognized roles", async () => {
    const db = membershipDb([
      activeMembership(),
      membership({ id: "m2", status: "suspended" }),
      membership({ id: "m3", userId: "someone-else" }),
      membership({ id: "m4", role: "observer" }),
    ]);

    await expect(listClassMemberships(db, "u1")).resolves.toEqual([
      {
        membershipId: "m1",
        organizationId: "o1",
        organizationName: "Morning Language Academy",
        classGroupId: "c1",
        className: "Morning Cohort",
        role: "learner",
        status: "active",
      },
    ]);
  });
});

describe("selectClassMembership", () => {
  it("returns an active membership owned by the signed-in identity", async () => {
    const db = membershipDb([activeMembership()]);
    await expect(selectClassMembership(db, { userId: "u1", membershipId: "m1" })).resolves.toMatchObject({
      ok: true,
      membership: { membershipId: "m1", classGroupId: "c1", role: "learner" },
    });
  });

  it.each(["invited", "suspended", "removed"])("rejects a %s membership", async (status) => {
    const db = membershipDb([membership({ status })]);
    await expect(selectClassMembership(db, { userId: "u1", membershipId: "m1" })).resolves.toEqual({
      ok: false,
      code: "membership_unavailable",
    });
  });

  it("rejects a membership owned by another identity", async () => {
    const db = membershipDb([membership({ userId: "u2" })]);
    await expect(selectClassMembership(db, { userId: "u1", membershipId: "m1" })).resolves.toEqual({
      ok: false,
      code: "membership_unavailable",
    });
  });
});

describe("class context destinations", () => {
  it.each([
    ["learner", "/app"],
    ["teacher", "/teach"],
  ] as const)("routes %s memberships to %s", (role, destination) => {
    expect(roleDestination(role)).toBe(destination);
  });

  it("routes membershipless identities to join and multiple unselected memberships to the chooser", () => {
    expect(sessionDestination({ platformRole: null, role: null, membershipCount: 0 })).toBe("/join");
    expect(sessionDestination({ platformRole: null, role: null, membershipCount: 2 })).toBe("/choose-class");
  });
});
