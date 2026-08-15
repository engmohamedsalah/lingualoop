import type { PrismaClient } from "@lingualoop/db";

export interface TestEditQuestion {
  type: string;
  prompt: string;
  passage: string;
  skill: string;
  cefrLevel: string;
  points: number;
  options: string[];
  answer: string;
}

interface OwnedTestRecord {
  id: string;
  status: string;
}

export interface TestEditRepository {
  findOwnedTest(input: { testId: string; authorId: string; orgId: string }): Promise<OwnedTestRecord | null>;
  replaceTest(input: {
    testId: string;
    title: string;
    instructions: string;
    cefrLevel: string;
    timeLimitMin: number;
    shuffle: boolean;
    questions: TestEditQuestion[];
    status: "draft" | "published";
  }): Promise<void>;
}

export async function updateOwnedTest(
  repository: TestEditRepository,
  input: {
    scope: { teacherId: string; orgId: string };
    testId: string;
    title: string;
    instructions: string;
    cefrLevel: string;
    timeLimitMin: number;
    shuffle: boolean;
    questions: TestEditQuestion[];
    publish: boolean;
  },
): Promise<
  | { ok: true; id: string; published: boolean }
  | { ok: false; code: "invalid_test" | "test_not_found" }
> {
  const title = input.title.trim();
  if (
    title.length < 2 ||
    title.length > 160 ||
    input.timeLimitMin < 1 ||
    input.timeLimitMin > 180 ||
    input.questions.length === 0 ||
    input.questions.some((question) => !validQuestion(question))
  ) {
    return { ok: false, code: "invalid_test" };
  }

  const existing = await repository.findOwnedTest({
    testId: input.testId,
    authorId: input.scope.teacherId,
    orgId: input.scope.orgId,
  });
  if (!existing) return { ok: false, code: "test_not_found" };

  const status = input.publish ? "published" : "draft";
  await repository.replaceTest({
    testId: existing.id,
    title,
    instructions: input.instructions.trim(),
    cefrLevel: input.cefrLevel,
    timeLimitMin: input.timeLimitMin,
    shuffle: input.shuffle,
    questions: input.questions,
    status,
  });
  return { ok: true, id: existing.id, published: input.publish };
}

function validQuestion(question: TestEditQuestion): boolean {
  if (!question.prompt.trim() || question.points < 1) return false;
  if (question.type === "mcq") {
    const options = question.options.map((option) => option.trim()).filter(Boolean);
    return options.length >= 2 && options.includes(question.answer.trim());
  }
  if (question.type === "gapFill") return question.answer.trim().length > 0;
  if (question.type === "writing") return question.answer.trim().length > 0;
  return true;
}

export function createPrismaTestEditRepository(prisma: PrismaClient): TestEditRepository {
  return {
    findOwnedTest(input) {
      return prisma.test.findFirst({
        where: { id: input.testId, authorId: input.authorId, orgId: input.orgId },
        select: { id: true, status: true },
      });
    },
    async replaceTest(input) {
      await prisma.$transaction(async (transaction) => {
        const current = await transaction.test.findUniqueOrThrow({
          where: { id: input.testId },
          include: { versions: { orderBy: { versionNumber: "desc" } } },
        });
        const existingDraft = current.versions.find((version) => version.status === "draft");
        const versionNumber = existingDraft?.versionNumber ?? ((current.versions[0]?.versionNumber ?? 0) + 1);
        const questionData = input.questions.map((question, sortOrder) => ({
          type: question.type,
          prompt: question.prompt.trim(),
          passage: question.passage.trim(),
          skill: question.skill,
          cefrLevel: question.cefrLevel,
          points: question.points,
          sortOrder,
          options: JSON.stringify(question.options.map((option) => option.trim()).filter(Boolean)),
          answer: question.answer,
        }));

        if (existingDraft) {
          await transaction.testVersion.update({
            where: { id: existingDraft.id },
            data: {
              status: input.status,
              title: input.title,
              instructions: input.instructions,
              cefrLevel: input.cefrLevel,
              timeLimitMin: input.timeLimitMin,
              shuffle: input.shuffle,
              publishedAt: input.status === "published" ? new Date() : null,
              questions: { deleteMany: {}, create: questionData },
            },
          });
        } else {
          await transaction.testVersion.create({
            data: {
              testId: input.testId,
              versionNumber,
              status: input.status,
              title: input.title,
              instructions: input.instructions,
              cefrLevel: input.cefrLevel,
              timeLimitMin: input.timeLimitMin,
              shuffle: input.shuffle,
              createdById: current.authorId,
              publishedAt: input.status === "published" ? new Date() : null,
              questions: { create: questionData },
            },
          });
        }

        if (input.status === "published" || current.status !== "published") {
          await transaction.test.update({
            where: { id: input.testId },
            data: {
              title: input.title,
              instructions: input.instructions,
              cefrLevel: input.cefrLevel,
              timeLimitMin: input.timeLimitMin,
              shuffle: input.shuffle,
              status: input.status,
              questions: { deleteMany: {}, create: questionData },
            },
          });
        }
      });
    },
  };
}
