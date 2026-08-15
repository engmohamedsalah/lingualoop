import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@lingualoop/db";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const LAST_SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1_000;

interface AuthSessionRecord {
  id: string;
  userId: string;
  activeMembershipId: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  lastSeenAt: Date;
}

interface CreateSessionRecord {
  tokenHash: string;
  userId: string;
  activeMembershipId: string | null;
  expiresAt: Date;
  lastSeenAt: Date;
  userAgent: string;
  ipHash: string;
  createdAt: Date;
}

export interface AuthSessionRepository {
  create(input: CreateSessionRecord): Promise<{ id: string }>;
  findByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null>;
  findActiveMembership(input: { userId: string; membershipId: string }): Promise<boolean>;
  touch(input: { sessionId: string; now: Date }): Promise<void>;
  revokeByHash(input: { tokenHash: string; userId: string; now: Date }): Promise<number>;
  revokeAllForUser(input: { userId: string; now: Date; exceptTokenHash?: string }): Promise<number>;
  rotate(input: CreateSessionRecord & { oldTokenHash: string }): Promise<{ id: string } | null>;
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newCookieToken(): string {
  return randomBytes(32).toString("hex");
}

function validCookieToken(value: string): boolean {
  return /^[a-f0-9]{64}$/.test(value);
}

export async function createAuthSession(
  repository: AuthSessionRepository,
  input: { userId: string; activeMembershipId: string | null; now: Date; userAgent?: string; ipHash?: string },
): Promise<{ sessionId: string; cookieToken: string; expiresAt: Date }> {
  const cookieToken = newCookieToken();
  const expiresAt = new Date(input.now.getTime() + SESSION_TTL_MS);
  const record = await repository.create({
    tokenHash: hashOpaqueToken(cookieToken),
    userId: input.userId,
    activeMembershipId: input.activeMembershipId,
    expiresAt,
    lastSeenAt: input.now,
    userAgent: input.userAgent?.slice(0, 500) ?? "",
    ipHash: input.ipHash ?? "",
    createdAt: input.now,
  });
  return { sessionId: record.id, cookieToken, expiresAt };
}

export async function resolveAuthSession(
  repository: AuthSessionRepository,
  input: { cookieToken: string; now: Date },
): Promise<{ sessionId: string; userId: string; activeMembershipId: string | null; expiresAt: Date } | null> {
  if (!validCookieToken(input.cookieToken)) return null;
  const session = await repository.findByTokenHash(hashOpaqueToken(input.cookieToken));
  if (!session || session.revokedAt || session.expiresAt <= input.now) return null;
  if (session.activeMembershipId && !await repository.findActiveMembership({ userId: session.userId, membershipId: session.activeMembershipId })) return null;
  if (input.now.getTime() - session.lastSeenAt.getTime() >= LAST_SEEN_WRITE_INTERVAL_MS) {
    await repository.touch({ sessionId: session.id, now: input.now });
  }
  return { sessionId: session.id, userId: session.userId, activeMembershipId: session.activeMembershipId, expiresAt: session.expiresAt };
}

export async function rotateSessionMembership(
  repository: AuthSessionRepository,
  input: { cookieToken: string; userId: string; membershipId: string | null; now: Date; userAgent?: string; ipHash?: string },
): Promise<{ sessionId: string; cookieToken: string; expiresAt: Date } | null> {
  if (!validCookieToken(input.cookieToken)) return null;
  if (input.membershipId && !await repository.findActiveMembership({ userId: input.userId, membershipId: input.membershipId })) return null;
  const cookieToken = newCookieToken();
  const expiresAt = new Date(input.now.getTime() + SESSION_TTL_MS);
  const record = await repository.rotate({
    oldTokenHash: hashOpaqueToken(input.cookieToken),
    tokenHash: hashOpaqueToken(cookieToken),
    userId: input.userId,
    activeMembershipId: input.membershipId,
    expiresAt,
    lastSeenAt: input.now,
    userAgent: input.userAgent?.slice(0, 500) ?? "",
    ipHash: input.ipHash ?? "",
    createdAt: input.now,
  });
  return record ? { sessionId: record.id, cookieToken, expiresAt } : null;
}

export async function revokeSession(
  repository: AuthSessionRepository,
  input: { cookieToken: string; userId: string; now: Date },
): Promise<{ ok: boolean }> {
  if (!validCookieToken(input.cookieToken)) return { ok: false };
  await repository.revokeByHash({ tokenHash: hashOpaqueToken(input.cookieToken), userId: input.userId, now: input.now });
  return { ok: true };
}

export async function revokeAllUserSessions(
  repository: AuthSessionRepository,
  input: { userId: string; now: Date; exceptCookieToken?: string },
): Promise<{ count: number }> {
  const count = await repository.revokeAllForUser({
    userId: input.userId,
    now: input.now,
    ...(input.exceptCookieToken && validCookieToken(input.exceptCookieToken) ? { exceptTokenHash: hashOpaqueToken(input.exceptCookieToken) } : {}),
  });
  return { count };
}

export function createPrismaAuthSessionRepository(prisma: PrismaClient): AuthSessionRepository {
  return {
    create(input) {
      return prisma.authSession.create({ data: input, select: { id: true } });
    },
    findByTokenHash(tokenHash) {
      return prisma.authSession.findUnique({ where: { tokenHash } });
    },
    async findActiveMembership(input) {
      return Boolean(await prisma.membership.findFirst({ where: { id: input.membershipId, userId: input.userId, status: "active" }, select: { id: true } }));
    },
    async touch(input) {
      await prisma.authSession.updateMany({ where: { id: input.sessionId, revokedAt: null }, data: { lastSeenAt: input.now } });
    },
    async revokeByHash(input) {
      const result = await prisma.authSession.updateMany({ where: { tokenHash: input.tokenHash, userId: input.userId, revokedAt: null }, data: { revokedAt: input.now } });
      return result.count;
    },
    async revokeAllForUser(input) {
      const result = await prisma.authSession.updateMany({
        where: { userId: input.userId, revokedAt: null, ...(input.exceptTokenHash ? { tokenHash: { not: input.exceptTokenHash } } : {}) },
        data: { revokedAt: input.now },
      });
      return result.count;
    },
    rotate(input) {
      return prisma.$transaction(async (transaction) => {
        const revoked = await transaction.authSession.updateMany({ where: { tokenHash: input.oldTokenHash, userId: input.userId, revokedAt: null }, data: { revokedAt: input.createdAt } });
        if (revoked.count !== 1) return null;
        return transaction.authSession.create({
          data: {
            tokenHash: input.tokenHash,
            userId: input.userId,
            activeMembershipId: input.activeMembershipId,
            expiresAt: input.expiresAt,
            lastSeenAt: input.lastSeenAt,
            userAgent: input.userAgent,
            ipHash: input.ipHash,
            createdAt: input.createdAt,
          },
          select: { id: true },
        });
      });
    },
  };
}
