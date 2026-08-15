"use server";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { env } from "@/lib/env";
import { hashPassword, requireUser } from "@/lib/auth";
import { DevelopmentOutboxEmailService } from "@/lib/email/development-outbox";
import { DatabaseRateLimiter } from "@/lib/rate-limit/database-rate-limiter";
import { createPrismaAccountTokenRepository, hashAccountToken, issueAccountToken } from "./account-token-service";

const emailSchema = z.string().email().max(320);
const genericRecoveryMessage = "If an account matches that email, a recovery link has been queued.";

function rateKey(kind: string, value: string): string {
  return `${kind}:${createHash("sha256").update(value.toLowerCase()).digest("hex")}`;
}

export async function requestPasswordResetAction(formData: FormData): Promise<{ ok: true; message: string }> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { ok: true, message: genericRecoveryMessage };
  const now = new Date();
  const limit = await new DatabaseRateLimiter(prisma).consume({ key: rateKey("forgot", email.data), limit: 4, windowMs: 60 * 60 * 1_000, now });
  if (!limit.allowed) return { ok: true, message: genericRecoveryMessage };
  const user = await prisma.user.findUnique({ where: { email: email.data.toLowerCase() }, select: { id: true, email: true } });
  if (user) {
    const token = await issueAccountToken(createPrismaAccountTokenRepository(prisma), { userId: user.id, purpose: "reset_password", now });
    await new DevelopmentOutboxEmailService(prisma).send({ to: user.email, template: "reset_password", variables: { resetUrl: `${env.APP_URL}/reset-password/${token.token}`, expiresAt: token.expiresAt.toISOString() } });
  }
  return { ok: true, message: genericRecoveryMessage };
}

export async function resendVerificationAction(): Promise<{ ok: true; message: string }> {
  const session = await requireUser();
  const user = await prisma.user.findUnique({ where: { id: session.id }, select: { id: true, email: true, emailVerifiedAt: true } });
  if (user && !user.emailVerifiedAt) {
    const now = new Date();
    const allowed = await new DatabaseRateLimiter(prisma).consume({ key: rateKey("verify", user.email), limit: 4, windowMs: 60 * 60 * 1_000, now });
    if (allowed.allowed) {
      const token = await issueAccountToken(createPrismaAccountTokenRepository(prisma), { userId: user.id, purpose: "verify_email", now });
      await new DevelopmentOutboxEmailService(prisma).send({ to: user.email, template: "verify_email", variables: { verifyUrl: `${env.APP_URL}/verify-email?token=${token.token}`, expiresAt: token.expiresAt.toISOString() } });
    }
  }
  return { ok: true, message: "If verification is needed, a new link has been queued." };
}

export async function verifyEmailAction(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  if (!/^[a-f0-9]{64}$/.test(token)) redirect("/verify-email?status=invalid");
  const now = new Date();
  const verified = await prisma.$transaction(async (transaction) => {
    const row = await transaction.accountToken.findUnique({ where: { tokenHash: hashAccountToken(token) } });
    if (!row || row.purpose !== "verify_email" || row.usedAt || row.expiresAt <= now) return false;
    const claimed = await transaction.accountToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) return false;
    await transaction.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: now } });
    await transaction.auditEvent.create({ data: { actorId: row.userId, action: "account.email_verified", entityType: "user", entityId: row.userId } });
    return true;
  });
  redirect(verified ? "/verify-email?status=verified" : "/verify-email?status=invalid");
}

const resetSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password: z.string().min(10).max(200) });

export async function resetPasswordAction(formData: FormData): Promise<void> {
  const parsed = resetSchema.safeParse({ token: formData.get("token"), password: formData.get("password") });
  if (!parsed.success) redirect(`/reset-password/${encodeURIComponent(String(formData.get("token") ?? "invalid"))}?status=invalid`);
  const passwordHash = await hashPassword(parsed.data.password);
  const now = new Date();
  const reset = await prisma.$transaction(async (transaction) => {
    const row = await transaction.accountToken.findUnique({ where: { tokenHash: hashAccountToken(parsed.data.token) } });
    if (!row || row.purpose !== "reset_password" || row.usedAt || row.expiresAt <= now) return false;
    const claimed = await transaction.accountToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) return false;
    await transaction.user.update({ where: { id: row.userId }, data: { passwordHash } });
    await transaction.authSession.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: now } });
    await transaction.auditEvent.create({ data: { actorId: row.userId, action: "account.password_reset", entityType: "user", entityId: row.userId } });
    return true;
  });
  redirect(reset ? "/login?reset=success" : `/reset-password/${parsed.data.token}?status=invalid`);
}
