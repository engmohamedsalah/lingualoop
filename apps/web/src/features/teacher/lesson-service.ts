import type { PrismaClient } from "@lingualoop/db";

export interface LessonEditItem {
  aspect: string;
  fields: Record<string, string>;
  cefrLevel: string;
  skill: string;
}

export interface LessonEditResource {
  url: string;
  title: string;
}

interface OwnedLessonRecord {
  id: string;
  status: string;
}

export interface LessonEditRepository {
  findOwnedLesson(input: { lessonId: string; authorId: string; orgId: string }): Promise<OwnedLessonRecord | null>;
  replaceLesson(input: {
    lessonId: string;
    classGroupId: string;
    title: string;
    description: string;
    objective: string;
    cefrLevel: string;
    skills: string[];
    items: LessonEditItem[];
    resources: LessonEditResource[];
    status: "draft" | "published";
  }): Promise<void>;
}

export async function updateOwnedLesson(
  repository: LessonEditRepository,
  input: {
    scope: { teacherId: string; orgId: string; classGroupId: string };
    lessonId: string;
    title: string;
    description: string;
    objective: string;
    cefrLevel: string;
    skills: string[];
    items: LessonEditItem[];
    resources: LessonEditResource[];
    publish: boolean;
  },
): Promise<
  | { ok: true; id: string; published: boolean; newlyPublished: boolean }
  | { ok: false; code: "invalid_lesson" | "lesson_not_found" }
> {
  const title = input.title.trim();
  if (title.length < 2 || title.length > 160 || input.items.length === 0) {
    return { ok: false, code: "invalid_lesson" };
  }

  const existing = await repository.findOwnedLesson({
    lessonId: input.lessonId,
    authorId: input.scope.teacherId,
    orgId: input.scope.orgId,
  });
  if (!existing) return { ok: false, code: "lesson_not_found" };

  const status = input.publish ? "published" : "draft";
  const newlyPublished = existing.status !== "published" && status === "published";
  await repository.replaceLesson({
    lessonId: existing.id,
    classGroupId: input.scope.classGroupId,
    title,
    description: input.description.trim(),
    objective: input.objective.trim(),
    cefrLevel: input.cefrLevel,
    skills: input.skills,
    items: input.items,
    resources: input.resources,
    status,
  });
  return { ok: true, id: existing.id, published: status === "published", newlyPublished };
}

export function createPrismaLessonEditRepository(prisma: PrismaClient): LessonEditRepository {
  return {
    findOwnedLesson(input) {
      return prisma.lesson.findFirst({
        where: { id: input.lessonId, authorId: input.authorId, orgId: input.orgId },
        select: { id: true, status: true },
      });
    },
    async replaceLesson(input) {
      await prisma.$transaction(async (transaction) => {
        const current = await transaction.lesson.findUniqueOrThrow({
          where: { id: input.lessonId },
          include: { versions: { orderBy: { versionNumber: "desc" } } },
        });
        const existingDraft = current.versions.find((version) => version.status === "draft");
        const versionNumber = existingDraft?.versionNumber ?? ((current.versions[0]?.versionNumber ?? 0) + 1);
        if (existingDraft) {
          await transaction.lessonVersion.update({
            where: { id: existingDraft.id },
            data: {
              status: input.status,
              title: input.title,
              description: input.description,
              objective: input.objective,
              cefrLevel: input.cefrLevel,
              skills: JSON.stringify(input.skills),
              publishedAt: input.status === "published" ? new Date() : null,
              items: {
                deleteMany: {},
                create: input.items.map((item, sortOrder) => ({
                  aspect: item.aspect,
                  fields: JSON.stringify(item.fields),
                  cefrLevel: item.cefrLevel,
                  skill: item.skill,
                  sortOrder,
                })),
              },
              resources: {
                deleteMany: {},
                create: input.resources.map((resource, sortOrder) => ({
                  kind: "link",
                  url: resource.url,
                  title: resource.title,
                  sortOrder,
                })),
              },
            },
          });
        } else {
          await transaction.lessonVersion.create({
            data: {
              lessonId: input.lessonId,
              versionNumber,
              status: input.status,
              title: input.title,
              description: input.description,
              objective: input.objective,
              cefrLevel: input.cefrLevel,
              skills: JSON.stringify(input.skills),
              createdById: current.authorId,
              publishedAt: input.status === "published" ? new Date() : null,
              items: {
                create: input.items.map((item, sortOrder) => ({
                  aspect: item.aspect,
                  fields: JSON.stringify(item.fields),
                  cefrLevel: item.cefrLevel,
                  skill: item.skill,
                  sortOrder,
                })),
              },
              resources: {
                create: input.resources.map((resource, sortOrder) => ({
                  kind: "link",
                  url: resource.url,
                  title: resource.title,
                  sortOrder,
                })),
              },
            },
          });
        }
        // Legacy root fields remain the latest published snapshot. A draft may be
        // edited repeatedly without changing content that existing assignments use.
        if (input.status === "published" || current.status !== "published") {
          await transaction.lesson.update({
            where: { id: input.lessonId },
            data: {
              title: input.title,
              description: input.description,
              objective: input.objective,
              cefrLevel: input.cefrLevel,
              skills: JSON.stringify(input.skills),
              status: input.status,
              version: versionNumber,
              items: {
                deleteMany: {},
                create: input.items.map((item, sortOrder) => ({
                  aspect: item.aspect,
                  fields: JSON.stringify(item.fields),
                  cefrLevel: item.cefrLevel,
                  skill: item.skill,
                  sortOrder,
                })),
              },
              resources: {
                deleteMany: {},
                create: input.resources.map((resource) => ({
                  url: resource.url,
                  title: resource.title,
                })),
              },
            },
          });
        }
      });
    },
  };
}
