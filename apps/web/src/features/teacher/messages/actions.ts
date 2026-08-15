"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { createNotification, createPrismaNotificationRepository } from "@/features/notifications/service";
import { createPrismaMessageRepository, sendMessage, startConversation } from "./service";

export async function startConversationAction(formData: FormData): Promise<void> {
  const actor = await requireRole("teacher");
  const parsed = z.object({ participantId: z.string().min(1).max(100), subject: z.string().max(200) }).safeParse({ participantId: formData.get("participantId"), subject: formData.get("subject") ?? "" });
  if (!parsed.success) return;
  const result = await startConversation(createPrismaMessageRepository(prisma), { actor, ...parsed.data, now: new Date() });
  if (result.ok) redirect(`/teach/messages/${result.conversationId}`);
}

const sendSchema = z.object({ conversationId: z.string().min(1).max(100), clientMessageId: z.string().regex(/^[a-zA-Z0-9_-]{8,100}$/), body: z.string().trim().min(1).max(5_000) });

export async function sendMessageAction(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireRole("learner", "teacher");
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Write a message of up to 5,000 characters." };
  const result = await sendMessage(createPrismaMessageRepository(prisma), { actor, ...parsed.data, now: new Date() });
  if (!result.ok) return { ok: false, error: "This conversation is no longer available." };
  if (!result.replayed) {
    const participant = await prisma.conversationParticipant.findFirst({ where: { conversationId: parsed.data.conversationId, userId: { not: actor.id } }, select: { userId: true } });
    if (participant) await createNotification(createPrismaNotificationRepository(prisma), { kind: "new_message", recipientId: participant.userId, conversationId: parsed.data.conversationId, senderName: actor.name });
  }
  revalidatePath(`/teach/messages/${parsed.data.conversationId}`);
  revalidatePath(`/app/messages/${parsed.data.conversationId}`);
  revalidatePath("/notifications");
  return { ok: true };
}
