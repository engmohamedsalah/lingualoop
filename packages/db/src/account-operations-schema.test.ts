import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";

function model(name: string) {
  return Prisma.dmmf.datamodel.models.find((candidate) => candidate.name === name);
}

function fieldNames(value: ReturnType<typeof model>): string[] {
  return value?.fields.map((field) => field.name) ?? [];
}

describe("account operations schema", () => {
  it("stores revocable sessions and one-use account operations", () => {
    expect(fieldNames(model("AuthSession"))).toEqual(expect.arrayContaining(["tokenHash", "userId", "activeMembershipId", "expiresAt", "revokedAt", "lastSeenAt"]));
    expect(fieldNames(model("AccountToken"))).toEqual(expect.arrayContaining(["tokenHash", "userId", "purpose", "expiresAt", "usedAt"]));
    for (const name of ["AccountDeletionRequest", "AuditEvent", "RateLimitBucket", "EmailOutbox"]) expect(model(name)).toBeDefined();
  });
});
