import { describe, expect, it } from "vitest";
import { newSessionClaims, signToken, verifyToken } from "./session-token";

process.env.SESSION_SECRET = "test-secret-for-vitest-0123456789";

describe("session-token", () => {
  it("round-trips versioned claims with an explicit active membership", async () => {
    const token = await signToken(newSessionClaims("user-1", "membership-1"));
    const payload = await verifyToken(token);
    expect(payload).toMatchObject({ version: 2, userId: "user-1", membershipId: "membership-1" });
    expect(payload && "expiresAt" in payload ? payload.expiresAt : 0).toBeGreaterThan(Date.now());
  });

  it("round-trips versioned claims with no selected class membership", async () => {
    const token = await signToken(newSessionClaims("user-1", null));
    await expect(verifyToken(token)).resolves.toMatchObject({ version: 2, membershipId: null });
  });

  it("accepts a valid legacy payload during migration", async () => {
    const token = await signToken({ uid: "legacy-user", exp: Date.now() + 60_000 });
    await expect(verifyToken(token)).resolves.toEqual(expect.objectContaining({ uid: "legacy-user" }));
  });

  it("rejects expired versioned claims", async () => {
    const token = await signToken({ version: 2, userId: "user-1", membershipId: null, expiresAt: Date.now() - 1000 });
    expect(await verifyToken(token)).toBeNull();
  });

  it("rejects a tampered token", async () => {
    const token = await signToken(newSessionClaims("user-1", null));
    const tampered = token.slice(0, -2) + (token.endsWith("ab") ? "zz" : "ab");
    expect(await verifyToken(tampered)).toBeNull();
  });

  it("rejects garbage", async () => {
    expect(await verifyToken("not-a-token")).toBeNull();
    expect(await verifyToken("a.b")).toBeNull();
  });
});
