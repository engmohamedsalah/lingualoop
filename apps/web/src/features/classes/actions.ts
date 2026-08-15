"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { normalizeClassCode, prisma, resolveClassCodePepper } from "@lingualoop/db";
import { createSession, requireTeachingContext, requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import {
  cancelJoinRequest,
  acceptClassInvite,
  createManagedClass,
  prepareLearnerAccess,
  createPrismaClassManagementRepository,
  createPrismaClassInvitationRepository,
  createPrismaClassMembershipRepository,
  previewClassByCode,
  requestClassJoin,
  resolveJoinRequest,
  revokeInvite,
  rotateClassCode,
  type TeachingActor,
} from "./membership-service";
import { createDevelopmentClassInviteDelivery } from "./invite-delivery";
import { createNotification, createPrismaNotificationRepository } from "@/features/notifications/service";

const codeSchema = z.string().trim().min(3).max(40);
const requestSchema = z.object({
  code: codeSchema,
  message: z.string().trim().max(500).default(""),
});
const requestIdSchema = z.string().min(1).max(100);
const inviteTokenSchema = z.string().min(16).max(512);
const classIdSchema = z.string().min(1).max(100);
const createClassSchema = z.object({
  name: z.string().trim().min(2).max(80),
  termLabel: z.string().trim().max(80).default(""),
  code: z.string().trim().min(6).max(40),
});
const resolveRequestSchema = z.object({
  requestId: requestIdSchema,
  decision: z.enum(["approve", "reject"]),
});
const learnerEmailSchema = z.object({
  classGroupId: classIdSchema,
  email: z.string().trim().email(),
});
const inviteIdSchema = z.string().min(1).max(100);
const rotateCodeSchema = z.object({
  classGroupId: classIdSchema,
  code: z.string().trim().min(6).max(40),
});

export type TeacherClassActionResult =
  | {
      ok: true;
      message: string;
      href?: string;
      copyValue?: string;
      createdInvite?: { id: string; email: string; expiresAt: string };
      revokedInviteId?: string;
    }
  | { ok: false; error: string };

function classCodePepper(): string {
  return resolveClassCodePepper({ NODE_ENV: env.NODE_ENV, CLASS_CODE_PEPPER: env.CLASS_CODE_PEPPER });
}

function appUrl(): string {
  return env.APP_URL ?? "http://localhost:3000";
}

async function teachingActor() {
  const actor = await requireTeachingContext();
  if (actor.role !== "teacher") redirect("/no-access");
  return {
    user: actor,
    scope: {
      id: actor.id,
      orgId: actor.orgId,
      classGroupId: actor.classGroupId,
      role: actor.role,
    } satisfies TeachingActor,
  };
}

export async function openClassPreviewAction(formData: FormData): Promise<void> {
  await requireUser();
  const parsed = codeSchema.safeParse(formData.get("code"));
  if (!parsed.success) redirect("/join?error=invalid_code");

  const code = normalizeClassCode(parsed.data);
  if (!code) redirect("/join?error=invalid_code");
  redirect(`/join/${encodeURIComponent(code)}`);
}

export async function requestClassJoinAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const parsed = requestSchema.safeParse({
    code: formData.get("code"),
    message: formData.get("message") ?? "",
  });
  if (!parsed.success) redirect("/join?error=invalid_code");

  const repository = createPrismaClassMembershipRepository(prisma);
  const preview = await previewClassByCode(repository, {
    learnerId: user.id,
    code: parsed.data.code,
    pepper: classCodePepper(),
    now: new Date(),
  });
  if (!preview.ok) redirect("/join?error=class_unavailable");

  const result = await requestClassJoin(repository, {
    learnerId: user.id,
    code: parsed.data.code,
    message: parsed.data.message,
    pepper: classCodePepper(),
    now: new Date(),
  });
  if (result.ok) {
    const classGroup = await prisma.classGroup.findFirst({
      where: { id: preview.preview.classGroupId },
      select: { primaryInstructorId: true },
    });
    if (classGroup?.primaryInstructorId) {
      await createNotification(createPrismaNotificationRepository(prisma), {
        kind: "class_join_requested",
        recipientId: classGroup.primaryInstructorId,
        classId: preview.preview.classGroupId,
        learnerName: user.name,
      });
    }
    redirect("/app/class?requested=1");
  }
  if (result.code === "already_member") redirect("/choose-class");
  redirect(`/join/${encodeURIComponent(normalizeClassCode(parsed.data.code))}?error=${result.code}`);
}

