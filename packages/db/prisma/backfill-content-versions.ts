import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";

export interface ContentBackfillCounts {
  lessons: number;
  tests: number;
  lessonAssignments: number;
  testAssignments: number;
  attempts: number;
}

export async function collectContentBackfillCounts(client: PrismaClient): Promise<ContentBackfillCounts> {
  const [lessons, tests, lessonAssignments, testAssignments, attempts] = await Promise.all([
    client.lesson.count(),
    client.test.count(),
    client.lessonAssignment.count(),
    client.testAssignment.count(),
    client.testAttempt.count(),
  ]);
  return { lessons, tests, lessonAssignments, testAssignments, attempts };
}

export async function backfillContentVersions(client: PrismaClient): Promise<ContentBackfillCounts> {
  return client.$transaction(async (transaction) => {
    const activeLearners = new Map<string, string[]>();
    const learnersForClass = async (classGroupId: string): Promise<string[]> => {
      const cached = activeLearners.get(classGroupId);
      if (cached) return cached;
      const memberships = await transaction.membership.findMany({
        where: { classGroupId, role: "learner", status: "active" },
        select: { userId: true },
      });
      const learnerIds = memberships.map(({ userId }) => userId);
      activeLearners.set(classGroupId, learnerIds);
      return learnerIds;
    };

    const lessons = await transaction.lesson.findMany({
      include: { items: { orderBy: { sortOrder: "asc" } }, resources: true, assignments: true },
    });
    for (const lesson of lessons) {
      const version = await ensureLessonVersion(transaction, lesson);
      for (const item of lesson.items) {
        await transaction.lessonVersionItem.deleteMany({
          where: { id: versionedId(item.id), lessonVersionId: version.id },
        });
        await transaction.lessonVersionItem.upsert({
          where: { id: item.id },
          create: {
            id: item.id,
            lessonVersionId: version.id,
            aspect: item.aspect,
            fields: item.fields,
            cefrLevel: item.cefrLevel,
            skill: item.skill,
            sortOrder: item.sortOrder,
          },
          update: {},
        });
      }
      for (const [sortOrder, resource] of lesson.resources.entries()) {
        await transaction.lessonVersionResource.deleteMany({
          where: { id: versionedId(resource.id), lessonVersionId: version.id },
        });
        await transaction.lessonVersionResource.upsert({
          where: { id: resource.id },
          create: {
            id: resource.id,
            lessonVersionId: version.id,
            kind: resource.kind,
            url: resource.url,
            title: resource.title,
            sortOrder,
          },
          update: {},
        });
      }
      for (const assignment of lesson.assignments) {
        await transaction.lessonAssignment.updateMany({
          where: { id: assignment.id, lessonVersionId: null },
          data: { lessonVersionId: version.id },
        });
        const active = await learnersForClass(assignment.classGroupId);
        const recipients = assignment.learnerId && active.includes(assignment.learnerId)
          ? [assignment.learnerId]
          : assignment.learnerId
            ? []
            : active;
        for (const learnerId of recipients) {
          await transaction.lessonDelivery.upsert({
            where: { assignmentId_learnerId: { assignmentId: assignment.id, learnerId } },
            create: { assignmentId: assignment.id, learnerId },
            update: {},
          });
        }
      }
    }

    const tests = await transaction.test.findMany({
      include: {
        questions: { orderBy: { sortOrder: "asc" } },
        assignments: true,
        attempts: true,
      },
    });
    for (const test of tests) {
      const version = await ensureTestVersion(transaction, test);
      for (const question of test.questions) {
        await transaction.versionQuestion.deleteMany({
          where: { id: versionedId(question.id), testVersionId: version.id },
        });
        await transaction.versionQuestion.upsert({
          where: { id: question.id },
          create: {
            id: question.id,
            testVersionId: version.id,
            type: question.type,
            prompt: question.prompt,
            passage: question.passage,
            skill: question.skill,
            cefrLevel: question.cefrLevel,
            points: question.points,
            sortOrder: question.sortOrder,
            options: question.options,
            answer: question.answer,
          },
          update: {},
        });
      }
      for (const assignment of test.assignments) {
        await transaction.testAssignment.updateMany({
          where: { id: assignment.id, testVersionId: null },
          data: { testVersionId: version.id },
        });
        const active = await learnersForClass(assignment.classGroupId);
        const recipients = assignment.learnerId && active.includes(assignment.learnerId)
          ? [assignment.learnerId]
          : assignment.learnerId
            ? []
            : active;
        for (const learnerId of recipients) {
          await transaction.testDelivery.upsert({
            where: { assignmentId_learnerId: { assignmentId: assignment.id, learnerId } },
            create: { assignmentId: assignment.id, learnerId },
            update: {},
          });
        }
      }
      await transaction.testAttempt.updateMany({
        where: { testId: test.id, testVersionId: null },
        data: { testVersionId: version.id },
      });
    }

    return {
      lessons: lessons.length,
      tests: tests.length,
      lessonAssignments: lessons.reduce((total, lesson) => total + lesson.assignments.length, 0),
      testAssignments: tests.reduce((total, test) => total + test.assignments.length, 0),
      attempts: tests.reduce((total, test) => total + test.attempts.length, 0),
    };
  });
}

