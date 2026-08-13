"use server";

import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireUser } from "@/lib/auth";
import { destroySession } from "@/lib/auth";

const settingsSchema = z.object({
  name: z.string().min(2),
  nativeLanguage: z.string().min(1),
  targetExam: z.string().optional(),
  targetScore: z.string().optional(),
  targetDate: z.string().optional(),
  recordingConsent: z.string().optional(),
  teacherVisibility: z.string().optional(),
  leaderboardVisible: z.string().optional(),
});

export async function saveSettingsAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const parsed = settingsSchema.safeParse({
    name: formData.get("name"),
    nativeLanguage: formData.get("nativeLanguage"),
    targetExam: formData.get("targetExam") || undefined,
    targetScore: formData.get("targetScore") || undefined,
    targetDate: formData.get("targetDate") || undefined,
    recordingConsent: formData.get("recordingConsent") || undefined,
    teacherVisibility: formData.get("teacherVisibility") || undefined,
    leaderboardVisible: formData.get("leaderboardVisible") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "Check the form values." };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      name: parsed.data.name,
      nativeLanguage: parsed.data.nativeLanguage,
      targetExam: parsed.data.targetExam,
      targetScore: parsed.data.targetScore,
      targetDate: parsed.data.targetDate ? new Date(parsed.data.targetDate) : null,
      recordingConsent: parsed.data.recordingConsent === "true",
      teacherVisibility: parsed.data.teacherVisibility === "true",
      leaderboardVisible: parsed.data.leaderboardVisible === "true",
    },
  });
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  await destroySession();
}
