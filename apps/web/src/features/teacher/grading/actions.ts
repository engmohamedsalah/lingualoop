"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { createNotification, createPrismaNotificationRepository } from "@/features/notifications/service";
import { createPrismaGradingRepository, gradeAttempt } from "./service";

const gradeSchema = z.object({
  attemptId: z.string().min(1).max(100),
  grades: z.array(z.object({
    questionId: z.string().min(1).max(100),
    points: z.number().int().min(0),
    feedback: z.string().max(2_000),
  })).min(1).max(100),
});

export type GradeActionResult = { ok: true; message: string } | { ok: false; message: string };

export async function gradeAttemptAction(formData: FormData): Promise<GradeActionResult> {
  const actor = await requireTeachingContext();
  const parsed = gradeSchema.safeParse({
    attemptId: formData.get("attemptId"),
    grades: parseJson(formData.get("grades")),
  });
  if (!parsed.success) return { ok: false, message: "Check every score and feedback field." };
  const result = await gradeAttempt(createPrismaGradingRepository(prisma), {
    actor,
    input: parsed.data,
    now: new Date(),
  });
  if (!result.ok) {
    return {
      ok: false,
      message: result.code === "attempt_not_found"
        ? "This attempt is not available in your active class."
        : result.code === "already_graded"
          ? "This result was already finalized with different grades."
          : "One or more points exceed the question maximum.",
    };
  }
  if (result.gradingStatus === "graded" && !result.replayed) {
    const attempt = await prisma.testAttempt.findUnique({
      where: { id: parsed.data.attemptId },
      include: { test: { select: { title: true } } },
    });
    if (attempt) {
      await createNotification(createPrismaNotificationRepository(prisma), {
        kind: "grading_completed",
        recipientId: attempt.userId,
        attemptId: attempt.id,
        title: `${attempt.test.title}: ${result.score}/${result.maxScore}`,
      });
    }
  }
  revalidatePath("/teach/grading");
  revalidatePath(`/teach/grading/${parsed.data.attemptId}`);
  revalidatePath(`/app/tests/history/${parsed.data.attemptId}`);
  return {
    ok: true,
    message: result.replayed
      ? "These grades were already finalized."
      : result.gradingStatus === "graded"
        ? `Result finalized: ${result.score}/${result.maxScore}.`
        : `Partial grade saved: ${result.score}/${result.maxScore}.`,
  };
}

function parseJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(typeof value === "string" ? value : "[]") as unknown;
  } catch {
    return [];
  }
}
