"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { COOKIE_NAME } from "@/lib/session-token";
import { createPrismaDeletionRepository, cancelAccountDeletion, requestAccountDeletion } from "./service";
import { createPrismaAuthSessionRepository, revokeAllUserSessions, resolveAuthSession } from "@/lib/auth/session-service";

const profileSchema = z.object({ name: z.string().trim().min(2).max(100), nativeLanguage: z.string().trim().min(2).max(80) });

export async function updateAccountProfileAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse({ name: formData.get("name"), nativeLanguage: formData.get("nativeLanguage") });
  if (!parsed.success) redirect("/account?status=invalid");
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: parsed.data }),
    prisma.auditEvent.create({ data: { actorId: user.id, action: "account.profile_updated", entityType: "user", entityId: user.id } }),
  ]);
  revalidatePath("/account");
  redirect("/account?status=saved");
}

const passwordSchema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(10).max(200) });

export async function changePasswordAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const parsed = passwordSchema.safeParse({ currentPassword: formData.get("currentPassword"), newPassword: formData.get("newPassword") });
  if (!parsed.success) redirect("/account/security?status=invalid");
  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!dbUser || !await verifyPassword(parsed.data.currentPassword, dbUser.passwordHash)) redirect("/account/security?status=wrong_password");
  const passwordHash = await hashPassword(parsed.data.newPassword);
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.auditEvent.create({ data: { actorId: user.id, action: "account.password_changed", entityType: "user", entityId: user.id, createdAt: now } }),
  ]);
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  await revokeAllUserSessions(createPrismaAuthSessionRepository(prisma), { userId: user.id, now, exceptCookieToken: token });
  revalidatePath("/account/security");
  redirect("/account/security?status=password_changed");
}

export async function revokeOwnSessionAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const sessionId = z.string().min(1).max(100).safeParse(formData.get("sessionId"));
  if (!sessionId.success) return;
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  const current = token ? await resolveAuthSession(createPrismaAuthSessionRepository(prisma), { cookieToken: token, now: new Date() }) : null;
  if (current?.sessionId === sessionId.data) return;
  await prisma.authSession.updateMany({ where: { id: sessionId.data, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  revalidatePath("/account/security");
}

export async function requestAccountDeletionAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (email !== user.email.toLowerCase()) redirect("/account/data?status=email_mismatch");
  await requestAccountDeletion(createPrismaDeletionRepository(prisma), { userId: user.id, reason: String(formData.get("reason") ?? ""), now: new Date() });
  revalidatePath("/account/data");
  redirect("/account/data?status=deletion_requested");
}

export async function cancelAccountDeletionAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const requestId = z.string().min(1).max(100).safeParse(formData.get("requestId"));
  if (requestId.success) await cancelAccountDeletion(createPrismaDeletionRepository(prisma), { userId: user.id, requestId: requestId.data, now: new Date() });
  revalidatePath("/account/data");
}
