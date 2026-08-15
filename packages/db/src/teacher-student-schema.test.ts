import { describe, expect, it } from "vitest";
import { Prisma } from "./index";

describe("teacher and student management schema", () => {
  const models = new Map(Prisma.dmmf.datamodel.models.map((model) => [model.name, model]));

  it("stores private teacher notes and membership lifecycle events", () => {
    expect(models.get("TeacherNote")?.fields.map((field) => field.name)).toEqual(
      expect.arrayContaining(["orgId", "classGroupId", "learnerId", "authorId", "body", "createdAt"]),
    );
    expect(models.get("MembershipEvent")?.fields.map((field) => field.name)).toEqual(
      expect.arrayContaining(["membershipId", "actorId", "kind", "reason", "createdAt"]),
    );
  });

  it("keeps organization-owned item bank rows inside the tenant lifecycle", () => {
    const itemBank = models.get("ItemBankItem");
    expect(itemBank?.fields.find((field) => field.name === "organization")).toMatchObject({
      relationFromFields: ["orgId"],
      relationToFields: ["id"],
    });
  });
});
