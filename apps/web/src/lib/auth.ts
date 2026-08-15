import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@lingualoop/db";
import type {
  PlatformRole,
  Role,
  ScopedSessionUser,
  SessionUser,
  SystemAdminSessionUser,
} from "@lingualoop/types";
import { COOKIE_NAME } from "./session-token";
import { env } from "./env";
import { resolveTeachingScope, selectMembership, type MembershipAccess } from "./membership-access";
import {
  createAuthSession,
  createPrismaAuthSessionRepository,
  resolveAuthSession,
  revokeSession,
  rotateSessionMembership,
} from "./auth/session-service";
import { isPlatformRole } from "./platform-access";

export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string, membershipId: string | null = null): Promise<void> {
  const store = await cookies();
  const repository = createPrismaAuthSessionRepository(prisma);
  const currentToken = store.get(COOKIE_NAME)?.value;
  const current = currentToken ? await resolveAuthSession(repository, { cookieToken: currentToken, now: new Date() }) : null;
  let session = current && current.userId === userId
    ? await rotateSessionMembership(repository, { cookieToken: currentToken!, userId, membershipId, now: new Date() })
    : null;
  if (current && current.userId !== userId && currentToken) {
    await revokeSession(repository, { cookieToken: currentToken, userId: current.userId, now: new Date() });
  }
  session ??= await createAuthSession(repository, { userId, activeMembershipId: membershipId, now: new Date() });
  store.set(COOKIE_NAME, session.cookieToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) {
    const repository = createPrismaAuthSessionRepository(prisma);
    const session = await resolveAuthSession(repository, { cookieToken: token, now: new Date() });
    if (session) await revokeSession(repository, { cookieToken: token, userId: session.userId, now: new Date() });
  }
  store.delete(COOKIE_NAME);
}

interface SessionIdentity {
  id: string;
  email: string;
  name: string;
  platformRole: PlatformRole | null;
  memberships: MembershipAccess[];
  activeMembershipId: string | null;
}

async function getSessionIdentity(): Promise<SessionIdentity | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const opaque = await resolveAuthSession(createPrismaAuthSessionRepository(prisma), { cookieToken: token, now: new Date() });
  if (!opaque) return null;

  const userId = opaque.userId;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      memberships: {
        where: { status: "active" },
        select: {
          id: true,
          role: true,
          status: true,
          classGroupId: true,
          classGroup: { select: { orgId: true } },
        },
      },
    },
  });
  if (!user) return null;

  const memberships = user.memberships.flatMap((membership) => {
    const selected = selectMembership(
      [
        {
          id: membership.id,
          role: membership.role,
          status: membership.status,
          classGroupId: membership.classGroupId,
          orgId: membership.classGroup.orgId,
        },
      ],
      ["teacher", "learner"],
    );
    return selected ? [selected] : [];
  });

  const activeMembershipId = opaque.activeMembershipId;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    platformRole: isPlatformRole(user.platformRole) ? user.platformRole : null,
    memberships,
    activeMembershipId,
  };
}

function toSessionUser(identity: SessionIdentity): SessionUser {
  const primary = identity.memberships.find((membership) => membership.id === identity.activeMembershipId) ?? null;

  return {
    id: identity.id,
    email: identity.email,
    name: identity.name,
    platformRole: identity.platformRole,
    role: primary?.role ?? null,
    orgId: primary?.orgId ?? null,
    classGroupId: primary?.classGroupId ?? null,
    membershipId: primary?.id ?? null,
    canTeach: identity.memberships.some((membership) => membership.role === "teacher"),
    canLearn: identity.memberships.some((membership) => membership.role === "learner"),
    membershipCount: identity.memberships.length,
  };
}

/** Resolves a server-revocable opaque session into an identity whose role comes only from memberships. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const identity = await getSessionIdentity();
  return identity ? toSessionUser(identity) : null;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireRole(...roles: Role[]): Promise<ScopedSessionUser> {
  const identity = await getSessionIdentity();
  if (!identity) redirect("/login");

  const membership = identity.memberships.find(
    (candidate) => candidate.id === identity.activeMembershipId && roles.includes(candidate.role),
  );
  if (!membership) redirect("/no-access");

  return {
    ...toSessionUser(identity),
    role: membership.role,
    orgId: membership.orgId,
    classGroupId: membership.classGroupId,
    membershipId: membership.id,
  };
}

export async function requireTeachingContext(): Promise<ScopedSessionUser> {
  const identity = await getSessionIdentity();
  if (!identity) redirect("/login");

  const activeMembership = identity.memberships.find((candidate) => candidate.id === identity.activeMembershipId);
  const scope = resolveTeachingScope(activeMembership ? [activeMembership] : []);
  if (!scope.ok) redirect("/no-access");

  return {
    ...toSessionUser(identity),
    role: scope.role,
    orgId: scope.orgId,
    classGroupId: scope.classGroupId,
    membershipId: scope.membershipId,
  };
}

export async function requireSystemAdmin(): Promise<SystemAdminSessionUser> {
  const identity = await getSessionIdentity();
  if (!identity) redirect("/login");
  if (identity.platformRole !== "system_admin") redirect("/no-access");

  const user = toSessionUser(identity);
  return {
    ...user,
    platformRole: "system_admin",
    role: null,
    orgId: null,
    classGroupId: null,
    membershipId: null,
  };
}

export { env };
