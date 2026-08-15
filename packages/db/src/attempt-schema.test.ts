import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";

function model(name: string) {
  const found = Prisma.dmmf.datamodel.models.find((item) => item.name === name);
  if (!found) throw new Error(`Missing Prisma model: ${name}`);
  return found;
}

describe("assignment-owned attempt schema", () => {
  it("exposes additive attempt fields with migration-safe defaults", () => {
    const fields = new Map(model("TestAttempt").fields.map((field) => [field.name, field]));

    expect(fields.get("assignmentId")).toMatchObject({ type: "String", isRequired: false });
    expect(fields.get("attemptNumber")).toMatchObject({ type: "Int", isRequired: true, default: 1 });
    expect(fields.get("answers")).toMatchObject({ type: "String", isRequired: true, default: "[]" });
    expect(fields.get("manualCount")).toMatchObject({ type: "Int", isRequired: true, default: 0 });
    expect(fields.get("gradingStatus")).toMatchObject({ type: "String", isRequired: true, default: "not_graded" });
    expect(fields.get("expiresAt")).toMatchObject({ type: "DateTime", isRequired: false });
  });

  it("restricts assignment deletion and uniquely numbers attempts per learner assignment", () => {
    const attempt = model("TestAttempt");
    expect(attempt.fields.find((field) => field.name === "assignment")).toMatchObject({
      type: "TestAssignment",
      isRequired: false,
      relationOnDelete: "Restrict",
    });
    expect(attempt.uniqueFields).toContainEqual(["assignmentId", "userId", "attemptNumber"]);
    expect(model("TestAssignment").fields.find((field) => field.name === "attempts")).toMatchObject({
      type: "TestAttempt",
      isList: true,
    });
  });
});
