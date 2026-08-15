import { describe, expect, it } from "vitest";
import { Prisma } from "./index";

describe("system administrator schema", () => {
  const user = Prisma.dmmf.datamodel.models.find((model) => model.name === "User");

  it("stores platform authority independently from class memberships", () => {
    expect(user?.fields.find((field) => field.name === "platformRole")).toMatchObject({
      type: "String",
      isRequired: false,
    });
  });
});
