import { Prisma, type PrismaClient } from "@lingualoop/db";
import type { AssignmentTarget, AssignmentWindow, ScopedSessionUser } from "@lingualoop/types";

export type AssignmentContent =
  | { kind: "lesson"; versionId: string }
  | { kind: "test"; versionId: string; attemptsAllowed?: number };

interface PublishedContentRecord {
  versionId: string;
  rootId: string;
  status: "published";
}

interface CreateBoundAssignmentInput {
  kind: AssignmentContent["kind"];
  versionId: string;
  rootId: string;
  classGroupId: string;
  learnerIds: string[];
  availableAt: Date | null;
  dueAt: Date | null;
  attemptsAllowed: number;
  idempotencyKey: string;
}

export interface AssignmentRepository {
  findPublishedContent(input: {
    kind: AssignmentContent["kind"];
    versionId: string;
    orgId: string;
    authorId: string;
  }): Promise<PublishedContentRecord | null>;
  listActiveLearnerIds(input: { orgId: string; classGroupId: string }): Promise<string[]>;
  createBoundAssignment(input: CreateBoundAssignmentInput): Promise<{ assignmentId: string; replayed: boolean }>;
}

export interface AssignmentManagementRepository {
  updateOwnedWindow(input: {
    kind: AssignmentContent["kind"];
    assignmentId: string;
    classGroupId: string;
    orgId: string;
    authorId: string;
    availableAt: Date | null;
    dueAt: Date | null;
  }): Promise<boolean>;
  cancelOwned(input: {
    kind: AssignmentContent["kind"];
    assignmentId: string;
    classGroupId: string;
    orgId: string;
    authorId: string;
  }): Promise<boolean>;
}

type CreateAssignmentResult =
  | { ok: true; assignmentId: string; recipientCount: number; replayed: boolean }
  | { ok: false; code: "invalid_scope" | "invalid_window" | "invalid_recipients" | "content_not_found" | "invalid_request" };

export async function createAssignment(
  repository: AssignmentRepository,
  input: {
    actor: ScopedSessionUser;
    content: AssignmentContent;
    target: AssignmentTarget;
    window: AssignmentWindow;
    idempotencyKey: string;
  },
): Promise<CreateAssignmentResult> {
  if (input.target.classGroupId !== input.actor.classGroupId) return { ok: false, code: "invalid_scope" };
  const idempotencyKey = input.idempotencyKey.trim();
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(idempotencyKey)) return { ok: false, code: "invalid_request" };
  const window = parseWindow(input.window);
  if (!window) return { ok: false, code: "invalid_window" };

  const content = await repository.findPublishedContent({
    kind: input.content.kind,
    versionId: input.content.versionId,
    orgId: input.actor.orgId,
    authorId: input.actor.id,
  });
  if (!content) return { ok: false, code: "content_not_found" };

  const activeLearners = await repository.listActiveLearnerIds({
    orgId: input.actor.orgId,
    classGroupId: input.actor.classGroupId,
  });
  const activeSet = new Set(activeLearners);
  const learnerIds = input.target.kind === "class"
    ? activeLearners
    : [...new Set(input.target.learnerIds.map((id) => id.trim()).filter(Boolean))];
  if (learnerIds.length === 0 || learnerIds.some((learnerId) => !activeSet.has(learnerId))) {
    return { ok: false, code: "invalid_recipients" };
  }

  const attemptsAllowed = input.content.kind === "test"
    ? Math.min(10, Math.max(1, Math.trunc(input.content.attemptsAllowed ?? 1)))
    : 1;
  const created = await repository.createBoundAssignment({
    kind: input.content.kind,
    versionId: content.versionId,
    rootId: content.rootId,
    classGroupId: input.actor.classGroupId,
    learnerIds,
    availableAt: window.availableAt,
    dueAt: window.dueAt,
    attemptsAllowed,
    idempotencyKey,
  });
  return {
    ok: true,
    assignmentId: created.assignmentId,
    recipientCount: learnerIds.length,
    replayed: created.replayed,
  };
}

export async function updateAssignmentWindow(
  repository: AssignmentManagementRepository,
  input: {
    actor: ScopedSessionUser;
    kind: AssignmentContent["kind"];
    assignmentId: string;
    window: AssignmentWindow;
  },
): Promise<{ ok: true } | { ok: false; code: "invalid_window" | "not_found" }> {
  const window = parseWindow(input.window);
  if (!window) return { ok: false, code: "invalid_window" };
  const updated = await repository.updateOwnedWindow({
    kind: input.kind,
    assignmentId: input.assignmentId,
    classGroupId: input.actor.classGroupId,
    orgId: input.actor.orgId,
    authorId: input.actor.id,
    availableAt: window.availableAt,
    dueAt: window.dueAt,
  });
  return updated ? { ok: true } : { ok: false, code: "not_found" };
}

export async function cancelAssignment(
  repository: AssignmentManagementRepository,
  input: { actor: ScopedSessionUser; kind: AssignmentContent["kind"]; assignmentId: string },
): Promise<{ ok: true } | { ok: false; code: "not_found" }> {
  const cancelled = await repository.cancelOwned({
    kind: input.kind,
    assignmentId: input.assignmentId,
    classGroupId: input.actor.classGroupId,
    orgId: input.actor.orgId,
    authorId: input.actor.id,
  });
  return cancelled ? { ok: true } : { ok: false, code: "not_found" };
}

