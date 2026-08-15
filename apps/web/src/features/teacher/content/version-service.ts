import type { PrismaClient } from "@lingualoop/db";
import type { ScopedSessionUser } from "@lingualoop/types";
import { decodeItemFields, decodeQuestionOptions, decodeSkills } from "@/features/content/decoders";

export type ContentKind = "lesson" | "test";

interface RootRecord {
  id: string;
  orgId: string;
  authorId: string;
  status: string;
}

interface VersionSummary {
  id: string;
  versionNumber: number;
}

interface DraftVersion extends VersionSummary {
  status: "draft";
}

interface VersionPolicyRecord {
  id: string;
  rootId: string;
  orgId: string;
  authorId: string;
  status: string;
  contentCount: number;
  invalidCount: number;
}

export interface ContentVersionRepository {
  findRoot(input: { kind: ContentKind; rootId: string; orgId: string }): Promise<RootRecord | null>;
  findDraft(input: { kind: ContentKind; rootId: string }): Promise<VersionSummary | null>;
  findLatestPublished(input: { kind: ContentKind; rootId: string }): Promise<VersionSummary | null>;
  cloneVersion(input: {
    kind: ContentKind;
    rootId: string;
    sourceVersionId: string;
    versionNumber: number;
    actorId: string;
  }): Promise<DraftVersion>;
  findVersion(input: { kind: ContentKind; versionId: string }): Promise<VersionPolicyRecord | null>;
  publishVersion(input: { kind: ContentKind; versionId: string; publishedAt: Date }): Promise<boolean>;
  archiveOwnedRoot(input: { kind: ContentKind; rootId: string; orgId: string; authorId: string }): Promise<boolean>;
}

type CloneResult =
  | { ok: true; draft: DraftVersion; replayed?: true }
  | { ok: false; code: "not_found" | "no_published_version" | "version_conflict" };

export async function clonePublishedToDraft(
  repository: ContentVersionRepository,
  input: { actor: ScopedSessionUser; rootId: string; kind: ContentKind },
): Promise<CloneResult> {
  const root = await repository.findRoot({ kind: input.kind, rootId: input.rootId, orgId: input.actor.orgId });
  if (!root || root.authorId !== input.actor.id || root.status === "archived") return { ok: false, code: "not_found" };

  const existingDraft = await repository.findDraft({ kind: input.kind, rootId: input.rootId });
  if (existingDraft) return { ok: true, draft: { ...existingDraft, status: "draft" }, replayed: true };

  const published = await repository.findLatestPublished({ kind: input.kind, rootId: input.rootId });
  if (!published) return { ok: false, code: "no_published_version" };
  try {
    const draft = await repository.cloneVersion({
      kind: input.kind,
      rootId: input.rootId,
      sourceVersionId: published.id,
      versionNumber: published.versionNumber + 1,
      actorId: input.actor.id,
    });
    return { ok: true, draft };
  } catch {
    return { ok: false, code: "version_conflict" };
  }
}

export async function publishDraft(
  repository: ContentVersionRepository,
  input: { actor: ScopedSessionUser; versionId: string; kind: ContentKind; now?: Date },
): Promise<{ ok: true } | { ok: false; code: "not_found" | "incomplete" | "version_conflict" }> {
  const version = await repository.findVersion({ kind: input.kind, versionId: input.versionId });
  if (!version || version.orgId !== input.actor.orgId || version.authorId !== input.actor.id || version.status !== "draft") {
    return { ok: false, code: "not_found" };
  }
  if (version.contentCount < 1 || version.invalidCount > 0) return { ok: false, code: "incomplete" };
  const published = await repository.publishVersion({
    kind: input.kind,
    versionId: input.versionId,
    publishedAt: input.now ?? new Date(),
  });
  return published ? { ok: true } : { ok: false, code: "version_conflict" };
}

export async function archiveRoot(
  repository: ContentVersionRepository,
  input: { actor: ScopedSessionUser; rootId: string; kind: ContentKind },
): Promise<{ ok: true } | { ok: false; code: "not_found" }> {
  const archived = await repository.archiveOwnedRoot({
    kind: input.kind,
    rootId: input.rootId,
    orgId: input.actor.orgId,
    authorId: input.actor.id,
  });
  return archived ? { ok: true } : { ok: false, code: "not_found" };
}

