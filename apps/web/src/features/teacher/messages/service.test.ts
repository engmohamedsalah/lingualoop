import { describe, expect, it, vi } from "vitest";
import { sendMessage, startConversation } from "./service";

const teacher = { id: "teacher-1", orgId: "org-1", classGroupId: "class-1", role: "teacher" as const };
const now = new Date("2026-08-15T12:00:00.000Z");

describe("scoped messaging", () => {
  it("starts or replays a conversation only with an active class member", async () => {
    const db = {
      findActiveMember: vi.fn().mockResolvedValue(true),
      findDirectConversation: vi.fn().mockResolvedValueOnce({ id: "c1" }).mockResolvedValueOnce(null),
      createConversation: vi.fn().mockResolvedValue({ id: "c2", replayed: false }),
    };
    await expect(startConversation(db, { actor: teacher, participantId: "learner-1", subject: "Weekly check-in", now })).resolves.toEqual({ ok: true, conversationId: "c1", replayed: true });
    await expect(startConversation(db, { actor: teacher, participantId: "learner-1", subject: "Weekly check-in", now })).resolves.toEqual({ ok: true, conversationId: "c2", replayed: false });
    db.findActiveMember.mockResolvedValue(false);
    await expect(startConversation(db, { actor: teacher, participantId: "foreign", subject: "Hello", now })).resolves.toEqual({ ok: false, code: "participant_unavailable" });
  });

  it("replays the database winner when concurrent starts collide", async () => {
    const db = {
      findActiveMember: vi.fn().mockResolvedValue(true),
      findDirectConversation: vi.fn().mockResolvedValue(null),
      createConversation: vi.fn().mockResolvedValue({ id: "winner", replayed: true }),
    };
    await expect(startConversation(db, { actor: teacher, participantId: "learner-1", subject: "Hello", now }))
      .resolves.toEqual({ ok: true, conversationId: "winner", replayed: true });
    expect(db.createConversation).toHaveBeenCalledWith(expect.objectContaining({
      directKey: "org-1:class-1:learner-1:teacher-1",
    }));
  });

  it("rejects inactive/shared-class failures and stores idempotent trimmed messages", async () => {
    const db = {
      getConversationAccess: vi.fn().mockResolvedValue({ conversationId: "c1", classGroupId: "class-1", orgId: "org-1", participantIds: ["teacher-1", "learner-1"], allActive: true }),
      findMessage: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "message-1" }),
      createMessage: vi.fn().mockResolvedValue({ id: "message-1" }),
      touchConversation: vi.fn().mockResolvedValue(undefined),
    };
    await expect(sendMessage(db, { actor: teacher, conversationId: "c1", clientMessageId: "client_message_1", body: "  Keep going!  ", now })).resolves.toEqual({ ok: true, messageId: "message-1", replayed: false });
    expect(db.createMessage).toHaveBeenCalledWith(expect.objectContaining({ body: "Keep going!" }));
    await expect(sendMessage(db, { actor: teacher, conversationId: "c1", clientMessageId: "client_message_1", body: "Keep going!", now })).resolves.toEqual({ ok: true, messageId: "message-1", replayed: true });
    db.getConversationAccess.mockResolvedValue({ conversationId: "c1", classGroupId: "class-1", orgId: "org-1", participantIds: ["teacher-1", "learner-1"], allActive: false });
    await expect(sendMessage(db, { actor: teacher, conversationId: "c1", clientMessageId: "client_message_2", body: "Hello", now })).resolves.toEqual({ ok: false, code: "conversation_unavailable" });
  });
});
