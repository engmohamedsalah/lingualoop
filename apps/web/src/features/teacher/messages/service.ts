import { Prisma, type PrismaClient } from "@lingualoop/db";
import type { Role } from "@lingualoop/types";

export interface MessageActor {
  id: string;
  orgId: string;
  classGroupId: string;
  role: Role;
}

interface ConversationAccess {
  conversationId: string;
  classGroupId: string;
  orgId: string;
  participantIds: string[];
  allActive: boolean;
}

export interface MessageRepository {
  findActiveMember(input: { userId: string; classGroupId: string; orgId: string }): Promise<boolean>;
  findDirectConversation(input: { actorId: string; participantId: string; classGroupId: string; orgId: string }): Promise<{ id: string } | null>;
  createConversation(input: { orgId: string; classGroupId: string; directKey: string; subject: string; participantIds: string[]; createdAt: Date }): Promise<{ id: string; replayed: boolean }>;
  getConversationAccess(input: { conversationId: string; actorId: string }): Promise<ConversationAccess | null>;
  findMessage(input: { conversationId: string; clientMessageId: string }): Promise<{ id: string } | null>;
  createMessage(input: { conversationId: string; senderId: string; clientMessageId: string; body: string; createdAt: Date }): Promise<{ id: string }>;
  touchConversation(input: { conversationId: string; now: Date }): Promise<void>;
}

export async function startConversation(
  repository: Pick<MessageRepository, "findActiveMember" | "findDirectConversation" | "createConversation">,
  input: { actor: MessageActor; participantId: string; subject: string; now: Date },
): Promise<{ ok: true; conversationId: string; replayed: boolean } | { ok: false; code: "participant_unavailable" | "invalid" }> {
  const subject = input.subject.trim().slice(0, 200);
  if (input.participantId === input.actor.id) return { ok: false, code: "invalid" };
  if (!await repository.findActiveMember({ userId: input.participantId, classGroupId: input.actor.classGroupId, orgId: input.actor.orgId })) return { ok: false, code: "participant_unavailable" };
  const existing = await repository.findDirectConversation({ actorId: input.actor.id, participantId: input.participantId, classGroupId: input.actor.classGroupId, orgId: input.actor.orgId });
  if (existing) return { ok: true, conversationId: existing.id, replayed: true };
  const directKey = [input.actor.orgId, input.actor.classGroupId, ...[input.actor.id, input.participantId].sort()].join(":");
  const created = await repository.createConversation({ orgId: input.actor.orgId, classGroupId: input.actor.classGroupId, directKey, subject, participantIds: [input.actor.id, input.participantId], createdAt: input.now });
  return { ok: true, conversationId: created.id, replayed: created.replayed };
}

export async function sendMessage(
  repository: Pick<MessageRepository, "getConversationAccess" | "findMessage" | "createMessage" | "touchConversation">,
  input: { actor: MessageActor; conversationId: string; clientMessageId: string; body: string; now: Date },
): Promise<{ ok: true; messageId: string; replayed: boolean } | { ok: false; code: "conversation_unavailable" | "invalid" }> {
  const body = input.body.trim();
  if (body.length < 1 || body.length > 5_000 || !/^[a-zA-Z0-9_-]{8,100}$/.test(input.clientMessageId)) return { ok: false, code: "invalid" };
  const access = await repository.getConversationAccess({ conversationId: input.conversationId, actorId: input.actor.id });
  if (!access || access.orgId !== input.actor.orgId || access.classGroupId !== input.actor.classGroupId || !access.participantIds.includes(input.actor.id) || !access.allActive) return { ok: false, code: "conversation_unavailable" };
  const existing = await repository.findMessage({ conversationId: input.conversationId, clientMessageId: input.clientMessageId });
  if (existing) return { ok: true, messageId: existing.id, replayed: true };
  const created = await repository.createMessage({ conversationId: input.conversationId, senderId: input.actor.id, clientMessageId: input.clientMessageId, body, createdAt: input.now });
  await repository.touchConversation({ conversationId: input.conversationId, now: input.now });
  return { ok: true, messageId: created.id, replayed: false };
}

export function createPrismaMessageRepository(prisma: PrismaClient): MessageRepository {
  return {
    async findActiveMember(input) {
      return Boolean(await prisma.membership.findFirst({ where: { userId: input.userId, classGroupId: input.classGroupId, status: "active", classGroup: { orgId: input.orgId } }, select: { id: true } }));
    },
    async findDirectConversation(input) {
      const directKey = [input.orgId, input.classGroupId, ...[input.actorId, input.participantId].sort()].join(":");
      const keyed = await prisma.conversation.findUnique({ where: { directKey }, select: { id: true } });
      if (keyed) return keyed;
      const candidates = await prisma.conversation.findMany({
        where: { orgId: input.orgId, classGroupId: input.classGroupId, participants: { some: { userId: input.actorId } } },
        select: { id: true, participants: { select: { userId: true } } },
      });
      return candidates.find((candidate) => candidate.participants.length === 2 && candidate.participants.some((item) => item.userId === input.participantId)) ?? null;
    },
    async createConversation(input) {
      try {
        const created = await prisma.conversation.create({ data: { orgId: input.orgId, classGroupId: input.classGroupId, directKey: input.directKey, subject: input.subject, createdAt: input.createdAt, updatedAt: input.createdAt, participants: { create: input.participantIds.map((userId) => ({ userId })) } }, select: { id: true } });
        return { ...created, replayed: false };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          const winner = await prisma.conversation.findUnique({ where: { directKey: input.directKey }, select: { id: true } });
          if (winner) return { ...winner, replayed: true };
        }
        throw error;
      }
    },
    async getConversationAccess(input) {
      const conversation = await prisma.conversation.findFirst({
        where: { id: input.conversationId, participants: { some: { userId: input.actorId } } },
        include: { participants: { include: { user: { include: { memberships: { select: { classGroupId: true, status: true } } } } } } },
      });
      if (!conversation) return null;
      return {
        conversationId: conversation.id,
        classGroupId: conversation.classGroupId,
        orgId: conversation.orgId,
        participantIds: conversation.participants.map((participant) => participant.userId),
        allActive: conversation.participants.every((participant) => participant.user.memberships.some((membership) => membership.classGroupId === conversation.classGroupId && membership.status === "active")),
      };
    },
    findMessage(input) {
      return prisma.message.findUnique({ where: { conversationId_clientMessageId: input }, select: { id: true } });
    },
    createMessage(input) {
      return prisma.message.create({ data: input, select: { id: true } });
    },
    async touchConversation(input) {
      await prisma.conversation.update({ where: { id: input.conversationId }, data: { updatedAt: input.now } });
    },
  };
}
