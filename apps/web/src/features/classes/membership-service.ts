import { Prisma, hashClassCode, hashClassInviteToken, normalizeClassCode, type PrismaClient } from "@lingualoop/db";
import type { ClassPreview, JoinRequestStatus } from "@lingualoop/types";
import type { ClassInviteDelivery, ClassInviteDeliveryResult } from "./invite-delivery";

interface JoinCodeRecord {
  id: string;
  classGroupId: string;
  expiresAt: Date | null;
  maxUses: number | null;
  useCount: number;
  revokedAt: Date | null;
  classGroup: {
    id: string;
    name: string;
    termLabel: string | null;
    org: { name: string };
    primaryInstructor: { name: string } | null;
  };
}

interface JoinRequestRecord {
  id: string;
  status: string;
}

interface MembershipRecord {
  id: string;
  status: string;
}

export interface ClassMembershipRepository {
  findJoinCodeByHash(codeHash: string): Promise<JoinCodeRecord | null>;
  findRequestByClassAndLearner(classGroupId: string, learnerId: string): Promise<JoinRequestRecord | null>;
  findMembership(classGroupId: string, learnerId: string): Promise<MembershipRecord | null>;
  createOrGetRequest(input: {
    classGroupId: string;
    joinCodeId: string;
    learnerId: string;
    message: string;
    requestedAt: Date;
  }): Promise<JoinRequestRecord>;
  resetRequestToPending(input: {
    requestId: string;
    classGroupId: string;
    joinCodeId: string;
    learnerId: string;
    message: string;
    requestedAt: Date;
  }): Promise<JoinRequestRecord | null>;
  cancelPendingRequest(input: { learnerId: string; requestId: string; cancelledAt: Date }): Promise<boolean>;
}

export type ClassPreviewResult =
  | { ok: true; preview: ClassPreview }
  | { ok: false; code: "class_unavailable" };

export type JoinActionResult =
  | { ok: true; requestId: string; status: "pending" }
  | {
      ok: false;
      code: "class_unavailable" | "already_member" | "membership_unavailable" | "request_unavailable";
    };

export type CancelJoinRequestResult =
  | { ok: true; status: "cancelled" }
  | { ok: false; code: "request_unavailable" };

function isJoinRequestStatus(value: string): value is JoinRequestStatus {
  return value === "pending" || value === "approved" || value === "rejected" || value === "cancelled";
}

function isUsableCode(code: JoinCodeRecord | null, now: Date): code is JoinCodeRecord {
  if (!code || code.revokedAt) return false;
  if (code.expiresAt && code.expiresAt <= now) return false;
  if (code.maxUses !== null && code.useCount >= code.maxUses) return false;
  return true;
}

async function resolveJoinCode(
  db: ClassMembershipRepository,
  input: { code: string; pepper: string; now: Date },
): Promise<JoinCodeRecord | null> {
  const codeHash = hashClassCode(input.code, input.pepper);
  const joinCode = await db.findJoinCodeByHash(codeHash);
  return isUsableCode(joinCode, input.now) ? joinCode : null;
}

export async function previewClassByCode(
  db: ClassMembershipRepository,
  input: { learnerId: string; code: string; pepper: string; now: Date },
): Promise<ClassPreviewResult> {
  const joinCode = await resolveJoinCode(db, input);
  if (!joinCode) return { ok: false, code: "class_unavailable" };

  const request = await db.findRequestByClassAndLearner(joinCode.classGroupId, input.learnerId);
  const requestState = request && isJoinRequestStatus(request.status) ? request.status : "none";
  return {
    ok: true,
    preview: {
      classGroupId: joinCode.classGroupId,
      organizationName: joinCode.classGroup.org.name,
      className: joinCode.classGroup.name,
      termLabel: joinCode.classGroup.termLabel,
      primaryTeacherName: joinCode.classGroup.primaryInstructor?.name ?? "Teaching team",
      requestState,
    },
  };
}

function pendingResult(request: JoinRequestRecord): JoinActionResult {
  if (request.status === "pending") return { ok: true, requestId: request.id, status: "pending" };
  if (request.status === "approved") return { ok: false, code: "already_member" };
  return { ok: false, code: "request_unavailable" };
}

