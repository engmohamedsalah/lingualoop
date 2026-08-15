"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { hashPassword, requireSystemAdmin } from "@/lib/auth";
import {
  changeUserMembership,
  completeAccountDeletion,
  createPrismaAdminRepository,
  createPrismaDeletionAdminRepository,
} from "./service";

const idSchema = z.string().min(1).max(100);

export async function createAdminSchoolAction(formData: FormData): Promise<void> {
  const actor = await requireSystemAdmin();
  const parsed = z.object({ name: z.string().trim().min(2).max(100), domain: z.string().trim().max(160) }).safeParse({
    name: formData.get("name"),
    domain: formData.get("domain"),
  });
  if (!parsed.success) redirect("/admin/schools?status=invalid");
  await prisma.$transaction(async (transaction) => {
    const school = await transaction.organization.create({ data: { name: parsed.data.name, domain: parsed.data.domain || null } });
    await transaction.auditEvent.create({ data: { actorId: actor.id, action: "admin.school_created", entityType: "organization", entityId: school.id } });
  });
  revalidatePath("/admin/schools");
  redirect("/admin/schools?status=created");
}

const classSchema = z.object({
  schoolId: idSchema,
  name: z.string().trim().min(2).max(100),
  termLabel: z.string().trim().max(100),
  defaultLevel: z.string().trim().min(1).max(10),
  teacherId: z.string().trim().max(100),
});

export async function createAdminClassAction(formData: FormData): Promise<void> {
  const actor = await requireSystemAdmin();
  const parsed = classSchema.safeParse({
    schoolId: formData.get("schoolId"),
    name: formData.get("name"),
    termLabel: formData.get("termLabel"),
    defaultLevel: formData.get("defaultLevel"),
    teacherId: formData.get("teacherId"),
  });
  if (!parsed.success) redirect("/admin/classes?status=invalid");

  const [school, teacher] = await Promise.all([
    prisma.organization.findUnique({ where: { id: parsed.data.schoolId }, select: { id: true } }),
    parsed.data.teacherId ? prisma.user.findUnique({ where: { id: parsed.data.teacherId }, select: { id: true } }) : null,
  ]);
  if (!school || (parsed.data.teacherId && !teacher)) redirect("/admin/classes?status=not-found");

  await prisma.$transaction(async (transaction) => {
    const classGroup = await transaction.classGroup.create({
      data: {
        orgId: school.id,
        name: parsed.data.name,
        termLabel: parsed.data.termLabel || null,
        defaultLevel: parsed.data.defaultLevel,
        primaryInstructorId: teacher?.id ?? null,
      },
    });
    if (teacher) {
      await transaction.membership.create({ data: { userId: teacher.id, classGroupId: classGroup.id, role: "teacher", status: "active", joinedAt: new Date() } });
    }
    await transaction.auditEvent.create({
      data: { orgId: school.id, actorId: actor.id, action: "admin.class_created", entityType: "class_group", entityId: classGroup.id, metadataJson: JSON.stringify({ teacherId: teacher?.id ?? null }) },
    });
  });
  revalidatePath("/admin/classes");
  revalidatePath(`/admin/schools/${school.id}`);
  redirect("/admin/classes?status=created");
}

const membershipSchema = z.object({
  membershipId: idSchema,
  role: z.enum(["learner", "teacher"]),
  status: z.enum(["active", "suspended", "removed"]),
});

export async function changeAdminMembershipAction(formData: FormData): Promise<void> {
  const actor = await requireSystemAdmin();
  const parsed = membershipSchema.safeParse({ membershipId: formData.get("membershipId"), role: formData.get("role"), status: formData.get("status") });
  if (!parsed.success) return;
  await changeUserMembership(createPrismaAdminRepository(prisma), actor, { ...parsed.data, now: new Date() });
  revalidatePath("/admin/users");
  revalidatePath("/admin/classes");
  revalidatePath("/admin/relationships");
}

export async function revokeAdminInviteAction(formData: FormData): Promise<void> {
  const actor = await requireSystemAdmin();
  const inviteId = idSchema.safeParse(formData.get("inviteId"));
  if (!inviteId.success) return;
  const invite = await prisma.classInvite.findUnique({ where: { id: inviteId.data }, select: { id: true, classGroup: { select: { orgId: true } } } });
  if (!invite) return;
  const now = new Date();
  await prisma.$transaction([
    prisma.classInvite.updateMany({ where: { id: invite.id, revokedAt: null }, data: { revokedAt: now } }),
    prisma.auditEvent.create({ data: { orgId: invite.classGroup.orgId, actorId: actor.id, action: "admin.invite_revoked", entityType: "class_invite", entityId: invite.id, createdAt: now } }),
  ]);
  revalidatePath("/admin/invitations");
}

export async function approveDeletionRequestAction(formData: FormData): Promise<void> {
  const actor = await requireSystemAdmin();
  const requestId = idSchema.safeParse(formData.get("requestId"));
  if (!requestId.success) return;
  const request = await prisma.accountDeletionRequest.findFirst({
    where: { id: requestId.data, status: "requested" },
    select: { id: true, user: { select: { platformRole: true } } },
  });
  if (!request || request.user.platformRole === "system_admin") return;
  const now = new Date();
  await prisma.$transaction([
    prisma.accountDeletionRequest.update({ where: { id: request.id }, data: { status: "approved", reviewedAt: now, reviewerId: actor.id } }),
    prisma.auditEvent.create({ data: { actorId: actor.id, action: "admin.deletion_approved", entityType: "account_deletion_request", entityId: request.id, createdAt: now } }),
  ]);
  revalidatePath("/admin/account-requests");
}

export async function completeDeletionRequestAction(formData: FormData): Promise<void> {
  const actor = await requireSystemAdmin();
  const requestId = idSchema.safeParse(formData.get("requestId"));
  if (!requestId.success) redirect("/admin/account-requests?status=invalid");
  const result = await completeAccountDeletion(createPrismaDeletionAdminRepository(prisma), actor, {
    requestId: requestId.data,
    replacementPasswordHash: await hashPassword(crypto.randomUUID()),
    now: new Date(),
  });
  revalidatePath("/admin/account-requests");
  revalidatePath("/admin/users");
  redirect(`/admin/account-requests?status=${result.ok ? "completed" : result.code}`);
}
