import type { PrismaClient } from "@lingualoop/db";

export async function ensureSpecialPracticeCard(prisma: PrismaClient, input: { userId: string; mode: "writing" | "speaking" }): Promise<string> {
  const itemId = `practice-${input.mode}-${input.userId}`;
  const cardId = `review-${input.mode}-${input.userId}`;
  const prompt = input.mode === "writing"
    ? "Describe a habit that helps you learn and explain why it works."
    : "Give your opinion about the best way to learn a language and support it with an example.";
  await prisma.learningItem.upsert({
    where: { id: itemId },
    update: {},
    create: {
      id: itemId,
      userId: input.userId,
      aspect: "Function",
      fields: JSON.stringify({ f1: prompt, f2: input.mode === "writing" ? "Write a developed response." : "Record and review your response." }),
      cefrLevel: "B1",
      skill: input.mode === "writing" ? "Writing" : "Speaking",
      reviewCard: { create: { id: cardId, userId: input.userId } },
    },
  });
  const card = await prisma.reviewCard.findFirst({ where: { id: cardId, userId: input.userId, learningItemId: itemId }, select: { id: true } });
  if (!card) throw new Error("practice_card_not_created");
  return card.id;
}
