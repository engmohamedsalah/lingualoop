import { Prisma, type PrismaClient } from "@lingualoop/db";
import { z } from "zod";
import { findAccessibleAssignment } from "./assessment-policy";

export type StartAttemptResult =
  | {
      ok: true;
      attemptId: string;
      attemptNumber: number;
      expiresAt: string | null;
      attemptsRemaining: number;
    }
  | { ok: false; code: "unavailable" | "attempts_exhausted"; error: string };

export interface StartAttemptInput {
  userId: string;
  classGroupId: string;
  testId: string;
  now: Date;
}

const submittedAnswersSchema = z
  .array(z.object({ questionId: z.string().min(1), answer: z.string().max(20_000) }))
  .max(500);
const optionsSchema = z.array(z.string());
const skillSchema = z.enum(["Reading", "Listening", "Writing", "Speaking"]);
const perSkillSchema = z.record(
  skillSchema,
  z.object({ correct: z.number().int().nonnegative(), total: z.number().int().nonnegative() }),
);

export interface SubmittedAnswer {
  questionId: string;
  answer: string;
}

export interface SubmitAttemptInput {
  userId: string;
  attemptId: string;
  answers: SubmittedAnswer[];
  now: Date;
}

export type SubmitAttemptResult =
  | {
      ok: true;
      status: "completed";
      score: number;
      maxScore: number;
      manualCount: number;
      perSkill: Record<string, { correct: number; total: number }>;
    }
  | { ok: true; status: "expired"; manualCount: number }
  | { ok: false; code: "unavailable" | "invalid"; error: string };

interface AttemptSummary {
  id: string;
  attemptNumber: number;
  expiresAt: Date | null;
}

function toStartResult(
  attempt: AttemptSummary,
  attemptsAllowed: number,
  attemptsUsed: number,
): StartAttemptResult {
  return {
    ok: true,
    attemptId: attempt.id,
    attemptNumber: attempt.attemptNumber,
    expiresAt: attempt.expiresAt?.toISOString() ?? null,
    attemptsRemaining: Math.max(0, attemptsAllowed - attemptsUsed),
  };
}

interface PersistedAttemptResult {
  status: string;
  score: number;
  maxScore: number;
  manualCount: number;
  perSkill: string;
}

function toPersistedSubmitResult(attempt: PersistedAttemptResult): SubmitAttemptResult {
  if (attempt.status === "expired") {
    return { ok: true, status: "expired", manualCount: attempt.manualCount };
  }
  if (attempt.status !== "completed") {
    return { ok: false, code: "unavailable", error: "This attempt is not available." };
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(attempt.perSkill);
  } catch {
    return { ok: false, code: "invalid", error: "The stored attempt result is invalid." };
  }
  const perSkill = perSkillSchema.safeParse(decoded);
  if (!perSkill.success) {
    return { ok: false, code: "invalid", error: "The stored attempt result is invalid." };
  }

  return {
    ok: true,
    status: "completed",
    score: attempt.score,
    maxScore: attempt.maxScore,
    manualCount: attempt.manualCount,
    perSkill: perSkill.data,
  };
}

interface GradedSubmission {
  answers: SubmittedAnswer[];
  score: number;
  maxScore: number;
  manualCount: number;
  perSkill: Record<string, { correct: number; total: number }>;
}

