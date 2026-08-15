export interface RateLimiter {
  consume(input: { key: string; limit: number; windowMs: number; now: Date }): Promise<{ allowed: boolean; retryAfterMs: number }>;
}

export class InMemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, { count: number; expiresAt: number }>();

  async consume(input: { key: string; limit: number; windowMs: number; now: Date }): Promise<{ allowed: boolean; retryAfterMs: number }> {
    const existing = this.buckets.get(input.key);
    if (!existing || existing.expiresAt <= input.now.getTime()) {
      this.buckets.set(input.key, { count: 1, expiresAt: input.now.getTime() + input.windowMs });
      return { allowed: true, retryAfterMs: 0 };
    }
    const retryAfterMs = Math.max(0, existing.expiresAt - input.now.getTime());
    if (existing.count >= input.limit) return { allowed: false, retryAfterMs };
    existing.count += 1;
    return { allowed: true, retryAfterMs: 0 };
  }
}
