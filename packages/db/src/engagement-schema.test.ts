import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";

const model = (name: string) => Prisma.dmmf.datamodel.models.find((candidate) => candidate.name === name);
const fields = (name: string) => model(name)?.fields.map((field) => field.name) ?? [];

describe("engagement schema", () => {
  it("stores class-scoped conversations and challenge participation", () => {
    expect(fields("Conversation")).toEqual(expect.arrayContaining(["orgId", "classGroupId", "directKey", "createdAt"]));
    expect(fields("Message")).toEqual(expect.arrayContaining(["conversationId", "senderId", "body", "createdAt", "clientMessageId"]));
    expect(fields("Challenge")).toEqual(expect.arrayContaining(["classGroupId", "kind", "startsAt", "endsAt", "targetValue", "status"]));
    expect(model("ConversationParticipant")).toBeDefined();
    expect(model("ChallengeParticipant")).toBeDefined();
  });
});