export function createPrismaContentVersionRepository(prisma: PrismaClient): ContentVersionRepository {
  return {
    async findRoot(input) {
      if (input.kind === "lesson") {
        return prisma.lesson.findFirst({
          where: { id: input.rootId, orgId: input.orgId },
          select: { id: true, orgId: true, authorId: true, status: true },
        });
      }
      return prisma.test.findFirst({
        where: { id: input.rootId, orgId: input.orgId },
        select: { id: true, orgId: true, authorId: true, status: true },
      });
    },
    async findDraft(input) {
      const record = input.kind === "lesson"
        ? await prisma.lessonVersion.findFirst({
            where: { lessonId: input.rootId, status: "draft" },
            orderBy: { versionNumber: "desc" },
            select: { id: true, versionNumber: true },
          })
        : await prisma.testVersion.findFirst({
            where: { testId: input.rootId, status: "draft" },
            orderBy: { versionNumber: "desc" },
            select: { id: true, versionNumber: true },
          });
      return record;
    },
    async findLatestPublished(input) {
      return input.kind === "lesson"
        ? prisma.lessonVersion.findFirst({
            where: { lessonId: input.rootId, status: "published" },
            orderBy: { versionNumber: "desc" },
            select: { id: true, versionNumber: true },
          })
        : prisma.testVersion.findFirst({
            where: { testId: input.rootId, status: "published" },
            orderBy: { versionNumber: "desc" },
            select: { id: true, versionNumber: true },
          });
    },
    cloneVersion(input) {
      return prisma.$transaction(async (transaction) => {
        if (input.kind === "lesson") {
          const source = await transaction.lessonVersion.findFirstOrThrow({
            where: { id: input.sourceVersionId, lessonId: input.rootId, status: "published" },
            include: { items: { orderBy: { sortOrder: "asc" } }, resources: { orderBy: { sortOrder: "asc" } } },
          });
          const created = await transaction.lessonVersion.create({
            data: {
              lessonId: source.lessonId,
              versionNumber: input.versionNumber,
              status: "draft",
              title: source.title,
              description: source.description,
              objective: source.objective,
              cefrLevel: source.cefrLevel,
              skills: source.skills,
              createdById: input.actorId,
              items: {
                create: source.items.map(({ aspect, fields, cefrLevel, skill, sortOrder }) => ({ aspect, fields, cefrLevel, skill, sortOrder })),
              },
              resources: {
                create: source.resources.map(({ kind, url, title, sortOrder }) => ({ kind, url, title, sortOrder })),
              },
            },
            select: { id: true, versionNumber: true, status: true },
          });
          return { ...created, status: "draft" as const };
        }
        const source = await transaction.testVersion.findFirstOrThrow({
          where: { id: input.sourceVersionId, testId: input.rootId, status: "published" },
          include: { questions: { orderBy: { sortOrder: "asc" } } },
        });
        const created = await transaction.testVersion.create({
          data: {
            testId: source.testId,
            versionNumber: input.versionNumber,
            status: "draft",
            title: source.title,
            instructions: source.instructions,
            cefrLevel: source.cefrLevel,
            timeLimitMin: source.timeLimitMin,
            shuffle: source.shuffle,
            createdById: input.actorId,
            questions: {
              create: source.questions.map(({ type, prompt, passage, skill, cefrLevel, points, sortOrder, options, answer }) => ({
                type, prompt, passage, skill, cefrLevel, points, sortOrder, options, answer,
              })),
            },
          },
          select: { id: true, versionNumber: true, status: true },
        });
        return { ...created, status: "draft" as const };
      });
    },
    async findVersion(input) {
      if (input.kind === "lesson") {
        const version = await prisma.lessonVersion.findUnique({
          where: { id: input.versionId },
          include: {
            lesson: { select: { orgId: true, authorId: true } },
            items: { select: { fields: true } },
            resources: { select: { url: true } },
          },
        });
        if (!version) return null;
        return {
          id: version.id,
          rootId: version.lessonId,
          orgId: version.lesson.orgId,
          authorId: version.lesson.authorId,
          status: version.status,
          contentCount: version.items.length,
          invalidCount:
            version.items.filter((item) => !decodeItemFields(item.fields).ok).length +
            version.resources.filter((resource) => !validResourceUrl(resource.url)).length +
            (decodeSkills(version.skills).ok ? 0 : 1),
        };
      }
      const version = await prisma.testVersion.findUnique({
        where: { id: input.versionId },
        include: {
          test: { select: { orgId: true, authorId: true } },
          questions: { select: { type: true, prompt: true, points: true, options: true, answer: true } },
        },
      });
      if (!version) return null;
      const invalidCount = version.questions.filter((question) => {
        if (!question.prompt.trim() || question.points < 1) return true;
        if (question.type === "mcq") return !decodeQuestionOptions(question.options).ok || !question.answer.trim();
        return question.type === "gapFill" ? !question.answer.trim() : false;
      }).length;
      return {
        id: version.id,
        rootId: version.testId,
        orgId: version.test.orgId,
        authorId: version.test.authorId,
        status: version.status,
        contentCount: version.questions.length,
        invalidCount,
      };
    },
    publishVersion(input) {
      return prisma.$transaction(async (transaction) => {
        if (input.kind === "lesson") {
          const changed = await transaction.lessonVersion.updateMany({
            where: { id: input.versionId, status: "draft" },
            data: { status: "published", publishedAt: input.publishedAt },
          });
          if (changed.count !== 1) return false;
          const version = await transaction.lessonVersion.findUniqueOrThrow({ where: { id: input.versionId } });
          await transaction.lesson.update({
            where: { id: version.lessonId },
            data: {
              title: version.title,
              description: version.description,
              objective: version.objective,
              cefrLevel: version.cefrLevel,
              skills: version.skills,
              status: "published",
              version: version.versionNumber,
            },
          });
          return true;
        }
        const changed = await transaction.testVersion.updateMany({
          where: { id: input.versionId, status: "draft" },
          data: { status: "published", publishedAt: input.publishedAt },
        });
        if (changed.count !== 1) return false;
        const version = await transaction.testVersion.findUniqueOrThrow({ where: { id: input.versionId } });
        await transaction.test.update({
          where: { id: version.testId },
          data: {
            title: version.title,
            instructions: version.instructions,
            cefrLevel: version.cefrLevel,
            timeLimitMin: version.timeLimitMin,
            shuffle: version.shuffle,
            status: "published",
          },
        });
        return true;
      });
    },
    async archiveOwnedRoot(input) {
      const changed = input.kind === "lesson"
        ? await prisma.lesson.updateMany({
            where: { id: input.rootId, orgId: input.orgId, authorId: input.authorId, status: { not: "archived" } },
            data: { status: "archived" },
          })
        : await prisma.test.updateMany({
            where: { id: input.rootId, orgId: input.orgId, authorId: input.authorId, status: { not: "archived" } },
            data: { status: "archived" },
          });
      return changed.count === 1;
    },
  };
}

function validResourceUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}
