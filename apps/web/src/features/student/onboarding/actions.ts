"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import {
  completePlacement,
  createPrismaOnboardingRepository,
  saveOnboardingStep,
  submitPlacementAnswer,
} from "./service";

export type OnboardingActionResult = { ok: true; nextHref: string } | { ok: false; error: string };

export async function saveOnboardingAction(formData: FormData): Promise<OnboardingActionResult> {
  const user = await requireRole("learner");
  const step = Number(formData.get("step"));
  const data = step === 1
    ? {
        nativeLanguage: String(formData.get("nativeLanguage") ?? ""),
        targetExam: String(formData.get("targetExam") ?? "") || undefined,
        targetScore: String(formData.get("targetScore") ?? "") || undefined,
        targetDate: String(formData.get("targetDate") ?? "") || undefined,
      }
    : step === 2
      ? {
          learningMode: String(formData.get("learningMode") ?? ""),
          vibe: String(formData.get("vibe") ?? ""),
          timezone: String(formData.get("timezone") ?? "UTC"),
          notificationAssignments: formData.get("notificationAssignments") === "on",
          notificationReminders: formData.get("notificationReminders") === "on",
        }
      : {
          recordingConsent: formData.get("recordingConsent") === "on",
          teacherVisibility: formData.get("teacherVisibility") === "on",
        };

  const result = await saveOnboardingStep(createPrismaOnboardingRepository(prisma), {
    userId: user.id,
    step,
    data,
    now: new Date(),
  });
  if (!result.ok) return result;
  revalidatePath("/app");
  return { ok: true, nextHref: result.nextStep ? `/app/onboarding?step=${result.nextStep}` : "/app/placement" };
}

const placementSubmissionSchema = z.object({
  attemptId: z.string().min(1),
  answers: z.array(z.object({ questionId: z.string().min(1), answer: z.string().min(1) })).min(1).max(50),
});

export async function submitPlacementAction(input: unknown): Promise<OnboardingActionResult> {
  const user = await requireRole("learner");
  const parsed = placementSubmissionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Answer every placement question." };
  const repository = createPrismaOnboardingRepository(prisma);
  for (const answer of parsed.data.answers) {
    const result = await submitPlacementAnswer(repository, {
      userId: user.id,
      attemptId: parsed.data.attemptId,
      ...answer,
    });
    if (!result.ok && result.code !== "duplicate") {
      return { ok: false, error: "Your placement answers could not be saved." };
    }
  }
  const completed = await completePlacement(repository, {
    userId: user.id,
    attemptId: parsed.data.attemptId,
    now: new Date(),
  });
  if (!completed.ok) return { ok: false, error: completed.code === "incomplete" ? "Answer every placement question." : "Placement could not be completed." };
  revalidatePath("/app");
  revalidatePath("/app/progress");
  return { ok: true, nextHref: "/app" };
}
