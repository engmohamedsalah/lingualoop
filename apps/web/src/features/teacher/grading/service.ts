import { z } from "zod";
import type { PrismaClient } from "@lingualoop/db";
import type { GradeInput, ScopedSessionUser } from "@lingualoop/types";

const answersSchema = z.array(z.object({ questionId: z.string(), answer: z.string() }));
const perSkillSchema = z.record(z.string(), z.object({ correct: z.number(), total: z.number() }));

export interface ManualQuestionRecord {
  id: string;
  skill: string;
  points: number;
  learnerAnswer: string;
  prompt?: string;
  rubric?: string;
}

export interface GradeableAttemptRecord {
  attemptId: string;
  learnerId: string;
  gradingStatus: string;
  objectiveScore: number;
  objectiveMaxScore: number;
  objectivePerSkill: Record<string, { correct: number; total: number }>;
  questions: ManualQuestionRecord[];
  existingGrades: Array<{ questionId: string; points: number; feedback: string }>;
  persistedScore: number;
  persistedMaxScore: number;
}

interface PersistGradesInput {
  attemptId: string;
  graderId: string;
  grades: Array<{ questionId: string; points: number; feedback: string }>;
  gradingStatus: "pending_manual" | "graded";
  finalScore: number;
  finalMaxScore: number;
  perSkill: Record<string, { correct: number; total: number }>;
  gradedAt: Date;
}

export interface GradingRepository {
  findGradeableAttempt(input: { orgId: string; classGroupId: string; attemptId: string }): Promise<GradeableAttemptRecord | null>;
  persistGrades(input: PersistGradesInput): Promise<void>;
}

type GradeResult =
  | { ok: true; gradingStatus: "pending_manual" | "graded"; score: number; maxScore: number; replayed: boolean }
  | { ok: false; code: "attempt_not_found" | "invalid_grade" | "already_graded" };

export async function gradeAttempt(
  repository: GradingRepository,
  input: { actor: ScopedSessionUser; input: GradeInput; now: Date },
): Promise<GradeResult> {
  if (!input.input.attemptId || input.input.grades.length === 0 || input.input.grades.length > 100) {
    return { ok: false, code: "invalid_grade" };
  }
  const attempt = await repository.findGradeableAttempt({
    orgId: input.actor.orgId,
    classGroupId: input.actor.classGroupId,
    attemptId: input.input.attemptId,
  });
  if (!attempt) return { ok: false, code: "attempt_not_found" };

  const questions = new Map(attempt.questions.map((question) => [question.id, question]));
  const submitted = new Map<string, { questionId: string; points: number; feedback: string }>();
  for (const rawGrade of input.input.grades) {
    const question = questions.get(rawGrade.questionId);
    const feedback = rawGrade.feedback.trim();
    if (
      !question ||
      submitted.has(rawGrade.questionId) ||
      !Number.isInteger(rawGrade.points) ||
      rawGrade.points < 0 ||
      rawGrade.points > question.points ||
      feedback.length > 2_000
    ) {
      return { ok: false, code: "invalid_grade" };
    }
    submitted.set(rawGrade.questionId, { ...rawGrade, feedback });
  }

  if (attempt.gradingStatus === "graded") {
    return sameGrades(attempt.existingGrades, [...submitted.values()])
      ? {
          ok: true,
          gradingStatus: "graded",
          score: attempt.persistedScore,
          maxScore: attempt.persistedMaxScore,
          replayed: true,
        }
      : { ok: false, code: "already_graded" };
  }

  const merged = new Map(attempt.existingGrades.map((grade) => [grade.questionId, grade]));
  for (const grade of submitted.values()) merged.set(grade.questionId, grade);
  const allGrades = [...merged.values()];
  const complete = attempt.questions.every((question) => merged.has(question.id));
  const manualScore = allGrades.reduce((total, grade) => total + grade.points, 0);
  const manualMax = attempt.questions.reduce((total, question) => total + question.points, 0);
  const perSkill = structuredClone(attempt.objectivePerSkill);
  for (const question of attempt.questions) {
    const grade = merged.get(question.id);
    const current = perSkill[question.skill] ?? { correct: 0, total: 0 };
    current.total += question.points;
    current.correct += grade?.points ?? 0;
    perSkill[question.skill] = current;
  }
  const score = attempt.objectiveScore + manualScore;
  const maxScore = attempt.objectiveMaxScore + manualMax;
  const gradingStatus = complete ? "graded" : "pending_manual";
  await repository.persistGrades({
    attemptId: attempt.attemptId,
    graderId: input.actor.id,
    grades: [...submitted.values()],
    gradingStatus,
    finalScore: score,
    finalMaxScore: maxScore,
    perSkill,
    gradedAt: input.now,
  });
  return { ok: true, gradingStatus, score, maxScore, replayed: false };
}