export async function requestClassJoin(
  db: ClassMembershipRepository,
  input: { learnerId: string; code: string; message: string; pepper: string; now: Date },
): Promise<JoinActionResult> {
  const joinCode = await resolveJoinCode(db, input);
  if (!joinCode) return { ok: false, code: "class_unavailable" };

  const membership = await db.findMembership(joinCode.classGroupId, input.learnerId);
  if (membership?.status === "active") return { ok: false, code: "already_member" };
  if (membership) return { ok: false, code: "membership_unavailable" };

  const existing = await db.findRequestByClassAndLearner(joinCode.classGroupId, input.learnerId);
  if (existing?.status === "pending" || existing?.status === "approved") return pendingResult(existing);

  const requestInput = {
    classGroupId: joinCode.classGroupId,
    joinCodeId: joinCode.id,
    learnerId: input.learnerId,
    message: input.message.trim().slice(0, 500),
    requestedAt: input.now,
  };
  if (existing && (existing.status === "rejected" || existing.status === "cancelled")) {
    const reset = await db.resetRequestToPending({ requestId: existing.id, ...requestInput });
    return reset ? pendingResult(reset) : { ok: false, code: "request_unavailable" };
  }

  return pendingResult(await db.createOrGetRequest(requestInput));
}

export async function cancelJoinRequest(
  db: ClassMembershipRepository,
  input: { learnerId: string; requestId: string; now: Date },
): Promise<CancelJoinRequestResult> {
  const cancelled = await db.cancelPendingRequest({
    learnerId: input.learnerId,
    requestId: input.requestId,
    cancelledAt: input.now,
  });
  return cancelled ? { ok: true, status: "cancelled" } : { ok: false, code: "request_unavailable" };
}

export function createPrismaClassMembershipRepository(prisma: PrismaClient): ClassMembershipRepository {
  return {
    findJoinCodeByHash(codeHash) {
      return prisma.classJoinCode.findUnique({
        where: { codeHash },
        include: {
          classGroup: {
            include: {
              org: { select: { name: true } },
              primaryInstructor: { select: { name: true } },
            },
          },
        },
      });
    },
    findRequestByClassAndLearner(classGroupId, learnerId) {
      return prisma.classJoinRequest.findUnique({
        where: { classGroupId_learnerId: { classGroupId, learnerId } },
        select: { id: true, status: true },
      });
    },
    findMembership(classGroupId, learnerId) {
      return prisma.membership.findUnique({
        where: { userId_classGroupId: { userId: learnerId, classGroupId } },
        select: { id: true, status: true },
      });
    },
    createOrGetRequest(input) {
      return prisma.classJoinRequest.upsert({
        where: {
          classGroupId_learnerId: { classGroupId: input.classGroupId, learnerId: input.learnerId },
        },
        update: {},
        create: input,
        select: { id: true, status: true },
      });
    },
    async resetRequestToPending(input) {
      const updated = await prisma.classJoinRequest.updateMany({
        where: {
          id: input.requestId,
          classGroupId: input.classGroupId,
          learnerId: input.learnerId,
          status: { in: ["rejected", "cancelled"] },
        },
        data: {
          status: "pending",
          joinCodeId: input.joinCodeId,
          message: input.message,
          requestedAt: input.requestedAt,
          resolvedAt: null,
          resolvedById: null,
        },
      });
      if (updated.count !== 1) return null;
      return prisma.classJoinRequest.findUnique({
        where: { id: input.requestId },
        select: { id: true, status: true },
      });
    },
    async cancelPendingRequest(input) {
      const updated = await prisma.classJoinRequest.updateMany({
        where: { id: input.requestId, learnerId: input.learnerId, status: "pending" },
        data: { status: "cancelled", resolvedAt: input.cancelledAt, resolvedById: null },
      });
      return updated.count === 1;
    },
  };
}

interface ClassInviteRecord {
  id: string;
  classGroupId: string;
  email: string | null;
  expiresAt: Date;
  maxUses: number;
  useCount: number;
  revokedAt: Date | null;
  acceptedById: string | null;
  classGroup: {
    id: string;
    name: string;
    termLabel: string | null;
    org: { name: string };
    primaryInstructor: { name: string } | null;
  };
}

export interface ClassInvitationRepository {
  findInviteByHash(tokenHash: string): Promise<ClassInviteRecord | null>;
  acceptInvite(input: {
    inviteId: string;
    userId: string;
    userEmail: string;
    acceptedAt: Date;
  }): Promise<{ ok: true; membershipId: string } | { ok: false }>;
}

