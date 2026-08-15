import { describe, expect, it, vi } from "vitest";
import { consumeAccountToken, hashAccountToken, issueAccountToken } from "./account-token-service";

const now = new Date("2026-08-15T12:00:00.000Z");

function repository() {
  return {
    invalidate: vi.fn().mockResolvedValue(undefined),
    create: vi.fn().mockResolvedValue({ id: "token-1" }),
    consume: vi.fn(),
  };
}

describe("account token service", () => {
  it("stores only a one-use token hash and invalidates older purpose tokens", async () => {
    const db = repository();
    const result = await issueAccountToken(db, { userId: "u1", purpose: "reset_password", now });
    expect(result.token).toMatch(/^[a-f0-9]{64}$/);
    expect(db.invalidate).toHaveBeenCalledWith({ userId: "u1", purpose: "reset_password", now });
    expect(db.create).toHaveBeenCalledWith(expect.objectContaining({ tokenHash: hashAccountToken(result.token), userId: "u1", purpose: "reset_password" }));
  });

  it("delegates expiry, purpose, replay, and compare-and-set to one atomic consume", async () => {
    const db = repository();
    db.consume.mockResolvedValueOnce({ userId: "u1" }).mockResolvedValueOnce(null);
    await expect(consumeAccountToken(db, { token: "a".repeat(64), purpose: "verify_email", now })).resolves.toEqual({ ok: true, userId: "u1" });
    await expect(consumeAccountToken(db, { token: "a".repeat(64), purpose: "verify_email", now })).resolves.toEqual({ ok: false });
    expect(db.consume).toHaveBeenCalledWith({ tokenHash: hashAccountToken("a".repeat(64)), purpose: "verify_email", now });
    await expect(consumeAccountToken(db, { token: "bad", purpose: "verify_email", now })).resolves.toEqual({ ok: false });
  });
});
