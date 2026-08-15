import type { PrismaClient } from "@lingualoop/db";

interface ExportInput {
  generatedAt: Date;
  profile: { id: string; email: string; name: string; nativeLanguage: string | null; createdAt: Date };
  memberships: Array<{ id: string; role: string; status: string; className: string; organizationName: string }>;
  learningItems: Array<{ id: string; aspect: string; fields: string; cefrLevel: string; skill: string; status: string; createdAt: Date }>;
  practiceAttempts: Array<{ id: string; mode: string; answerJson: string; feedbackJson: string; createdAt: Date }>;
  testAttempts: Array<{ id: string; testId: string; status: string; score: number; maxScore: number; completedAt: Date | null }>;
}

export function buildOwnDataExport(input: ExportInput) {
  return {
    version: 1 as const,
    generatedAt: input.generatedAt.toISOString(),
    profile: { ...input.profile, createdAt: input.profile.createdAt.toISOString() },
    memberships: input.memberships,
    learningItems: input.learningItems.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
    practiceAttempts: input.practiceAttempts.map((attempt) => ({ ...attempt, createdAt: attempt.createdAt.toISOString() })),
    testAttempts: input.testAttempts.map((attempt) => ({ ...attempt, completedAt: attempt.completedAt?.toISOString() ?? null })),
  };
}

interface DeletionRepository {
  findPendingDeletion(input: { userId: string }): Promise<{ id: string; status: string } | null>;
  createDeletion(input: { userId: string; reason: string; requestedAt: Date }): Promise<{ id: string; status: string }>;
  cancelDeletion(input: { userId: string; requestId: string; now: Date }): Promise<number>;
  appendAudit(input: { actorId: string; action: string; entityType: string; entityId: string; createdAt: Date }): Promise<void>;
}

export async function requestAccountDeletion(
  repository: DeletionRepository,
  input: { userId: string; reason: string; now: Date },
): Promise<{ id: string; status: string; replayed: boolean }> {
  const existing = await repository.findPendingDeletion({ userId: input.userId });
  if (existing) return { ...existing, replayed: true };
  const reason = input.reason.trim().slice(0, 1_000);
  const created = await repository.createDeletion({ userId: input.userId, reason, requestedAt: input.now });
  await repository.appendAudit({ actorId: input.userId, action: "account.deletion_requested", entityType: "account_deletion_request", entityId: created.id, createdAt: input.now });
  return { ...created, replayed: false };
}

export async function cancelAccountDeletion(
  repository: DeletionRepository,
  input: { userId: string; requestId: string; now: Date },
): Promise<{ ok: boolean }> {
  const count = await repository.cancelDeletion(input);
  if (count === 1) await repository.appendAudit({ actorId: input.userId, action: "account.deletion_cancelled", entityType: "account_deletion_request", entityId: input.requestId, createdAt: input.now });
  return { ok: count === 1 };
}

export function createPrismaDeletionRepository(prisma: PrismaClient): DeletionRepository {
  return {
    findPendingDeletion(input) {
      return prisma.accountDeletionRequest.findFirst({ where: { userId: input.userId, status: { in: ["requested", "approved"] } }, orderBy: { requestedAt: "desc" }, select: { id: true, status: true } });
    },
    createDeletion(input) {
      return prisma.accountDeletionRequest.create({ data: input, select: { id: true, status: true } });
    },
    async cancelDeletion(input) {
      const result = await prisma.accountDeletionRequest.updateMany({ where: { id: input.requestId, userId: input.userId, status: "requested" }, data: { status: "cancelled", cancelledAt: input.now } });
      return result.count;
    },
    async appendAudit(input) {
      await prisma.auditEvent.create({ data: input });
    },
  };
}