export interface ClassInvitePreview {
  organizationName: string;
  className: string;
  termLabel: string | null;
  primaryTeacherName: string;
}

export type ClassInvitePreviewResult =
  | { ok: true; preview: ClassInvitePreview }
  | { ok: false; code: "invite_unavailable" };

function isUsableInvite(invite: ClassInviteRecord | null, now: Date): invite is ClassInviteRecord {
  return Boolean(
    invite &&
      !invite.revokedAt &&
      invite.expiresAt > now &&
      invite.useCount < invite.maxUses,
  );
}

export async function previewClassInvite(
  db: ClassInvitationRepository,
  input: { rawToken: string; pepper: string; now: Date },
): Promise<ClassInvitePreviewResult> {
  if (!input.rawToken) return { ok: false, code: "invite_unavailable" };
  const invite = await db.findInviteByHash(hashClassInviteToken(input.rawToken, input.pepper));
  if (!isUsableInvite(invite, input.now)) return { ok: false, code: "invite_unavailable" };

  return {
    ok: true,
    preview: {
      organizationName: invite.classGroup.org.name,
      className: invite.classGroup.name,
      termLabel: invite.classGroup.termLabel,
      primaryTeacherName: invite.classGroup.primaryInstructor?.name ?? "Teaching team",
    },
  };
}

export async function acceptClassInvite(
  db: ClassInvitationRepository,
  input: { rawToken: string; pepper: string; userId: string; userEmail: string; now: Date },
): Promise<{ ok: true; membershipId: string } | { ok: false; code: "invite_unavailable" }> {
  if (!input.rawToken) return { ok: false, code: "invite_unavailable" };
  const invite = await db.findInviteByHash(hashClassInviteToken(input.rawToken, input.pepper));
  const email = input.userEmail.trim().toLowerCase();
  const isReplayForSameUser = Boolean(invite?.acceptedById === input.userId && invite.useCount > 0);
  if ((!isUsableInvite(invite, input.now) && !isReplayForSameUser) || !invite) {
    return { ok: false, code: "invite_unavailable" };
  }
  if (invite.email && invite.email.trim().toLowerCase() !== email) {
    return { ok: false, code: "invite_unavailable" };
  }

  const accepted = await db.acceptInvite({
    inviteId: invite.id,
    userId: input.userId,
    userEmail: email,
    acceptedAt: input.now,
  });
  return accepted.ok ? accepted : { ok: false, code: "invite_unavailable" };
}