function gradeSubmission(
  questions: Array<{
    id: string;
    type: string;
    skill: string;
    points: number;
    options: string;
    answer: string;
  }>,
  rawAnswers: SubmittedAnswer[],
): GradedSubmission | null {
  const parsed = submittedAnswersSchema.safeParse(rawAnswers);
  if (!parsed.success) return null;

  const answersByQuestion = new Map<string, string>();
  for (const answer of parsed.data) {
    if (answersByQuestion.has(answer.questionId)) return null;
    answersByQuestion.set(answer.questionId, answer.answer);
  }

  const questionsById = new Map(questions.map((question) => [question.id, question]));
  if (parsed.data.some((answer) => !questionsById.has(answer.questionId))) return null;

  let score = 0;
  let maxScore = 0;
  let manualCount = 0;
  const perSkill = new Map<string, { correct: number; total: number }>();

  for (const question of questions) {
    const submitted = answersByQuestion.get(question.id);
    if (question.type !== "mcq" && question.type !== "gapFill") {
      if (submitted?.trim()) manualCount += 1;
      continue;
    }

    const skill = skillSchema.safeParse(question.skill);
    if (!skill.success) return null;
    maxScore += question.points;
    const skillResult = perSkill.get(skill.data) ?? { correct: 0, total: 0 };
    skillResult.total += question.points;
    perSkill.set(skill.data, skillResult);
    if (submitted === undefined || submitted.trim() === "") continue;

    let correct = false;
    if (question.type === "mcq") {
      let decodedOptions: unknown;
      try {
        decodedOptions = JSON.parse(question.options);
      } catch {
        return null;
      }
      const options = optionsSchema.safeParse(decodedOptions);
      if (!options.success || !/^\d+$/.test(submitted)) return null;
      const optionIndex = Number(submitted);
      if (!Number.isSafeInteger(optionIndex) || optionIndex >= options.data.length) return null;
      correct = options.data[optionIndex] === question.answer;
    } else {
      correct = submitted.trim().toLowerCase() === question.answer.trim().toLowerCase();
    }

    if (correct) {
      score += question.points;
      skillResult.correct += question.points;
    }
  }

  return { answers: parsed.data, score, maxScore, manualCount, perSkill: Object.fromEntries(perSkill) };
}

function levelForRatio(correct: number, total: number): string {
  const ratio = total > 0 ? correct / total : 0;
  return ratio >= 0.85 ? "B2" : ratio >= 0.6 ? "B1" : ratio >= 0.4 ? "A2" : "A1";
}

