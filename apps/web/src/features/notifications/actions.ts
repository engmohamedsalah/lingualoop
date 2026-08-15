"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireUser } from "@/lib/auth";
import {
  createPrismaNotificationRepository,
  markAllNotificationsRead,
  markNotificationRead,
} from "./service";

const notificationIdsSchema = z.array(z.string().min(1).max(100)).min(1).max(50);

export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const parsed = notificationIdsSchema.safeParse(formData.getAll("notificationId"));
  if (!parsed.success) return;
  await markNotificationRead(createPrismaNotificationRepository(prisma), {
    notificationIds: parsed.data,
    userId: user.id,
    now: new Date(),
  });
  revalidatePath("/notifications");
  revalidatePath("/app");
  revalidatePath("/teach");
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const user = await requireUser();
  await markAllNotificationsRead(createPrismaNotificationRepository(prisma), { userId: user.id, now: new Date() });
  revalidatePath("/notifications");
  revalidatePath("/app");
  revalidatePath("/teach");
}
