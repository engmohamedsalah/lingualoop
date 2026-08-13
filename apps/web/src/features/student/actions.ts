"use server";

import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { parseNotes } from "@lingualoop/ai";
import type { NewLearningItemInput } from "@lingualoop/types";
import { requireUser } from "@/lib/auth";
import { aiDeps } from "@/lib/ai-deps";

/* ---------- AI: parse session notes into learning items ---------- */

export type ParseNotesResult =
  | { ok: true; used: "llm" | "fallback"; items: NewLearningItemInput[]; saved: number }
  | { ok: false; error: string };

export async function parseNotesAction(rawNotes: string): Promise<ParseNotesResult> {
  const user = await requireUser();
  const notes = rawNotes.trim();
  if (notes.length < 10) return { ok: false, error: "Paste a bit more detail so we can find useful items." };

  const { result, used } = await parseNotes(aiDeps, notes);
  const saved = await Promise.all(
    result.items.map((item) =>
      prisma.learningItem.create({
        data: {
          userId: user.id,
          aspect: item.aspect,
          fields: JSON.stringify(item.fields),
          cefrLevel: item.cefrLevel,
          skill: item.skill,
        },
      }),
    ),
  );

  await prisma.notification.create({
    data: {
      userId: user.id,
      kind: "reminder",
      payload: JSON.stringify({ text: `AI added ${saved.length} items from your session.` }),
    },
  });

  return { ok: true, used, items: result.items, saved: saved.length };
}

/* ---------- test submission ---------- */

const submitTestSchema = z.object({
  testId: z.string().min(1),
  answers: z.array(z.object({ questionId: z.string(), answer: z.string() })),
});

export type SubmitTestResult = { ok: true; score: number; maxScore: number; perSkill: Record<string, { correct: number; total: number }> } | { ok: false; error: string };

export async function submitTestAction(formData: FormData): Promise<SubmitTestResult> {
  const user = await requireUser();
  const parsed = submitTestSchema.safeParse({
    testId: formData.get("testId"),
    answers: JSON.parse(String(formData.get("answers") ?? "[]")),
  });
  if (!parsed.success) return { ok: false, error: "Invalid submission." };

  const test = await prisma.test.findUnique({
    where: { id: parsed.data.testId },
    include: { questions: { orderBy: { sortOrder: "asc" } } },
  });
  if (!test) return { ok: false, error: "Test not found." };

  const byId = new Map(test.questions.map((q) => [q.id, q]));
  let score = 0;
  let maxScore = 0;
  const perSkill: Record<string, { correct: number; total: number }> = {};

  for (const q of test.questions) {
    maxScore += q.points;
    perSkill[q.skill] ??= { correct: 0, total: 0 };
    perSkill[q.skill]!.total += q.points;
  }
  for (const a of parsed.data.answers) {
    const q = byId.get(a.questionId);
    if (!q) continue;
    if (q.type === "mcq") {
      const options = JSON.parse(q.options) as string[];
      const correct = options[q.points > 0 ? Number(a.answer) : -1];
      if (correct && correct === q.answer) {
        score += q.points;
        perSkill[q.skill]!.correct += q.points;
      }
    } else if (q.type === "gapFill") {
      if (a.answer.trim().toLowerCase() === q.answer.trim().toLowerCase()) {
        score += q.points;
        perSkill[q.skill]!.correct += q.points;
      }
    }
  }

  await prisma.testAttempt.create({
    data: {
      testId: test.id,
      userId: user.id,
      score,
      maxScore,
      perSkill: JSON.stringify(perSkill),
      status: "completed",
      completedAt: new Date(),
    },
  });

  // update progress snapshots per skill (estimate)
  for (const [skill, v] of Object.entries(perSkill)) {
    const pct = v.total > 0 ? v.correct / v.total : 0;
    const level = pct >= 0.85 ? "B2" : pct >= 0.6 ? "B1" : pct >= 0.4 ? "A2" : "A1";
    await prisma.progressSnapshot.create({
      data: { userId: user.id, skill, level },
    });
  }

  return { ok: true, score, maxScore, perSkill };
}
