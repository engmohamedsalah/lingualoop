"use server";

import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(["learner", "teacher"]),
});

export type ActionResult = { ok: true; redirect: string } | { ok: false; error: string };

export async function loginAction(formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, error: "Enter a valid email and password." };

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (!user) return { ok: false, error: "No account found with that email." };
  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) return { ok: false, error: "Wrong password. Try again or reset it." };

  await createSession(user.id);

  const membership = await prisma.membership.findFirst({
    where: { userId: user.id },
    orderBy: { role: "desc" },
  });
  const role = membership?.role ?? user.role;
  return { ok: true, redirect: role === "admin" ? "/admin" : role === "teacher" ? "/teach" : "/app" };
}

export async function registerAction(formData: FormData): Promise<ActionResult> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { ok: false, error: "Fill all fields — password needs 8+ characters." };

  const email = parsed.data.email.toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return { ok: false, error: "An account already exists with that email." };

  const user = await prisma.user.create({
    data: {
      email,
      name: parsed.data.name,
      passwordHash: await hashPassword(parsed.data.password),
      role: parsed.data.role,
      nativeLanguage: "English",
    },
  });

  // Demo: learners and teachers both join the demo class so every flow works day one.
  const klass = await prisma.classGroup.findUnique({ where: { inviteCode: "MORNING24" } });
  if (klass) {
    await prisma.membership.create({
      data: { userId: user.id, classGroupId: klass.id, role: parsed.data.role },
    });
    if (parsed.data.role === "learner") {
      await prisma.notification.create({
        data: { userId: user.id, kind: "note", payload: JSON.stringify({ text: "Welcome! Nancy's lessons are ready for you." }) },
      });
    }
  }

  await createSession(user.id);
  return { ok: true, redirect: parsed.data.role === "teacher" ? "/teach" : "/app" };
}

export async function logoutAction(): Promise<void> {
  await destroySession();
}
