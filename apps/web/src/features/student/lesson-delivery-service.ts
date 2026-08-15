import type { PrismaClient } from "@lingualoop/db";

export interface LessonDeliveryRepository {
  completeOwned(input: {
    deliveryId: string;
    learnerId: string;
    completedAt: Date;
  }): Promise<"changed" | "completed" | "not_found">;
}

export async function completeLessonDelivery(
  repository: LessonDeliveryRepository,
  input: { deliveryId: string; learnerId: string; now?: Date },
): Promise<{ ok: true; replayed: boolean } | { ok: false; code: "not_found" }> {
  const result = await repository.completeOwned({
    deliveryId: input.deliveryId,
    learnerId: input.learnerId,
    completedAt: input.now ?? new Date(),
  });
  if (result === "not_found") return { ok: false, code: "not_found" };
  return { ok: true, replayed: result === "completed" };
}

export function createPrismaLessonDeliveryRepository(prisma: PrismaClient): LessonDeliveryRepository {
  return {
    completeOwned(input) {
      return prisma.$transaction(async (transaction) => {
        const current = await transaction.lessonDelivery.findFirst({
          where: { id: input.deliveryId, learnerId: input.learnerId },
          select: { status: true },
        });
        if (!current || current.status === "cancelled") return "not_found";
        if (current.status === "completed") return "completed";
        const changed = await transaction.lessonDelivery.updateMany({
          where: { id: input.deliveryId, learnerId: input.learnerId, status: { in: ["assigned", "opened"] } },
          data: { status: "completed", completedAt: input.completedAt },
        });
        if (changed.count === 1) {
          await transaction.learningEvent.create({
            data: {
              userId: input.learnerId,
              kind: "lesson_completed",
              sourceType: "lesson_delivery",
              sourceId: input.deliveryId,
              occurredAt: input.completedAt,
            },
          });
          return "changed";
        }
        const replay = await transaction.lessonDelivery.findFirst({
          where: { id: input.deliveryId, learnerId: input.learnerId, status: "completed" },
          select: { id: true },
        });
        return replay ? "completed" : "not_found";
      });
    },
  };
}
