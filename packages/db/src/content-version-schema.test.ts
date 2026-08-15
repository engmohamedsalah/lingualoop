import { describe, expect, it } from "vitest";
import { Prisma } from "./index";

describe("versioned content schema", () => {
  const models = new Map(Prisma.dmmf.datamodel.models.map((model) => [model.name, model]));
  const fields = (name: string) => models.get(name)?.fields.map((field) => field.name) ?? [];

  it("binds assignments and attempts to immutable versions", () => {
    expect(fields("LessonAssignment")).toContain("lessonVersionId");
    expect(fields("TestAssignment")).toContain("testVersionId");
    expect(fields("TestAttempt")).toContain("testVersionId");
    expect(models.get("LessonVersion")).toBeDefined();
    expect(models.get("TestVersion")).toBeDefined();
    expect(models.get("VersionQuestion")).toBeDefined();
  });

  it("stores recipient delivery and per-question manual grades", () => {
    expect(fields("LessonDelivery")).toEqual(expect.arrayContaining(["assignmentId", "learnerId", "status"]));
    expect(fields("TestDelivery")).toEqual(expect.arrayContaining(["assignmentId", "learnerId", "status"]));
    expect(fields("ManualGrade")).toEqual(expect.arrayContaining(["attemptId", "questionId", "graderId", "points"]));
  });
});