export async function cancelJoinRequestAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const parsed = requestIdSchema.safeParse(formData.get("requestId"));
  if (!parsed.success) redirect("/app/class?error=request_unavailable");

  const result = await cancelJoinRequest(createPrismaClassMembershipRepository(prisma), {
    learnerId: user.id,
    requestId: parsed.data,
    now: new Date(),
  });
  redirect(result.ok ? "/app/class?cancelled=1" : "/app/class?error=request_unavailable");
}

export async function acceptClassInviteAction(rawToken: string): Promise<void> {
  const parsed = inviteTokenSchema.safeParse(rawToken);
  if (!parsed.success) redirect("/join?error=invite_unavailable");

  const user = await requireUser();
  const result = await acceptClassInvite(createPrismaClassInvitationRepository(prisma), {
    rawToken: parsed.data,
    pepper: classCodePepper(),
    userId: user.id,
    userEmail: user.email,
    now: new Date(),
  });
  if (!result.ok) redirect(`/invite/${encodeURIComponent(parsed.data)}?error=invite_unavailable`);

  await createSession(user.id, result.membershipId);
  redirect("/app/class?joined=1");
}

export async function createClassAction(formData: FormData): Promise<TeacherClassActionResult> {
  const parsed = createClassSchema.safeParse({
    name: formData.get("name"),
    termLabel: formData.get("termLabel") ?? "",
    code: formData.get("code"),
  });
  if (!parsed.success) return { ok: false, error: "Enter a class name and a code with at least 6 characters." };

  const { user, scope } = await teachingActor();
  const result = await createManagedClass(createPrismaClassManagementRepository(prisma), {
    actor: scope,
    name: parsed.data.name,
    termLabel: parsed.data.termLabel,
    rawCode: parsed.data.code,
    pepper: classCodePepper(),
    now: new Date(),
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.code === "code_unavailable" ? "That class code is already in use." : "Check the class details.",
    };
  }

  await createSession(user.id, result.membershipId);
  revalidatePath("/teach/classes");
  return {
    ok: true,
    message: "Class created.",
    href: `/teach/classes/${result.classGroupId}`,
    copyValue: result.plaintextCode,
  };
}

export async function resolveJoinRequestAction(formData: FormData): Promise<TeacherClassActionResult> {
  const parsed = resolveRequestSchema.safeParse({
    requestId: formData.get("requestId"),
    decision: formData.get("decision"),
  });
  if (!parsed.success) return { ok: false, error: "That request is no longer available." };

  const { scope } = await teachingActor();
  const result = await resolveJoinRequest(createPrismaClassManagementRepository(prisma), {
    actor: scope,
    requestId: parsed.data.requestId,
    decision: parsed.data.decision,
    now: new Date(),
  });
  if (!result.ok) return { ok: false, error: "That request is no longer available." };
  if (result.status === "approved") {
    const membership = await prisma.membership.findUnique({
      where: { id: result.membershipId },
      include: { classGroup: { select: { id: true, name: true } } },
    });
    if (membership) {
      await createNotification(createPrismaNotificationRepository(prisma), {
        kind: "class_join_approved",
        recipientId: membership.userId,
        classId: membership.classGroup.id,
        className: membership.classGroup.name,
      });
    }
  }
  revalidatePath(`/teach/classes/${scope.classGroupId}`);
  return {
    ok: true,
    message: result.status === "approved" ? "Student approved and added to the class." : "Request rejected.",
  };
}

