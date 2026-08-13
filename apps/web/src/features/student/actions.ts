"use server";

import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { parseNotes } from "@lingualoop/ai";
import type { NewLearningItemInput } from "@lingualoop/types";
import { requireUser } from "@/lib/auth";
import { aiDeps } from "@/lib/ai-deps";

/* ---------- AI: parse session notes (preview only — nothing saved yet) ---------- */

export type ParseNotesResult =
  | { ok: true; used: "llm" | "fallback"; items: NewLearningItemInput[] }
  | { ok: false; error: string };

export async function parseNotesAction(rawNotes: string): Promise<ParseNotesResult> {
  const user = await requireUser();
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
  const user = await requireUser();
  let items: unknown;
  try {
    items = JSON.parse(rawItems);
  } catch {
    return { ok: false, error: "Invalid item data." };
  }
  const parsed = saveItemsSchema.safeParse(items);
  if (!parsed.success) return { ok: false, error: "Some items are invalid — review and try again." };

  const saved = await Promise.all(
    parsed.data.map((item) =>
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
      payload: JSON.stringify({ text: `${saved.length} new items are ready in your review queue.` }),
    },
  });

  return { ok: true, saved: saved.length };
}

/* ---------- test submission ---------- */

const submitTestSchema = z.object({
  testId: z.string().min(1),
  answers: z.array(z.object({ questionId: z.string(), answer: z.string() })),
});

export type SubmitTestResult =
  | { ok: true; score: number; maxScore: number; manualCount: number; perSkill: Record<string, { correct: number; total: number }> }
  | { ok: false; error: string };

export async function submitTestAction(formData: FormData): Promise<SubmitTestResult> {
  const user = await requireUser();
  if (user.role === "teacher" && !user.canLearn) return { ok: false, error: "Only learners can submit tests." };

  const parsed = submitTestSchema.safeParse({
    testId: formData.get("testId"),
    answers: JSON.parse(String(formData.get("answers") ?? "[]")),
  });
  if (!parsed.success) return { ok: false, error: "Invalid submission." };

  // The test must be assigned to the learner's class.
  const assignment = await prisma.testAssignment.findFirst({
    where: { testId: parsed.data.testId, classGroupId: user.classGroupId ?? "__none__", status: "assigned" },
    include: { test: { include: { questions: { orderBy: { sortOrder: "asc" } } } } },
  });
  if (!assignment) return { ok: false, error: "This test is not assigned to your class." };

  const attempts = await prisma.testAttempt.count({
    where: { testId: assignment.test.id, userId: user.id, status: "completed" },
  });
  if (attempts >= assignment.attemptsAllowed) {
    return { ok: false, error: `No attempts left — this test allows ${assignment.attemptsAllowed}.` };
  }

  const test = assignment.test;
  const byId = new Map(test.questions.map((q) => [q.id, q]));
  let score = 0;
  let maxScore = 0;
  let manualCount = 0;
  const perSkill: Record<string, { correct: number; total: number }> = {};

  // Auto-graded types only (mcq, gapFill); reading/writing/listening are reviewed by the teacher.
  for (const q of test.questions) {
    if (q.type === "mcq" || q.type === "gapFill") {
      maxScore += q.points;
      perSkill[q.skill] ??= { correct: 0, total: 0 };
      perSkill[q.skill]!.total += q.points;
    } else {
      manualCount += 1;
    }
  }
  for (const a of parsed.data.answers) {
    const q = byId.get(a.questionId);
    if (!q) continue;
    if (q.type === "mcq") {
      const options = JSON.parse(q.options) as string[];
      const chosen = options[Number(a.answer)];
      if (chosen && chosen === q.answer) {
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

  return { ok: true, score, maxScore, manualCount, perSkill };
}