export function createPrismaAssignmentRepository(prisma: PrismaClient): AssignmentRepository {
  return {
    async findPublishedContent(input) {
      if (input.kind === "lesson") {
        const version = await prisma.lessonVersion.findFirst({
          where: {
            id: input.versionId,
            status: "published",
            lesson: { orgId: input.orgId, authorId: input.authorId, status: { not: "archived" } },
          },
          select: { id: true, lessonId: true },
        });
        return version ? { versionId: version.id, rootId: version.lessonId, status: "published" } : null;
      }
      const version = await prisma.testVersion.findFirst({
        where: {
          id: input.versionId,
          status: "published",
          test: { orgId: input.orgId, authorId: input.authorId, status: { not: "archived" } },
        },
        select: { id: true, testId: true },
      });
      return version ? { versionId: version.id, rootId: version.testId, status: "published" } : null;
    },
    async listActiveLearnerIds(input) {
      const memberships = await prisma.membership.findMany({
        where: {
          classGroupId: input.classGroupId,
          role: "learner",
          status: "active",
          classGroup: { orgId: input.orgId },
        },
        orderBy: { user: { name: "asc" } },
        select: { userId: true },
      });
      return memberships.map(({ userId }) => userId);
    },
    async createBoundAssignment(input) {
      try {
        return await prisma.$transaction(async (transaction) => {
          if (input.kind === "lesson") {
            const existing = await transaction.lessonAssignment.findUnique({
              where: { idempotencyKey: input.idempotencyKey },
              include: { _count: { select: { deliveries: true } } },
            });
            if (existing) return { assignmentId: existing.id, replayed: true };
            const assignment = await transaction.lessonAssignment.create({
              data: {
                idempotencyKey: input.idempotencyKey,
                lessonId: input.rootId,
                lessonVersionId: input.versionId,
                classGroupId: input.classGroupId,
                availableAt: input.availableAt,
                dueDate: input.dueAt,
                status: "assigned",
                deliveries: { create: input.learnerIds.map((learnerId) => ({ learnerId })) },
              },
              select: { id: true },
            });
            return { assignmentId: assignment.id, replayed: false };
          }
          const existing = await transaction.testAssignment.findUnique({
            where: { idempotencyKey: input.idempotencyKey },
            include: { _count: { select: { deliveries: true } } },
          });
          if (existing) return { assignmentId: existing.id, replayed: true };
          const assignment = await transaction.testAssignment.create({
            data: {
              idempotencyKey: input.idempotencyKey,
              testId: input.rootId,
              testVersionId: input.versionId,
              classGroupId: input.classGroupId,
              availableAt: input.availableAt,
              dueDate: input.dueAt,
              attemptsAllowed: input.attemptsAllowed,
              status: "assigned",
              deliveries: { create: input.learnerIds.map((learnerId) => ({ learnerId })) },
            },
            select: { id: true },
          });
          return { assignmentId: assignment.id, replayed: false };
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          const replay = input.kind === "lesson"
            ? await prisma.lessonAssignment.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true } })
            : await prisma.testAssignment.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true } });
          if (replay) return { assignmentId: replay.id, replayed: true };
        }
        throw error;
      }
    },
  };
}

export function createPrismaAssignmentManagementRepository(prisma: PrismaClient): AssignmentManagementRepository {
  return {
    async updateOwnedWindow(input) {
      const changed = input.kind === "lesson"
        ? await prisma.lessonAssignment.updateMany({
            where: {
              id: input.assignmentId,
              classGroupId: input.classGroupId,
              status: "assigned",
              lesson: { orgId: input.orgId, authorId: input.authorId },
            },
            data: { availableAt: input.availableAt, dueDate: input.dueAt },
          })
        : await prisma.testAssignment.updateMany({
            where: {
              id: input.assignmentId,
              classGroupId: input.classGroupId,
              status: "assigned",
              test: { orgId: input.orgId, authorId: input.authorId },
            },
            data: { availableAt: input.availableAt, dueDate: input.dueAt },
          });
      return changed.count === 1;
    },
    cancelOwned(input) {
      return prisma.$transaction(async (transaction) => {
        if (input.kind === "lesson") {
          const changed = await transaction.lessonAssignment.updateMany({
            where: {
              id: input.assignmentId,
              classGroupId: input.classGroupId,
              status: "assigned",
              lesson: { orgId: input.orgId, authorId: input.authorId },
            },
            data: { status: "cancelled" },
          });
          if (changed.count !== 1) return false;
          await transaction.lessonDelivery.updateMany({
            where: { assignmentId: input.assignmentId, status: { in: ["assigned", "opened"] } },
            data: { status: "cancelled" },
          });
          return true;
        }
        const changed = await transaction.testAssignment.updateMany({
          where: {
            id: input.assignmentId,
            classGroupId: input.classGroupId,
            status: "assigned",
            test: { orgId: input.orgId, authorId: input.authorId },
          },
          data: { status: "cancelled" },
        });
        if (changed.count !== 1) return false;
        await transaction.testDelivery.updateMany({
          where: { assignmentId: input.assignmentId, status: { in: ["assigned", "opened"] } },
          data: { status: "cancelled" },
        });
        return true;
      });
    },
  };
}

function parseWindow(window: AssignmentWindow): { availableAt: Date | null; dueAt: Date | null } | null {
  const availableAt = parseOptionalDate(window.availableAt);
  const dueAt = parseOptionalDate(window.dueAt);
  if (availableAt === undefined || dueAt === undefined) return null;
  if (availableAt && dueAt && availableAt >= dueAt) return null;
  return { availableAt, dueAt };
}

function parseOptionalDate(raw: string | null): Date | null | undefined {
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}