export async function startOrResumeAttempt(
  db: PrismaClient,
  input: StartAttemptInput,
): Promise<StartAttemptResult> {
  const assignment = await findAccessibleAssignment(db, input);
  if (!assignment) {
    return { ok: false, code: "unavailable", error: "This test is not available." };
  }

  try {
    return await db.$transaction(async (transaction) => {
      const current = await transaction.testAttempt.findFirst({
        where: {
          assignmentId: assignment.id,
          userId: input.userId,
          status: "in_progress",
        },
        orderBy: { attemptNumber: "desc" },
      });

      if (current && (!current.expiresAt || current.expiresAt > input.now)) {
        const attemptsUsed = await transaction.testAttempt.count({
          where: { assignmentId: assignment.id, userId: input.userId },
        });
        return toStartResult(current, assignment.attemptsAllowed, attemptsUsed);
      }

      await transaction.testAttempt.updateMany({
        where: {
          assignmentId: assignment.id,
          userId: input.userId,
          status: "in_progress",
          expiresAt: { lte: input.now },
        },
        data: { status: "expired", completedAt: input.now, gradingStatus: "not_graded" },
      });

      const attemptsUsed = await transaction.testAttempt.count({
        where: { assignmentId: assignment.id, userId: input.userId },
      });
      if (attemptsUsed >= assignment.attemptsAllowed) {
        return {
          ok: false,
          code: "attempts_exhausted",
          error: `No attempts left — this test allows ${assignment.attemptsAllowed}.`,
        };
      }

      const expiresAt = assignment.test.timeLimitMin
        ? new Date(input.now.getTime() + assignment.test.timeLimitMin * 60_000)
        : null;
      const created = await transaction.testAttempt.create({
        data: {
          assignmentId: assignment.id,
          testId: assignment.testId,
          testVersionId: assignment.testVersionId,
          userId: input.userId,
          attemptNumber: attemptsUsed + 1,
          startedAt: input.now,
          expiresAt,
        },
      });

      return toStartResult(created, assignment.attemptsAllowed, attemptsUsed + 1);
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      throw error;
    }

    const winner = await db.testAttempt.findFirst({
      where: {
        assignmentId: assignment.id,
        userId: input.userId,
        status: "in_progress",
      },
      orderBy: { attemptNumber: "desc" },
    });
    if (!winner) throw error;
    if (winner.expiresAt && winner.expiresAt <= input.now) {
      await db.testAttempt.updateMany({
        where: {
          id: winner.id,
          userId: input.userId,
          status: "in_progress",
          expiresAt: { lte: input.now },
        },
        data: { status: "expired", completedAt: input.now },
      });
      return startOrResumeAttempt(db, input);
    }

    const attemptsUsed = await db.testAttempt.count({
      where: { assignmentId: assignment.id, userId: input.userId },
    });
    return toStartResult(winner, assignment.attemptsAllowed, attemptsUsed);
  }
}

export async function submitAttempt(
  db: PrismaClient,
  input: SubmitAttemptInput,
): Promise<SubmitAttemptResult> {
  const validatedAnswers = submittedAnswersSchema.safeParse(input.answers);
  if (!validatedAnswers.success) {
    return { ok: false, code: "invalid", error: "Invalid submission." };
  }

  return db.$transaction(async (transaction) => {
    const attempt = await transaction.testAttempt.findFirst({
      where: { id: input.attemptId, userId: input.userId },
      include: {
        testVersion: { include: { questions: { orderBy: { sortOrder: "asc" } } } },
        assignment: {
          include: {
            test: { include: { questions: { orderBy: { sortOrder: "asc" } } } },
            testVersion: { include: { questions: { orderBy: { sortOrder: "asc" } } } },
          },
        },
      },
    });

    if (
      !attempt?.assignment ||
      attempt.assignment.status !== "assigned" ||
      (attempt.testVersionId
        ? attempt.testVersion?.status !== "published"
        : attempt.assignment.test.status !== "published") ||
      attempt.testId !== attempt.assignment.testId ||
      (attempt.testVersionId !== null && attempt.testVersionId !== attempt.assignment.testVersionId)
    ) {
      return { ok: false, code: "unavailable", error: "This attempt is not available." };
    }
    if (attempt.status !== "in_progress") return toPersistedSubmitResult(attempt);

    const questions = attempt.testVersion?.questions ?? attempt.assignment.test.questions;
    const graded = gradeSubmission(questions, validatedAnswers.data);
    if (!graded) return { ok: false, code: "invalid", error: "Invalid submission." };

    const expired = Boolean(attempt.expiresAt && attempt.expiresAt <= input.now);
    const update = expired
      ? {
          answers: JSON.stringify(graded.answers),
          manualCount: graded.manualCount,
          gradingStatus: "not_graded",
          status: "expired",
          score: 0,
          maxScore: 0,
          perSkill: "{}",
          completedAt: input.now,
        }
      : {
          answers: JSON.stringify(graded.answers),
          manualCount: graded.manualCount,
          gradingStatus: graded.manualCount > 0 ? "pending_manual" : "graded",
          status: "completed",
          score: graded.score,
          maxScore: graded.maxScore,
          perSkill: JSON.stringify(graded.perSkill),
          completedAt: input.now,
        };

    const claimed = await transaction.testAttempt.updateMany({
      where: { id: attempt.id, userId: input.userId, status: "in_progress" },
      data: update,
    });
    if (claimed.count === 0) {
      const persisted = await transaction.testAttempt.findFirst({
        where: { id: attempt.id, userId: input.userId },
      });
      return persisted
        ? toPersistedSubmitResult(persisted)
        : { ok: false, code: "unavailable", error: "This attempt is not available." };
    }

    if (expired) return { ok: true, status: "expired", manualCount: graded.manualCount };

    await transaction.learningEvent.create({
      data: {
        userId: input.userId,
        kind: "test_completed",
        sourceType: "test_attempt",
        sourceId: attempt.id,
        occurredAt: input.now,
      },
    });

    for (const [skill, result] of Object.entries(graded.perSkill)) {
      await transaction.progressSnapshot.create({
        data: {
          userId: input.userId,
          skill,
          level: levelForRatio(result.correct, result.total),
        },
      });
    }

    return {
      ok: true,
      status: "completed",
      score: graded.score,
      maxScore: graded.maxScore,
      manualCount: graded.manualCount,
      perSkill: graded.perSkill,
    };
  });
}
