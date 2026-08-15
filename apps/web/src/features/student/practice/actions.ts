"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { createPrismaPracticeRepository, recordPracticeAttempt } from "./service";

const submissionSchema = z.object({
  attemptId: z.string().regex(/^[a-zA-Z0-9_-]{8,100}$/),
  cardId: z.string().min(1).max(100),
  mode: z.enum(["flashcard", "gap_fill", "sentence_build", "listening", "writing", "speaking"]),
  rating: z.enum(["again", "hard", "good", "easy"]),
  answer: z.unknown(),
});

export type PracticeActionResult = { ok: true; message: string } | { ok: false; error: string };

export async function submitPracticeAction(input: unknown): Promise<PracticeActionResult> {
  const user = await requireRole("learner");
  const parsed = submissionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That practice response is invalid." };

  const result = await recordPracticeAttempt(createPrismaPracticeRepository(prisma), {
    attemptId: parsed.data.attemptId,
    cardId: parsed.data.cardId,
    mode: parsed.data.mode,
    rating: parsed.data.rating,
    answer: parsed.data.answer,
    userId: user.id,
    now: new Date(),
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.code === "not_found" ? "This review card is no longer available." : "That practice response is invalid.",
    };
  }

  revalidatePath("/app");
  revalidatePath("/app/review");
  revalidatePath("/app/study-plan");
  revalidatePath("/app/progress");

  const days = result.schedule?.intervalDays;
  const message = result.replayed
    ? "This answer was already saved."
    : days === 0
      ? "Saved. Review it again later today."
      : `Scheduled in ${days ?? 1} day${days === 1 ? "" : "s"}.`;
  return { ok: true, message };
}
