"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { completeLessonDelivery, createPrismaLessonDeliveryRepository } from "./lesson-delivery-service";

export async function completeLessonAction(deliveryId: string): Promise<{ ok: boolean; message: string }> {
  const learner = await requireRole("learner");
  const parsed = z.string().min(1).max(100).safeParse(deliveryId);
  if (!parsed.success) return { ok: false, message: "Lesson delivery not found." };
  const result = await completeLessonDelivery(createPrismaLessonDeliveryRepository(prisma), {
    deliveryId: parsed.data,
    learnerId: learner.id,
  });
  if (!result.ok) return { ok: false, message: "Lesson delivery not found." };
  revalidatePath("/app/lessons");
  revalidatePath("/app");
  return { ok: true, message: result.replayed ? "Lesson already completed." : "Lesson marked complete." };
}