export function createPrismaGradingRepository(prisma: PrismaClient): GradingRepository {
  return {
    async findGradeableAttempt(input) {
      const attempt = await prisma.testAttempt.findFirst({
        where: {
          id: input.attemptId,
          status: "completed",
          gradingStatus: { in: ["pending_manual", "graded"] },
          assignment: { classGroupId: input.classGroupId, classGroup: { orgId: input.orgId } },
        },
        include: {
          testVersion: { include: { questions: { orderBy: { sortOrder: "asc" } } } },
          manualGrades: { orderBy: { questionId: "asc" } },
        },
      });
      if (!attempt?.testVersion) return null;
      const answers = decodeAnswers(attempt.answers);
      if (!answers) return null;
      const answerMap = new Map(answers.map((answer) => [answer.questionId, answer.answer]));
      const questions = attempt.testVersion.questions.flatMap<ManualQuestionRecord>((question) => {
        if (question.type === "mcq" || question.type === "gapFill") return [];
        const learnerAnswer = answerMap.get(question.id)?.trim() ?? "";
        return learnerAnswer
          ? [{
              id: question.id,
              skill: question.skill,
              points: question.points,
              learnerAnswer,
              prompt: question.prompt,
              rubric: question.answer,
            }]
          : [];
      });
      if (questions.length === 0) return null;
      const objectivePerSkill = decodePerSkill(attempt.perSkill);
      if (!objectivePerSkill) return null;
      return {
        attemptId: attempt.id,
        learnerId: attempt.userId,
        gradingStatus: attempt.gradingStatus,
        objectiveScore: attempt.score,
        objectiveMaxScore: attempt.maxScore,
        objectivePerSkill,
        questions,
        existingGrades: attempt.manualGrades.map(({ questionId, points, feedback }) => ({ questionId, points, feedback })),
        persistedScore: attempt.score,
        persistedMaxScore: attempt.maxScore,
      };
    },
    persistGrades(input) {
      return prisma.$transaction(async (transaction) => {
        for (const grade of input.grades) {
          await transaction.manualGrade.upsert({
            where: { attemptId_questionId: { attemptId: input.attemptId, questionId: grade.questionId } },
            create: {
              attemptId: input.attemptId,
              questionId: grade.questionId,
              graderId: input.graderId,
              points: grade.points,
              feedback: grade.feedback,
              gradedAt: input.gradedAt,
            },
            update: {
              graderId: input.graderId,
              points: grade.points,
              feedback: grade.feedback,
              gradedAt: input.gradedAt,
            },
          });
        }
        await transaction.testAttempt.update({
          where: { id: input.attemptId },
          data: input.gradingStatus === "graded"
            ? {
                gradingStatus: "graded",
                score: input.finalScore,
                maxScore: input.finalMaxScore,
                perSkill: JSON.stringify(input.perSkill),
              }
            : { gradingStatus: "pending_manual" },
        });
      });
    },
  };
}

function decodeAnswers(raw: string): Array<{ questionId: string; answer: string }> | null {
  try {
    const parsed = answersSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function decodePerSkill(raw: string): Record<string, { correct: number; total: number }> | null {
  try {
    const parsed = perSkillSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function sameGrades(
  persisted: Array<{ questionId: string; points: number; feedback: string }>,
  submitted: Array<{ questionId: string; points: number; feedback: string }>,
): boolean {
  if (persisted.length !== submitted.length) return false;
  const byQuestion = new Map(persisted.map((grade) => [grade.questionId, grade]));
  return submitted.every((grade) => {
    const current = byQuestion.get(grade.questionId);
    return current?.points === grade.points && current.feedback === grade.feedback;
  });
}
