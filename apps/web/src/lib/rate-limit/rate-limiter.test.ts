import { describe, expect, it } from "vitest";
import { InMemoryRateLimiter } from "./rate-limiter";

describe("rate limiter contract", () => {
  it("limits a key inside a window and resets after expiry", async () => {
    const limiter = new InMemoryRateLimiter();
    const now = new Date("2026-08-15T12:00:00.000Z");
    await expect(limiter.consume({ key: "forgot:ip", limit: 2, windowMs: 60_000, now })).resolves.toMatchObject({ allowed: true });
    await expect(limiter.consume({ key: "forgot:ip", limit: 2, windowMs: 60_000, now })).resolves.toMatchObject({ allowed: true });
    await expect(limiter.consume({ key: "forgot:ip", limit: 2, windowMs: 60_000, now })).resolves.toMatchObject({ allowed: false, retryAfterMs: 60_000 });
    await expect(limiter.consume({ key: "forgot:ip", limit: 2, windowMs: 60_000, now: new Date(now.getTime() + 60_001) })).resolves.toMatchObject({ allowed: true });
  });
});