export function createPrismaClassInvitationRepository(prisma: PrismaClient): ClassInvitationRepository {
  return {
    findInviteByHash(tokenHash) {
      return prisma.classInvite.findUnique({
        where: { tokenHash },
        include: {
          classGroup: {
            include: {
              org: { select: { name: true } },
              primaryInstructor: { select: { name: true } },
            },
          },
        },
      });
    },
    async acceptInvite(input) {
      try {
        return await prisma.$transaction(async (transaction) => {
          const invite = await transaction.classInvite.findUnique({
            where: { id: input.inviteId },
            select: {
              id: true,
              classGroupId: true,
              email: true,
              expiresAt: true,
              maxUses: true,
              useCount: true,
              revokedAt: true,
              acceptedById: true,
            },
          });
          if (!invite) return { ok: false as const };
          if (invite.email && invite.email.trim().toLowerCase() !== input.userEmail) {
            return { ok: false as const };
          }

          const existing = await transaction.membership.findUnique({
            where: {
              userId_classGroupId: {
                userId: input.userId,
                classGroupId: invite.classGroupId,
              },
            },
            select: { id: true, status: true },
          });
          if (invite.acceptedById === input.userId && invite.useCount > 0) {
            return existing?.status === "active"
              ? { ok: true as const, membershipId: existing.id }
              : { ok: false as const };
          }
          if (
            invite.revokedAt ||
            invite.expiresAt <= input.acceptedAt ||
            invite.useCount >= invite.maxUses ||
            (existing && existing.status !== "active")
          ) {
            return { ok: false as const };
          }

          const consumed = await transaction.classInvite.updateMany({
            where: {
              id: invite.id,
              revokedAt: null,
              expiresAt: { gt: input.acceptedAt },
              useCount: { lt: invite.maxUses },
            },
            data: { useCount: { increment: 1 }, acceptedById: input.userId },
          });
          if (consumed.count !== 1) return { ok: false as const };
          if (existing) return { ok: true as const, membershipId: existing.id };

          const membership = await transaction.membership.create({
            data: {
              userId: input.userId,
              classGroupId: invite.classGroupId,
              role: "learner",
              status: "active",
              joinedAt: input.acceptedAt,
            },
            select: { id: true },
          });
          return { ok: true as const, membershipId: membership.id };
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
        const invite = await prisma.classInvite.findUnique({
          where: { id: input.inviteId },
          select: { classGroupId: true, acceptedById: true },
        });
        if (invite?.acceptedById !== input.userId) return { ok: false };
        const membership = await prisma.membership.findUnique({
          where: {
            userId_classGroupId: { userId: input.userId, classGroupId: invite.classGroupId },
          },
          select: { id: true, status: true },
        });
        return membership?.status === "active"
          ? { ok: true, membershipId: membership.id }
          : { ok: false };
      }
    },
  };
}

export interface TeachingActor {
  id: string;
  orgId: string;
  classGroupId: string;
  role: "teacher";
}

interface ManageableClassRecord {
  id: string;
  orgId: string;
  name: string;
}

interface ManageableJoinRequestRecord {
  id: string;
  classGroupId: string;
  joinCodeId?: string | null;
  learnerId: string;
  status: string;
}

interface ManageableInviteRecord {
  id: string;
  classGroupId: string;
}

export interface ClassManagementRepository {
  createClassWithOwnerMembership(input: {
    actor: TeachingActor;
    name: string;
    termLabel: string | null;
    codeHash: string;
    codeHint: string;
    createdAt: Date;
  }): Promise<
    | { ok: true; classGroupId: string; membershipId: string; codeId: string }
    | { ok: false; code: "code_unavailable" }
  >;
  findManageableJoinRequest(actor: TeachingActor, requestId: string): Promise<ManageableJoinRequestRecord | null>;
  approveJoinRequest(input: {
    actor: TeachingActor;
    request: ManageableJoinRequestRecord;
    resolvedAt: Date;
  }): Promise<{ ok: true; membershipId: string } | { ok: false; code: "state_changed" | "membership_requires_review" }>;
  rejectJoinRequest(input: {
    actor: TeachingActor;
    request: ManageableJoinRequestRecord;
    resolvedAt: Date;
  }): Promise<boolean>;
  findManageableClass(actor: TeachingActor, classGroupId: string): Promise<ManageableClassRecord | null>;
  findUserByEmail(email: string): Promise<{ id: string } | null>;
  findMembership(classGroupId: string, learnerId: string): Promise<MembershipRecord | null>;
  addActiveMembership(input: {
    classGroupId: string;
    learnerId: string;
    invitedById: string;
    joinedAt: Date;
  }): Promise<
    | { ok: true; membershipId: string }
    | { ok: false; code: "membership_requires_review" }
  >;
  replaceTargetedInvite(input: {
    classGroupId: string;
    createdById: string;
    email: string;
    tokenHash: string;
    expiresAt: Date;
    createdAt: Date;
  }): Promise<{ id: string }>;
  findManageableInvite(actor: TeachingActor, inviteId: string): Promise<ManageableInviteRecord | null>;
  revokeInvite(input: { inviteId: string; revokedAt: Date }): Promise<boolean>;
  replaceClassJoinCode(input: {
    classGroupId: string;
    createdById: string;
    codeHash: string;
    codeHint: string;
    createdAt: Date;
  }): Promise<{ id: string }>;
}

export async function createManagedClass(
  db: ClassManagementRepository,
  input: {
    actor: TeachingActor;
    name: string;
    termLabel: string;
    rawCode: string;
    pepper: string;
    now: Date;
  },
): Promise<
  | { ok: true; classGroupId: string; membershipId: string; plaintextCode: string }
  | { ok: false; code: "invalid_class" | "code_unavailable" }
> {
  const name = input.name.trim();
  const termLabel = input.termLabel.trim();
  const plaintextCode = normalizeClassCode(input.rawCode);
  if (
    name.length < 2 ||
    name.length > 80 ||
    termLabel.length > 80 ||
    plaintextCode.length < 6 ||
    plaintextCode.length > 24
  ) {
    return { ok: false, code: "invalid_class" };
  }

  const created = await db.createClassWithOwnerMembership({
    actor: input.actor,
    name,
    termLabel: termLabel || null,
    codeHash: hashClassCode(plaintextCode, input.pepper),
    codeHint: `...${plaintextCode.slice(-4)}`,
    createdAt: input.now,
  });
  return created.ok
    ? {
        ok: true,
        classGroupId: created.classGroupId,
        membershipId: created.membershipId,
        plaintextCode,
      }
    : created;
}

export type ResolveJoinRequestResult =
  | { ok: true; status: "approved"; membershipId: string }
  | { ok: true; status: "rejected" }
  | { ok: false; code: "request_not_found" | "request_unavailable" | "membership_requires_review" };

export async function resolveJoinRequest(
  db: ClassManagementRepository,
  input: { actor: TeachingActor; requestId: string; decision: "approve" | "reject"; now: Date },
): Promise<ResolveJoinRequestResult> {
  const request = await db.findManageableJoinRequest(input.actor, input.requestId);
  if (!request) return { ok: false, code: "request_not_found" };
  if (request.status !== "pending") return { ok: false, code: "request_unavailable" };

  if (input.decision === "reject") {
    const rejected = await db.rejectJoinRequest({ actor: input.actor, request, resolvedAt: input.now });
    return rejected ? { ok: true, status: "rejected" } : { ok: false, code: "request_unavailable" };
  }

  const approved = await db.approveJoinRequest({ actor: input.actor, request, resolvedAt: input.now });
  if (!approved.ok) {
    return {
      ok: false,
      code: approved.code === "membership_requires_review" ? "membership_requires_review" : "request_unavailable",
    };
  }
  return { ok: true, status: "approved", membershipId: approved.membershipId };
}

export type AddExistingLearnerResult =
  | { ok: true; membershipId: string; replayed: boolean }
  | {
      ok: false;
      code: "class_not_found" | "invitation_required" | "membership_requires_review";
    };

export async function addExistingLearner(
  db: ClassManagementRepository,
  input: { actor: TeachingActor; classGroupId: string; email: string; now: Date },
): Promise<AddExistingLearnerResult> {
  const manageableClass = await db.findManageableClass(input.actor, input.classGroupId);
  if (!manageableClass) return { ok: false, code: "class_not_found" };

  const learner = await db.findUserByEmail(input.email.trim().toLowerCase());
  if (!learner) return { ok: false, code: "invitation_required" };

  const existing = await db.findMembership(input.classGroupId, learner.id);
  if (existing?.status === "active") return { ok: true, membershipId: existing.id, replayed: true };
  if (existing) return { ok: false, code: "membership_requires_review" };

  const created = await db.addActiveMembership({
    classGroupId: input.classGroupId,
    learnerId: learner.id,
    invitedById: input.actor.id,
    joinedAt: input.now,
  });
  return created.ok
    ? { ok: true, membershipId: created.membershipId, replayed: false }
    : { ok: false, code: created.code };
}

export type CreateTargetedInviteResult =
  | { ok: true; inviteId: string; delivery: ClassInviteDeliveryResult }
  | { ok: false; code: "class_not_found" };

export async function createTargetedInvite(
  db: ClassManagementRepository,
  delivery: ClassInviteDelivery,
  input: {
    actor: TeachingActor;
    classGroupId: string;
    email: string;
    rawToken: string;
    pepper: string;
    appUrl: string;
    now: Date;
  },
): Promise<CreateTargetedInviteResult> {
  const manageableClass = await db.findManageableClass(input.actor, input.classGroupId);
  if (!manageableClass) return { ok: false, code: "class_not_found" };

  const email = input.email.trim().toLowerCase();
  const invite = await db.replaceTargetedInvite({
    classGroupId: input.classGroupId,
    createdById: input.actor.id,
    email,
    tokenHash: hashClassInviteToken(input.rawToken, input.pepper),
    expiresAt: new Date(input.now.getTime() + 7 * 24 * 60 * 60 * 1000),
    createdAt: input.now,
  });
  const acceptUrl = `${input.appUrl.replace(/\/$/, "")}/invite/${encodeURIComponent(input.rawToken)}`;
  return {
    ok: true,
    inviteId: invite.id,
    delivery: await delivery.deliver({ inviteId: invite.id, email, acceptUrl }),
  };
}

export async function prepareLearnerAccess(
  db: ClassManagementRepository,
  delivery: ClassInviteDelivery,
  input: {
    actor: TeachingActor;
    classGroupId: string;
    email: string;
    rawToken: string;
    pepper: string;
    appUrl: string;
    now: Date;
  },
): Promise<
  | { ok: true; membershipId: string | null; membershipReplayed: boolean; inviteId: string; delivery: ClassInviteDeliveryResult }
  | { ok: false; code: "access_unavailable" }
> {
  const membership = await addExistingLearner(db, {
    actor: input.actor,
    classGroupId: input.classGroupId,
    email: input.email,
    now: input.now,
  });
  if (!membership.ok && membership.code !== "invitation_required") {
    return { ok: false, code: "access_unavailable" };
  }

  const invite = await createTargetedInvite(db, delivery, input);
  if (!invite.ok) return { ok: false, code: "access_unavailable" };
  return {
    ok: true,
    membershipId: membership.ok ? membership.membershipId : null,
    membershipReplayed: membership.ok ? membership.replayed : false,
    inviteId: invite.inviteId,
    delivery: invite.delivery,
  };
}

export async function revokeInvite(
  db: ClassManagementRepository,
  input: { actor: TeachingActor; inviteId: string; now: Date },
): Promise<{ ok: true } | { ok: false; code: "invite_not_found" | "invite_unavailable" }> {
  const invite = await db.findManageableInvite(input.actor, input.inviteId);
  if (!invite) return { ok: false, code: "invite_not_found" };
  return (await db.revokeInvite({ inviteId: invite.id, revokedAt: input.now }))
    ? { ok: true }
    : { ok: false, code: "invite_unavailable" };
}

export async function rotateClassCode(
  db: ClassManagementRepository,
  input: { actor: TeachingActor; classGroupId: string; rawCode: string; pepper: string; now: Date },
): Promise<
  | { ok: true; codeId: string; plaintextCode: string }
  | { ok: false; code: "class_not_found" | "invalid_code" }
> {
  const manageableClass = await db.findManageableClass(input.actor, input.classGroupId);
  if (!manageableClass) return { ok: false, code: "class_not_found" };

  const plaintextCode = normalizeClassCode(input.rawCode);
  if (plaintextCode.length < 6 || plaintextCode.length > 24) return { ok: false, code: "invalid_code" };
  const record = await db.replaceClassJoinCode({
    classGroupId: input.classGroupId,
    createdById: input.actor.id,
    codeHash: hashClassCode(plaintextCode, input.pepper),
    codeHint: `...${plaintextCode.slice(-4)}`,
    createdAt: input.now,
  });
  return { ok: true, codeId: record.id, plaintextCode };
}

function manageableClassWhere(actor: TeachingActor, classGroupId: string) {
  return {
    id: classGroupId,
    orgId: actor.orgId,
    memberships: {
      some: { userId: actor.id, status: "active", role: "teacher" },
    },
  };
}

export function createPrismaClassManagementRepository(prisma: PrismaClient): ClassManagementRepository {
  return {
    async createClassWithOwnerMembership(input) {
      try {
        return await prisma.$transaction(async (transaction) => {
          const classGroup = await transaction.classGroup.create({
            data: {
              orgId: input.actor.orgId,
              name: input.name,
              termLabel: input.termLabel,
              primaryInstructorId: input.actor.id,
            },
            select: { id: true },
          });
          const membership = await transaction.membership.create({
            data: {
              userId: input.actor.id,
              classGroupId: classGroup.id,
              role: input.actor.role,
              status: "active",
              joinedAt: input.createdAt,
              invitedById: input.actor.id,
            },
            select: { id: true },
          });
          const code = await transaction.classJoinCode.create({
            data: {
              classGroupId: classGroup.id,
              createdById: input.actor.id,
              codeHash: input.codeHash,
              codeHint: input.codeHint,
              createdAt: input.createdAt,
            },
            select: { id: true },
          });
          return {
            ok: true as const,
            classGroupId: classGroup.id,
            membershipId: membership.id,
            codeId: code.id,
          };
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          return { ok: false, code: "code_unavailable" as const };
        }
        throw error;
      }
    },
    findManageableJoinRequest(actor, requestId) {
      return prisma.classJoinRequest.findFirst({
        where: { id: requestId, classGroup: { is: manageableClassWhere(actor, actor.classGroupId) } },
        select: { id: true, classGroupId: true, joinCodeId: true, learnerId: true, status: true },
      });
    },
    async approveJoinRequest(input) {
      return prisma.$transaction(async (transaction) => {
        const existing = await transaction.membership.findUnique({
          where: {
            userId_classGroupId: {
              userId: input.request.learnerId,
              classGroupId: input.request.classGroupId,
            },
          },
          select: { id: true, status: true },
        });
        if (existing && existing.status !== "active") {
          return { ok: false as const, code: "membership_requires_review" as const };
        }

        const updated = await transaction.classJoinRequest.updateMany({
          where: { id: input.request.id, classGroupId: input.request.classGroupId, status: "pending" },
          data: { status: "approved", resolvedAt: input.resolvedAt, resolvedById: input.actor.id },
        });
        if (updated.count !== 1) return { ok: false as const, code: "state_changed" as const };

        const membership =
          existing ??
          (await transaction.membership.create({
            data: {
              userId: input.request.learnerId,
              classGroupId: input.request.classGroupId,
              role: "learner",
              status: "active",
              joinedAt: input.resolvedAt,
              invitedById: input.actor.id,
            },
            select: { id: true, status: true },
          }));
        if (input.request.joinCodeId) {
          await transaction.classJoinCode.updateMany({
            where: { id: input.request.joinCodeId, revokedAt: null },
            data: { useCount: { increment: 1 } },
          });
        }
        return { ok: true as const, membershipId: membership.id };
      });
    },
    async rejectJoinRequest(input) {
      const updated = await prisma.classJoinRequest.updateMany({
        where: { id: input.request.id, classGroupId: input.request.classGroupId, status: "pending" },
        data: { status: "rejected", resolvedAt: input.resolvedAt, resolvedById: input.actor.id },
      });
      return updated.count === 1;
    },
    findManageableClass(actor, classGroupId) {
      return prisma.classGroup.findFirst({
        where: manageableClassWhere(actor, classGroupId),
        select: { id: true, orgId: true, name: true },
      });
    },
    findUserByEmail(email) {
      return prisma.user.findUnique({ where: { email }, select: { id: true } });
    },
    findMembership(classGroupId, learnerId) {
      return prisma.membership.findUnique({
        where: { userId_classGroupId: { userId: learnerId, classGroupId } },
        select: { id: true, status: true },
      });
    },
    async addActiveMembership(input) {
      try {
        const membership = await prisma.membership.create({
          data: {
            userId: input.learnerId,
            classGroupId: input.classGroupId,
            role: "learner",
            status: "active",
            joinedAt: input.joinedAt,
            invitedById: input.invitedById,
          },
          select: { id: true },
        });
        return { ok: true, membershipId: membership.id };
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
        const existing = await prisma.membership.findUnique({
          where: { userId_classGroupId: { userId: input.learnerId, classGroupId: input.classGroupId } },
          select: { id: true, status: true },
        });
        return existing?.status === "active"
          ? { ok: true, membershipId: existing.id }
          : { ok: false, code: "membership_requires_review" };
      }
    },
    replaceTargetedInvite(input) {
      return prisma.$transaction(async (transaction) => {
        await transaction.classInvite.updateMany({
          where: {
            classGroupId: input.classGroupId,
            email: input.email,
            revokedAt: null,
            acceptedById: null,
          },
          data: { revokedAt: input.createdAt },
        });
        return transaction.classInvite.create({
          data: {
            classGroupId: input.classGroupId,
            createdById: input.createdById,
            email: input.email,
            tokenHash: input.tokenHash,
            expiresAt: input.expiresAt,
            createdAt: input.createdAt,
          },
          select: { id: true },
        });
      });
    },
    findManageableInvite(actor, inviteId) {
      return prisma.classInvite.findFirst({
        where: { id: inviteId, classGroup: { is: manageableClassWhere(actor, actor.classGroupId) } },
        select: { id: true, classGroupId: true },
      });
    },
    async revokeInvite(input) {
      const updated = await prisma.classInvite.updateMany({
        where: { id: input.inviteId, revokedAt: null, acceptedById: null },
        data: { revokedAt: input.revokedAt },
      });
      return updated.count === 1;
    },
    replaceClassJoinCode(input) {
      return prisma.$transaction(async (transaction) => {
        await transaction.classJoinCode.updateMany({
          where: { classGroupId: input.classGroupId, revokedAt: null },
          data: { revokedAt: input.createdAt },
        });
        return transaction.classJoinCode.create({
          data: {
            classGroupId: input.classGroupId,
            createdById: input.createdById,
            codeHash: input.codeHash,
            codeHint: input.codeHint,
            createdAt: input.createdAt,
          },
          select: { id: true },
        });
      });
    },
  };
}
