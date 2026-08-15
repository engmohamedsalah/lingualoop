import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";

function model(name: string) {
  const found = Prisma.dmmf.datamodel.models.find((item) => item.name === name);
  if (!found) throw new Error(`Missing Prisma model: ${name}`);
  return found;
}

describe("class lifecycle schema", () => {
  it("persists membership state and its lifecycle actors", () => {
    const fields = new Map(model("Membership").fields.map((field) => [field.name, field]));

    expect(fields.get("status")).toMatchObject({ type: "String", isRequired: true, default: "active" });
    expect(fields.get("joinedAt")).toMatchObject({ type: "DateTime", isRequired: false });
    expect(fields.get("invitedById")).toMatchObject({ type: "String", isRequired: false });
    expect(fields.get("invitedBy")).toMatchObject({ type: "User", isRequired: false });
  });

  it("stores only hashed class join codes with rotation metadata", () => {
    const fields = new Map(model("ClassJoinCode").fields.map((field) => [field.name, field]));

    expect(fields.has("code")).toBe(false);
    expect(fields.get("codeHash")).toMatchObject({ type: "String", isUnique: true, isRequired: true });
    expect(fields.get("codeHint")).toMatchObject({ type: "String", isRequired: true });
    expect(fields.get("expiresAt")).toMatchObject({ type: "DateTime", isRequired: false });
    expect(fields.get("revokedAt")).toMatchObject({ type: "DateTime", isRequired: false });
    expect(fields.get("useCount")).toMatchObject({ type: "Int", isRequired: true, default: 0 });
  });

  it("keeps one learner request per class and records resolution", () => {
    const request = model("ClassJoinRequest");
    const fields = new Map(request.fields.map((field) => [field.name, field]));

    expect(fields.get("status")).toMatchObject({ type: "String", isRequired: true, default: "pending" });
    expect(fields.get("joinCodeId")).toMatchObject({ type: "String", isRequired: false });
    expect(fields.get("joinCode")).toMatchObject({ type: "ClassJoinCode", isRequired: false });
    expect(fields.get("resolvedById")).toMatchObject({ type: "String", isRequired: false });
    expect(fields.get("resolvedAt")).toMatchObject({ type: "DateTime", isRequired: false });
    expect(request.uniqueFields).toContainEqual(["classGroupId", "learnerId"]);
  });

  it("stores hashed, expiring, revocable targeted invitations", () => {
    const fields = new Map(model("ClassInvite").fields.map((field) => [field.name, field]));

    expect(fields.has("token")).toBe(false);
    expect(fields.get("tokenHash")).toMatchObject({ type: "String", isUnique: true, isRequired: true });
    expect(fields.get("email")).toMatchObject({ type: "String", isRequired: false });
    expect(fields.get("expiresAt")).toMatchObject({ type: "DateTime", isRequired: true });
    expect(fields.get("revokedAt")).toMatchObject({ type: "DateTime", isRequired: false });
    expect(fields.get("acceptedById")).toMatchObject({ type: "String", isRequired: false });
  });

  it("maps the legacy plaintext column to an unread nullable field", () => {
    const fields = new Map(model("ClassGroup").fields.map((field) => [field.name, field]));

    expect(fields.has("inviteCode")).toBe(false);
    expect(fields.get("inviteCodeDeprecated")).toMatchObject({ type: "String", isRequired: false });
    expect(fields.get("primaryInstructorId")).toMatchObject({ type: "String", isRequired: false });
  });
});
