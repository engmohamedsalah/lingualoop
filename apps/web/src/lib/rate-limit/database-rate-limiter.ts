import type { PrismaClient } from "@lingualoop/db";
import type { RateLimiter } from "./rate-limiter";

export class DatabaseRateLimiter implements RateLimiter {
  constructor(private readonly prisma: PrismaClient) {}

  consume(input: { key: string; limit: number; windowMs: number; now: Date }): Promise<{ allowed: boolean; retryAfterMs: number }> {
    const key = input.key.slice(0, 200);
    return this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.rateLimitBucket.findUnique({ where: { key } });
      if (!existing || existing.expiresAt <= input.now) {
        await transaction.rateLimitBucket.upsert({
          where: { key },
          create: { key, count: 1, windowStart: input.now, expiresAt: new Date(input.now.getTime() + input.windowMs) },
          update: { count: 1, windowStart: input.now, expiresAt: new Date(input.now.getTime() + input.windowMs) },
        });
        return { allowed: true, retryAfterMs: 0 };
      }
      const retryAfterMs = Math.max(0, existing.expiresAt.getTime() - input.now.getTime());
      if (existing.count >= input.limit) return { allowed: false, retryAfterMs };
      await transaction.rateLimitBucket.update({ where: { key }, data: { count: { increment: 1 } } });
      return { allowed: true, retryAfterMs: 0 };
    });
  }
}