async function ensureLessonVersion(transaction: Prisma.TransactionClient, lesson: {
  id: string;
  authorId: string;
  title: string;
  description: string;
  objective: string;
  cefrLevel: string;
  skills: string;
  status: string;
  updatedAt: Date;
}) {
  const existing = await transaction.lessonVersion.findUnique({
    where: { lessonId_versionNumber: { lessonId: lesson.id, versionNumber: 1 } },
  });
  if (existing) return existing;
  return transaction.lessonVersion.create({
    data: {
      lessonId: lesson.id,
      versionNumber: 1,
      status: normalizedStatus(lesson.status),
      title: lesson.title,
      description: lesson.description,
      objective: lesson.objective,
      cefrLevel: lesson.cefrLevel,
      skills: lesson.skills,
      createdById: lesson.authorId,
      publishedAt: lesson.status === "published" ? lesson.updatedAt : null,
    },
  });
}

async function ensureTestVersion(transaction: Prisma.TransactionClient, test: {
  id: string;
  authorId: string;
  title: string;
  instructions: string;
  cefrLevel: string;
  timeLimitMin: number | null;
  shuffle: boolean;
  status: string;
  updatedAt: Date;
}) {
  const existing = await transaction.testVersion.findUnique({
    where: { testId_versionNumber: { testId: test.id, versionNumber: 1 } },
  });
  if (existing) return existing;
  return transaction.testVersion.create({
    data: {
      testId: test.id,
      versionNumber: 1,
      status: normalizedStatus(test.status),
      title: test.title,
      instructions: test.instructions,
      cefrLevel: test.cefrLevel,
      timeLimitMin: test.timeLimitMin,
      shuffle: test.shuffle,
      createdById: test.authorId,
      publishedAt: test.status === "published" ? test.updatedAt : null,
    },
  });
}

function normalizedStatus(status: string): "draft" | "published" | "archived" {
  return status === "published" || status === "archived" ? status : "draft";
}

function versionedId(legacyId: string): string {
  return `${legacyId}_v1`;
}

async function snapshotSource(client: PrismaClient, target: string): Promise<void> {
  const source = {
    generatedAt: new Date().toISOString(),
    counts: await collectContentBackfillCounts(client),
    lessons: await client.lesson.findMany({ select: { id: true, status: true, updatedAt: true } }),
    tests: await client.test.findMany({ select: { id: true, status: true, updatedAt: true } }),
    lessonAssignments: await client.lessonAssignment.findMany({ select: { id: true, lessonId: true } }),
    testAssignments: await client.testAssignment.findMany({ select: { id: true, testId: true } }),
    attempts: await client.testAttempt.findMany({ select: { id: true, testId: true, assignmentId: true } }),
  };
  const serialized = JSON.stringify(source);
  const payload = JSON.stringify({
    checksum: createHash("sha256").update(serialized).digest("hex"),
    source,
  }, null, 2);
  await writeFile(resolve(target), `${payload}\n`, "utf8");
}

async function main(): Promise<void> {
  const client = new PrismaClient();
  try {
    const args = process.argv.slice(2);
    const snapshotIndex = args.indexOf("--snapshot");
    const snapshot = snapshotIndex >= 0 ? args[snapshotIndex + 1] : undefined;
    const apply = args.includes("--apply");
    const counts = await collectContentBackfillCounts(client);
    if (snapshot) await snapshotSource(client, snapshot);
    const result = apply ? await backfillContentVersions(client) : counts;
    process.stdout.write(`${JSON.stringify({ mode: apply ? "apply" : "dry-run", ...result })}\n`);
  } finally {
    await client.$disconnect();
  }
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("/backfill-content-versions.ts")) {
  void main();
}
