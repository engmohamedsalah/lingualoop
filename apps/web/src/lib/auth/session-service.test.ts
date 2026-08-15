import { describe, expect, it, vi } from "vitest";
import { createAuthSession, hashOpaqueToken, resolveAuthSession, revokeAllUserSessions, revokeSession, rotateSessionMembership } from "./session-service";

const now = new Date("2026-08-15T12:00:00.000Z");

function repository() {
  return {
    create: vi.fn().mockResolvedValue({ id: "session-1" }),
    findByTokenHash: vi.fn(),
    findActiveMembership: vi.fn().mockResolvedValue(true),
    touch: vi.fn().mockResolvedValue(undefined),
    revokeByHash: vi.fn().mockResolvedValue(1),
    revokeAllForUser: vi.fn().mockResolvedValue(2),
    rotate: vi.fn().mockResolvedValue({ id: "session-2" }),
  };
}

describe("opaque auth sessions", () => {
  it("stores only a hash of the cookie token", async () => {
    const db = repository();
    const result = await createAuthSession(db, { userId: "u1", activeMembershipId: "m1", now, userAgent: "Browser", ipHash: "ip" });
    expect(result.cookieToken).toMatch(/^[a-f0-9]{64}$/);
    expect(db.create).toHaveBeenCalledWith(expect.objectContaining({ tokenHash: hashOpaqueToken(result.cookieToken), userId: "u1" }));
    expect(db.create).not.toHaveBeenCalledWith(expect.objectContaining({ tokenHash: result.cookieToken }));
  });

  it("rejects invalid, expired, and revoked sessions", async () => {
    const db = repository();
    await expect(resolveAuthSession(db, { cookieToken: "garbage", now })).resolves.toBeNull();
    db.findByTokenHash.mockResolvedValue({ id: "s1", userId: "u1", activeMembershipId: null, expiresAt: new Date(now.getTime() - 1), revokedAt: null, lastSeenAt: now });
    await expect(resolveAuthSession(db, { cookieToken: "a".repeat(64), now })).resolves.toBeNull();
    db.findByTokenHash.mockResolvedValue({ id: "s1", userId: "u1", activeMembershipId: null, expiresAt: new Date(now.getTime() + 1_000), revokedAt: now, lastSeenAt: now });
    await expect(resolveAuthSession(db, { cookieToken: "a".repeat(64), now })).resolves.toBeNull();
  });

  it("validates active membership ownership and throttles last-seen writes", async () => {
    const db = repository();
    db.findByTokenHash.mockResolvedValue({ id: "s1", userId: "u1", activeMembershipId: "m1", expiresAt: new Date(now.getTime() + 1_000), revokedAt: null, lastSeenAt: new Date(now.getTime() - 10 * 60_000) });
    await expect(resolveAuthSession(db, { cookieToken: "a".repeat(64), now })).resolves.toMatchObject({ sessionId: "s1", activeMembershipId: "m1" });
    expect(db.findActiveMembership).toHaveBeenCalledWith({ userId: "u1", membershipId: "m1" });
    expect(db.touch).toHaveBeenCalledWith({ sessionId: "s1", now });
    db.findActiveMembership.mockResolvedValue(false);
    await expect(resolveAuthSession(db, { cookieToken: "a".repeat(64), now })).resolves.toBeNull();
  });

  it("rotates active membership tokens and revokes one or all sessions", async () => {
    const db = repository();
    const rotated = await rotateSessionMembership(db, { cookieToken: "a".repeat(64), userId: "u1", membershipId: "m2", now });
    expect(rotated?.cookieToken).toMatch(/^[a-f0-9]{64}$/);
    expect(db.rotate).toHaveBeenCalledWith(expect.objectContaining({ oldTokenHash: hashOpaqueToken("a".repeat(64)), activeMembershipId: "m2" }));
    await expect(revokeSession(db, { cookieToken: "a".repeat(64), userId: "u1", now })).resolves.toEqual({ ok: true });
    await expect(revokeAllUserSessions(db, { userId: "u1", now })).resolves.toEqual({ count: 2 });
  });
});
