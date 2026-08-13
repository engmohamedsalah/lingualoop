import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@lingualoop/db";
import type { Role, SessionUser } from "@lingualoop/types";
import { COOKIE_NAME, newSessionPayload, signToken, verifyToken } from "./session-token";
import { env } from "./env";

export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.compare(password, hash);
}

export async function createSession(uid: string): Promise<void> {
  const token = await signToken(newSessionPayload(uid));
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/** Resolves the signed session cookie into a database user with workspace role. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifyToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({ where: { id: payload.uid } });
  if (!user) return null;

  const memberships = await prisma.membership.findMany({
    where: { userId: user.id },
    orderBy: { role: "desc" },
  });
  const primary = memberships[0];
  const orgId = primary
    ? (await prisma.classGroup.findUnique({ where: { id: primary.classGroupId } }))?.orgId ?? null
    : null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: (primary?.role as Role) ?? (user.role as Role),
    orgId,
    classGroupId: primary?.classGroupId ?? null,
    canTeach: memberships.some((m) => m.role === "teacher" || m.role === "admin") || user.role === "admin",
    canLearn: memberships.some((m) => m.role === "learner"),
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    redirect(user.role === "teacher" || user.role === "admin" ? "/teach" : "/app");
  }
  return user;
}

export { env };