export async function addOrInviteLearnerAction(formData: FormData): Promise<TeacherClassActionResult> {
  const parsed = learnerEmailSchema.safeParse({
    classGroupId: formData.get("classGroupId"),
    email: formData.get("email"),
  });
  if (!parsed.success) return { ok: false, error: "Enter a valid learner email address." };

  const { scope } = await teachingActor();
  const repository = createPrismaClassManagementRepository(prisma);
  const rawToken = randomBytes(32).toString("base64url");
  const now = new Date();
  const prepared = await prepareLearnerAccess(repository, createDevelopmentClassInviteDelivery(), {
    actor: scope,
    classGroupId: parsed.data.classGroupId,
    email: parsed.data.email,
    rawToken,
    pepper: classCodePepper(),
    appUrl: appUrl(),
    now,
  });
  if (!prepared.ok) return { ok: false, error: "Student access could not be prepared. Review this class membership or try again." };
  if (prepared.membershipId && !prepared.membershipReplayed) {
    const membership = await prisma.membership.findUnique({
      where: { id: prepared.membershipId },
      include: { classGroup: { select: { id: true, name: true } } },
    });
    if (membership) {
      await createNotification(createPrismaNotificationRepository(prisma), {
        kind: "class_invited",
        recipientId: membership.userId,
        classId: membership.classGroup.id,
        className: membership.classGroup.name,
      });
    }
  }
  revalidatePath("/teach/classes");
  revalidatePath(`/teach/classes/${parsed.data.classGroupId}`);
  return {
    ok: true,
    message: "Student access is ready. Share this one-time class access link.",
    copyValue: prepared.delivery.kind === "development_copy_link" ? prepared.delivery.acceptUrl : undefined,
    createdInvite: {
      id: prepared.inviteId,
      email: parsed.data.email.toLowerCase(),
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    },
  };
}

export async function revokeInviteAction(formData: FormData): Promise<TeacherClassActionResult> {
  const parsed = inviteIdSchema.safeParse(formData.get("inviteId"));
  if (!parsed.success) return { ok: false, error: "That invitation is no longer available." };
  const { scope } = await teachingActor();
  const result = await revokeInvite(createPrismaClassManagementRepository(prisma), {
    actor: scope,
    inviteId: parsed.data,
    now: new Date(),
  });
  if (!result.ok) return { ok: false, error: "That invitation is no longer available." };
  revalidatePath(`/teach/classes/${scope.classGroupId}`);
  return { ok: true, message: "Invitation revoked.", revokedInviteId: parsed.data };
}

export async function rotateClassCodeAction(formData: FormData): Promise<TeacherClassActionResult> {
  const parsed = rotateCodeSchema.safeParse({
    classGroupId: formData.get("classGroupId"),
    code: formData.get("code"),
  });
  if (!parsed.success) return { ok: false, error: "Use a class code with at least 6 characters." };
  const { scope } = await teachingActor();
  const result = await rotateClassCode(createPrismaClassManagementRepository(prisma), {
    actor: scope,
    classGroupId: parsed.data.classGroupId,
    rawCode: parsed.data.code,
    pepper: classCodePepper(),
    now: new Date(),
  });
  if (!result.ok) return { ok: false, error: "That class code cannot be used." };
  revalidatePath(`/teach/classes/${parsed.data.classGroupId}`);
  return { ok: true, message: "Class code rotated.", copyValue: result.plaintextCode };
}

export async function switchTeachingClassAction(formData: FormData): Promise<void> {
  const parsed = z.object({
    membershipId: z.string().min(1).max(100),
    classGroupId: classIdSchema,
  }).safeParse({
    membershipId: formData.get("membershipId"),
    classGroupId: formData.get("classGroupId"),
  });
  if (!parsed.success) redirect("/teach/classes?error=membership_unavailable");

  const user = await requireUser();
  const membership = await prisma.membership.findFirst({
    where: {
      id: parsed.data.membershipId,
      userId: user.id,
      classGroupId: parsed.data.classGroupId,
      status: "active",
      role: "teacher",
    },
    select: { id: true },
  });
  if (!membership) redirect("/teach/classes?error=membership_unavailable");

  await createSession(user.id, membership.id);
  redirect(`/teach/classes/${parsed.data.classGroupId}`);
}
