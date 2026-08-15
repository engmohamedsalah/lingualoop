import { describe, expect, it } from "vitest";
import {
  learnerAssignmentWhere,
  preferAccessibleAssignment,
  preferAccessibleAssignments,
} from "./assessment-policy";

const now = new Date("2026-08-14T12:00:00.000Z");
const access = { userId: "u1", classGroupId: "c1", now };

function assignment(overrides: Partial<{
  id: string;
  classGroupId: string;
  learnerId: string | null;
  status: string;
  dueDate: Date | null;
  testStatus: string;
}> = {}) {
  return {
    id: overrides.id ?? "a1",
    classGroupId: overrides.classGroupId ?? "c1",
    learnerId: overrides.learnerId ?? null,
    status: overrides.status ?? "assigned",
    dueDate: overrides.dueDate ?? null,
    test: { status: overrides.testStatus ?? "published" },
  };
}

describe("learnerAssignmentWhere", () => {
  it("requires tenant, recipient, lifecycle, publication, and due-date access", () => {
    expect(learnerAssignmentWhere({ ...access, testId: "t1" })).toEqual({
      AND: [
        { classGroupId: "c1" },
        { status: "assigned" },
        {
          OR: [
            { deliveries: { some: { learnerId: "u1", status: { not: "cancelled" } } } },
            { AND: [{ deliveries: { none: {} } }, { OR: [{ learnerId: null }, { learnerId: "u1" }] }] },
          ],
        },
        { OR: [{ testVersion: { status: "published" } }, { testVersionId: null, test: { status: "published" } }] },
        { OR: [{ availableAt: null }, { availableAt: { lte: now } }] },
        { OR: [{ dueDate: null }, { dueDate: { gte: now } }] },
        { testId: "t1" },
      ],
    });
  });

  it("scopes lesson lookups to the lesson or class-wide tests", () => {
    expect(learnerAssignmentWhere({ ...access, lessonId: "lesson-1" })).toMatchObject({
      AND: expect.arrayContaining([{ OR: [{ lessonId: "lesson-1" }, { lessonId: null }] }]),
    });
  });
});

describe("preferAccessibleAssignment", () => {
  it("filters unavailable targeted assignments before applying precedence", () => {
    const classWideFuture = assignment({ id: "class-wide", dueDate: new Date("2026-08-15T00:00:00.000Z") });
    const targetedExpired = assignment({
      id: "targeted",
      learnerId: "u1",
      dueDate: new Date("2026-08-13T00:00:00.000Z"),
    });

    expect(preferAccessibleAssignment([classWideFuture, targetedExpired], access)).toEqual(classWideFuture);
  });

  it("prefers an accessible learner-specific assignment", () => {
    const classWide = assignment({ id: "class-wide" });
    const targeted = assignment({ id: "targeted", learnerId: "u1" });

    expect(preferAccessibleAssignment([classWide, targeted], access)).toEqual(targeted);
  });

  it.each([
    assignment({ classGroupId: "other-class" }),
    assignment({ learnerId: "other-user" }),
    assignment({ status: "revoked" }),
    assignment({ testStatus: "draft" }),
  ])("rejects an unavailable assignment", (candidate) => {
    expect(preferAccessibleAssignment([candidate], access)).toBeNull();
  });
});

describe("preferAccessibleAssignments", () => {
  it("returns one preferred assignment per test", () => {
    const classWide = { ...assignment({ id: "class-wide" }), testId: "test-1" };
    const targeted = { ...assignment({ id: "targeted", learnerId: "u1" }), testId: "test-1" };

    expect(preferAccessibleAssignments([classWide, targeted], access)).toEqual([targeted]);
  });
});
