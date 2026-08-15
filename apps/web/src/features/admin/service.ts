import type { PrismaClient } from "@lingualoop/db";
import type { ClassRole } from "@lingualoop/types";

export interface SystemAdminActor {
  id: string;
}

interface MembershipRecord {
  id: string;
  userId: string;
  orgId: string;
  role: string;
  status: string;
}

export interface AdminMutationRepository {
  findMembership(input: { membershipId: string }): Promise<MembershipRecord | null>;
  updateMembership(input: { membershipId: string; role: ClassRole; status: MembershipStatus }): Promise<void>;
  appendAudit(input: {
    orgId: string | null;
    actorId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadataJson: string;
    createdAt: Date;
  }): Promise<void>;
}

type MembershipStatus = "active" | "suspended" | "removed";

interface ApprovedDeletionRecord {
  id: string;
  userId: string;
  email: string;
  platformRole: string | null;
  primaryOrgId: string | null;
}

export interface DeletionAdminRepository {
  findApprovedDeletion(input: { requestId: string }): Promise<ApprovedDeletionRecord | null>;
  completeDeletion(input: {
    requestId: string;
    userId: string;
    oldEmail: string;
    anonymizedEmail: string;
    replacementPasswordHash: string;
    orgId: string | null;
    actorId: string;
    now: Date;
  }): Promise<boolean>;
}

export async function changeUserMembership(
  repository: AdminMutationRepository,
  actor: SystemAdminActor,
  input: { membershipId: string; role: ClassRole; status: MembershipStatus; now: Date },
): Promise<{ ok: true } | { ok: false; code: "not_found" | "self_change_denied" }> {
  const membership = await repository.findMembership({ membershipId: input.membershipId });
  if (!membership) return { ok: false, code: "not_found" };
  if (membership.userId === actor.id && (input.status !== "active" || input.role !== membership.role)) {
    return { ok: false, code: "self_change_denied" };
  }

  await repository.updateMembership({ membershipId: membership.id, role: input.role, status: input.status });
  await repository.appendAudit({
    orgId: membership.orgId,
    actorId: actor.id,
    action: "admin.membership_changed",
    entityType: "membership",
    entityId: membership.id,
    metadataJson: JSON.stringify({
      previousRole: membership.role,
      nextRole: input.role,
      previousStatus: membership.status,
      nextStatus: input.status,
    }),
    createdAt: input.now,
  });
  return { ok: true };
}

export async function completeAccountDeletion(
  repository: DeletionAdminRepository,
  actor: SystemAdminActor,
  input: { requestId: string; replacementPasswordHash: string; now: Date },
): Promise<
  | { ok: true }
  | { ok: false; code: "not_found" | "self_change_denied" | "system_admin_protected" | "conflict" }
> {
  const request = await repository.findApprovedDeletion({ requestId: input.requestId });
  if (!request) return { ok: false, code: "not_found" };
  if (request.userId === actor.id) return { ok: false, code: "self_change_denied" };
  if (request.platformRole === "system_admin") return { ok: false, code: "system_admin_protected" };

  const completed = await repository.completeDeletion({
    requestId: request.id,
    userId: request.userId,
    oldEmail: request.email,
    anonymizedEmail: `deleted+${request.userId}@deleted.invalid`,
    replacementPasswordHash: input.replacementPasswordHash,
    orgId: request.primaryOrgId,
    actorId: actor.id,
    now: input.now,
  });
  return completed ? { ok: true } : { ok: false, code: "conflict" };
}

export function createPrismaAdminRepository(prisma: PrismaClient): AdminMutationRepository {
  return {
    async findMembership(input) {
      const membership = await prisma.membership.findUnique({
        where: { id: input.membershipId },
        include: { classGroup: { select: { orgId: true } } },
      });
      return membership
        ? {
            id: membership.id,
            userId: membership.userId,
            orgId: membership.classGroup.orgId,
            role: membership.role,
            status: membership.status,
          }
        : null;
    },
    async updateMembership(input) {
      await prisma.membership.update({
        where: { id: input.membershipId },
        data: { role: input.role, status: input.status },
      });
    },
    async appendAudit(input) {
      await prisma.auditEvent.create({ data: input });
    },
  };
}

export function createPrismaDeletionAdminRepository(prisma: PrismaClient): DeletionAdminRepository {
  return {
    async findApprovedDeletion(input) {
      const request = await prisma.accountDeletionRequest.findFirst({
        where: { id: input.requestId, status: "approved" },
        select: {
          id: true,
          userId: true,
          user: {
            select: {
              email: true,
              platformRole: true,
              memberships: {
                where: { status: { not: "removed" } },
                take: 1,
                select: { classGroup: { select: { orgId: true } } },
              },
            },
          },
        },
      });
      return request
        ? {
            id: request.id,
            userId: request.userId,
            email: request.user.email,
            platformRole: request.user.platformRole,
            primaryOrgId: request.user.memberships[0]?.classGroup.orgId ?? null,
          }
        : null;
    },
    completeDeletion(input) {
      return prisma.$transaction(async (transaction) => {
        const claimed = await transaction.accountDeletionRequest.updateMany({
          where: { id: input.requestId, userId: input.userId, status: "approved" },
          data: { status: "completed", completedAt: input.now },
        });
        if (claimed.count !== 1) return false;

        await transaction.user.update({
          where: { id: input.userId },
          data: {
            email: input.anonymizedEmail,
            passwordHash: input.replacementPasswordHash,
            name: "Deleted user",
            platformRole: null,
            nativeLanguage: null,
            targetExam: null,
            targetScore: null,
            targetDate: null,
            recordingConsent: false,
            teacherVisibility: false,
            leaderboardVisible: false,
            emailVerifiedAt: null,
          },
        });
        await transaction.membership.updateMany({
          where: { userId: input.userId, status: { not: "removed" } },
          data: { status: "removed" },
        });
        await transaction.classGroup.updateMany({
          where: { primaryInstructorId: input.userId },
          data: { primaryInstructorId: null },
        });
        await transaction.authSession.updateMany({
          where: { userId: input.userId, revokedAt: null },
          data: { revokedAt: input.now },
        });
        await transaction.accountToken.updateMany({
          where: { userId: input.userId, usedAt: null },
          data: { usedAt: input.now },
        });
        await transaction.notification.deleteMany({ where: { userId: input.userId } });
        await transaction.mediaAsset.updateMany({
          where: { userId: input.userId, deletedAt: null },
          data: { status: "deleted", deletedAt: input.now },
        });
        await transaction.emailOutbox.updateMany({
          where: { toEmail: input.oldEmail },
          data: { toEmail: input.anonymizedEmail, variablesJson: "{}", status: "redacted" },
        });
        await transaction.userPreference.updateMany({
          where: { userId: input.userId },
          data: { notificationAssignments: false, notificationReminders: false, recordingConsentAt: null },
        });
        await transaction.auditEvent.create({
          data: {
            orgId: input.orgId,
            actorId: input.actorId,
            action: "admin.deletion_completed",
            entityType: "account_deletion_request",
            entityId: input.requestId,
            createdAt: input.now,
          },
        });
        return true;
      });
    },
  };
}
