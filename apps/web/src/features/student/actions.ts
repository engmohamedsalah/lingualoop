"use server";

import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { parseNotes } from "@lingualoop/ai";
import type { NewLearningItemInput } from "@lingualoop/types";
import { requireRole } from "@/lib/auth";
import { aiDeps } from "@/lib/ai-deps";
import { createNotification, createPrismaNotificationRepository } from "@/features/notifications/service";
import {
  startOrResumeAttempt,
  submitAttempt,
  type StartAttemptResult,
  type SubmitAttemptResult,
} from "./attempt-service";

/* ---------- AI: parse session notes (preview only — nothing saved yet) ---------- */

export type ParseNotesResult =
  | { ok: true; used: "llm" | "fallback"; items: NewLearningItemInput[] }
  | { ok: false; error: string };

export async function parseNotesAction(rawNotes: string): Promise<ParseNotesResult> {
  await requireRole("learner");
  const notes = rawNotes.trim();
  if (notes.length < 10) return { ok: false, error: "Paste a bit more detail so we can find useful items." };

  const { result, used } = await parseNotes(aiDeps, notes);
  return { ok: true, used, items: result.items };
}

/* ---------- confirm & save extracted items (with per-item validation) ---------- */

const saveItemsSchema = z.array(
  z.object({
    aspect: z.enum(["Vocabulary", "Grammar", "Preposition", "Collocation", "Phrasal verb", "Pronunciation", "Idiom", "Function", "Listening"]),
    fields: z.record(z.string(), z.string()),
    cefrLevel: z.string().min(1),
    skill: z.enum(["Reading", "Listening", "Writing", "Speaking"]),
  }),
).min(1).max(20);

export async function saveParsedItemsAction(rawItems: string): Promise<{ ok: true; saved: number } | { ok: false; error: string }> {
  const user = await requireRole("learner");
  let items: unknown;
  try {
    items = JSON.parse(rawItems);
  } catch {
    return { ok: false, error: "Invalid item data." };
  }
  const parsed = saveItemsSchema.safeParse(items);
  if (!parsed.success) return { ok: false, error: "Some items are invalid — review and try again." };

  const saved = await prisma.$transaction(
    parsed.data.map((item) =>
      prisma.learningItem.create({
        data: {
          userId: user.id,
          aspect: item.aspect,
          fields: JSON.stringify(item.fields),
          cefrLevel: item.cefrLevel,
          skill: item.skill,
          reviewCard: { create: { userId: user.id } },
        },
      }),
    ),
  );

  await createNotification(createPrismaNotificationRepository(prisma), {
    kind: "review_items_ready",
    recipientId: user.id,
    count: saved.length,
  });

  return { ok: true, saved: saved.length };
}

/* ---------- test submission ---------- */

const testIdSchema = z.string().min(1);

export async function startTestAttemptAction(testId: string): Promise<StartAttemptResult> {
  const user = await requireRole("learner");
  const verified = await prisma.user.findUnique({ where: { id: user.id }, select: { emailVerifiedAt: true } });
  if (!verified?.emailVerifiedAt) {
    return { ok: false, code: "unavailable", error: "Verify your email before starting graded work. Open Account to resend the link." };
  }
  const parsed = testIdSchema.safeParse(testId);
  if (!parsed.success) {
    return { ok: false, code: "unavailable", error: "This test is not available." };
  }

  return startOrResumeAttempt(prisma, {
    userId: user.id,
    classGroupId: user.classGroupId,
    testId: parsed.data,
    now: new Date(),
  });
}

const submitTestSchema = z.object({
  attemptId: z.string().min(1),
  answers: z.array(z.object({ questionId: z.string(), answer: z.string() })),
});

export type SubmitTestResult = SubmitAttemptResult;

export async function submitTestAction(formData: FormData): Promise<SubmitTestResult> {
  const user = await requireRole("learner");
  const verified = await prisma.user.findUnique({ where: { id: user.id }, select: { emailVerifiedAt: true } });
  if (!verified?.emailVerifiedAt) {
    return { ok: false, code: "unavailable", error: "Verify your email before submitting graded work." };
  }

  let answers: unknown;
  try {
    answers = JSON.parse(String(formData.get("answers") ?? "[]"));
  } catch {
    return { ok: false, code: "invalid", error: "Invalid submission." };
  }
  const parsed = submitTestSchema.safeParse({
    attemptId: formData.get("attemptId"),
    answers,
  });
  if (!parsed.success) return { ok: false, code: "invalid", error: "Invalid submission." };

  return submitAttempt(prisma, {
    userId: user.id,
    attemptId: parsed.data.attemptId,
    answers: parsed.data.answers,
    now: new Date(),
  });
}
