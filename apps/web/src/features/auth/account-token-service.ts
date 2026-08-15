import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@lingualoop/db";
import type { AccountTokenPurpose } from "@lingualoop/types";

export interface AccountTokenRepository {
  invalidate(input: { userId: string; purpose: AccountTokenPurpose; now: Date }): Promise<void>;
  create(input: { tokenHash: string; userId: string; purpose: AccountTokenPurpose; expiresAt: Date; createdAt: Date }): Promise<{ id: string }>;
  consume(input: { tokenHash: string; purpose: AccountTokenPurpose; now: Date }): Promise<{ userId: string } | null>;
}

export function hashAccountToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueAccountToken(
  repository: AccountTokenRepository,
  input: { userId: string; purpose: AccountTokenPurpose; now: Date },
): Promise<{ id: string; token: string; expiresAt: Date }> {
  await repository.invalidate(input);
  const token = randomBytes(32).toString("hex");
  const ttl = input.purpose === "verify_email" ? 24 * 60 * 60 * 1_000 : 60 * 60 * 1_000;
  const expiresAt = new Date(input.now.getTime() + ttl);
  const created = await repository.create({
    tokenHash: hashAccountToken(token),
    userId: input.userId,
    purpose: input.purpose,
    expiresAt,
    createdAt: input.now,
  });
  return { id: created.id, token, expiresAt };
}

export async function consumeAccountToken(
  repository: AccountTokenRepository,
  input: { token: string; purpose: AccountTokenPurpose; now: Date },
): Promise<{ ok: true; userId: string } | { ok: false }> {
  if (!/^[a-f0-9]{64}$/.test(input.token)) return { ok: false };
  const consumed = await repository.consume({ tokenHash: hashAccountToken(input.token), purpose: input.purpose, now: input.now });
  return consumed ? { ok: true, userId: consumed.userId } : { ok: false };
}

export function createPrismaAccountTokenRepository(prisma: PrismaClient): AccountTokenRepository {
  return {
    async invalidate(input) {
      await prisma.accountToken.updateMany({ where: { userId: input.userId, purpose: input.purpose, usedAt: null }, data: { usedAt: input.now } });
    },
    create(input) {
      return prisma.accountToken.create({ data: input, select: { id: true } });
    },
    consume(input) {
      return prisma.$transaction(async (transaction) => {
        const token = await transaction.accountToken.findUnique({ where: { tokenHash: input.tokenHash }, select: { id: true, userId: true, purpose: true, expiresAt: true, usedAt: true } });
        if (!token || token.purpose !== input.purpose || token.usedAt || token.expiresAt <= input.now) return null;
        const updated = await transaction.accountToken.updateMany({ where: { id: token.id, usedAt: null, expiresAt: { gt: input.now } }, data: { usedAt: input.now } });
        return updated.count === 1 ? { userId: token.userId } : null;
      });
    },
  };
}
