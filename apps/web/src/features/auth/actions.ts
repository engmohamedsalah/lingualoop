"use server";

import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { selectMembership } from "@/lib/membership-access";
import { isPlatformRole } from "@/lib/platform-access";
import { parsePublicRegistration, safeInternalReturnPath } from "./registration";
import { createPrismaAccountTokenRepository, issueAccountToken } from "./account-token-service";
import { DevelopmentOutboxEmailService } from "@/lib/email/development-outbox";
import { env } from "@/lib/env";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type ActionResult = { ok: true; redirect: string } | { ok: false; error: string };

export async function loginAction(formData: FormData): Promise<ActionResult> {
  const returnTo = safeInternalReturnPath(formData.get("returnTo"));
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, error: "Enter a valid email and password." };

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (!user) return { ok: false, error: "Invalid email or password." };
  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) return { ok: false, error: "Invalid email or password." };

  if (isPlatformRole(user.platformRole)) {
    await createSession(user.id, null);
    return { ok: true, redirect: returnTo ?? "/admin" };
  }

  const memberships = await prisma.membership.findMany({
    where: { userId: user.id, status: "active" },
    select: {
      id: true,
      role: true,
      status: true,
      classGroupId: true,
      classGroup: { select: { orgId: true } },
    },
  });
  const eligibleMemberships = memberships.flatMap((item) => {
    const selected = selectMembership([{ ...item, orgId: item.classGroup.orgId }], ["teacher", "learner"]);
    return selected ? [selected] : [];
  });

  const membership = eligibleMemberships[0];
  if (!membership) {
    await createSession(user.id, null);
    return { ok: true, redirect: returnTo ?? "/join" };
  }
  if (eligibleMemberships.length > 1) {
    await createSession(user.id, null);
    return { ok: true, redirect: returnTo ?? "/choose-class" };
  }

  await createSession(user.id, membership.id);
  const redirect = membership.role === "teacher" ? "/teach" : "/app";
  return { ok: true, redirect: returnTo ?? redirect };
}

export async function registerAction(formData: FormData): Promise<ActionResult> {
  const returnTo = safeInternalReturnPath(formData.get("returnTo"));
  const parsed = parsePublicRegistration(formData);
  if (!parsed) return { ok: false, error: "Fill all fields — password needs 8+ characters." };

  const email = parsed.email.toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return { ok: false, error: "An account already exists with that email." };

  const user = await prisma.user.create({
    data: {
      email,
      name: parsed.name,
      passwordHash: await hashPassword(parsed.password),
      nativeLanguage: "English",
    },
  });

  const verification = await issueAccountToken(createPrismaAccountTokenRepository(prisma), {
    userId: user.id,
    purpose: "verify_email",
    now: new Date(),
  });
  await new DevelopmentOutboxEmailService(prisma).send({
    to: email,
    template: "verify_email",
    variables: { verifyUrl: `${env.APP_URL}/verify-email?token=${verification.token}`, expiresAt: verification.expiresAt.toISOString() },
  });

  await createSession(user.id, null);
  return { ok: true, redirect: returnTo ?? "/join" };
}

export async function logoutAction(): Promise<void> {
  await destroySession();
}
