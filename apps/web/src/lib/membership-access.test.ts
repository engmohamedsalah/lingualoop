import { describe, expect, it } from "vitest";
import { resolveTeachingScope, selectMembership } from "./membership-access";

describe("selectMembership", () => {
  it("ignores legacy class administrator memberships", () => {
    expect(
      selectMembership(
        [{ id: "m1", role: "admin", status: "active", classGroupId: "c1", orgId: "o1" }],
        ["teacher"],
      ),
    ).toBeNull();
  });

  it("returns null when no membership grants an allowed role", () => {
    expect(selectMembership([], ["teacher"])).toBeNull();
  });

  it("uses membership ID as a stable tie-breaker", () => {
    const selected = selectMembership(
      [
        { id: "m2", role: "learner", status: "active", classGroupId: "c2", orgId: "o2" },
        { id: "m1", role: "learner", status: "active", classGroupId: "c1", orgId: "o1" },
      ],
      ["learner"],
    );

    expect(selected?.id).toBe("m1");
  });

  it.each(["invited", "suspended", "removed"])("does not select a %s membership", (status) => {
    expect(
      selectMembership(
        [{ id: "m1", role: "learner", status, classGroupId: "c1", orgId: "o1" }],
        ["learner"],
      ),
    ).toBeNull();
  });
});

describe("resolveTeachingScope", () => {
  it("denies access when no teaching membership exists", () => {
    expect(resolveTeachingScope([])).toEqual({ ok: false, code: "forbidden" });
  });

  it("denies a legacy class administrator membership", () => {
    expect(
      resolveTeachingScope([
        { id: "m1", role: "admin", status: "active", classGroupId: "c1", orgId: "o1" },
      ]),
    ).toEqual({ ok: false, code: "forbidden" });
  });

  it("returns a concrete tenant scope for a teacher", () => {
    expect(
      resolveTeachingScope([
        { id: "m1", role: "teacher", status: "active", classGroupId: "c1", orgId: "o1" },
      ]),
    ).toEqual({
      ok: true,
      membershipId: "m1",
      classGroupId: "c1",
      orgId: "o1",
      role: "teacher",
    });
  });
});
