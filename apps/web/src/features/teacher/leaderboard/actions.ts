"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";

export async function updateLeaderboardVisibilityAction(formData: FormData): Promise<void> {
  const user = await requireRole("learner");
  await prisma.user.update({ where: { id: user.id }, data: { leaderboardVisible: formData.get("visible") === "true" } });
  revalidatePath("/app/leaderboard");
  revalidatePath("/account");
}
