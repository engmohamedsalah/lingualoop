import { describe, expect, it } from "vitest";
import { newSessionPayload, signToken, verifyToken } from "./session-token";

process.env.SESSION_SECRET = "test-secret-for-vitest-0123456789";

describe("session-token", () => {
  it("round-trips a valid payload", async () => {
    const token = await signToken(newSessionPayload("user-1"));
    const payload = await verifyToken(token);
    expect(payload?.uid).toBe("user-1");
    expect(payload?.exp).toBeGreaterThan(Date.now());
  });

  it("rejects an expired payload", async () => {
    const token = await signToken({ uid: "user-1", exp: Date.now() - 1000 });
    expect(await verifyToken(token)).toBeNull();
  });

  it("rejects a tampered token", async () => {
    const token = await signToken(newSessionPayload("user-1"));
    const tampered = token.slice(0, -2) + (token.endsWith("ab") ? "zz" : "ab");
    expect(await verifyToken(tampered)).toBeNull();
  });

  it("rejects garbage", async () => {
    expect(await verifyToken("not-a-token")).toBeNull();
    expect(await verifyToken("a.b")).toBeNull();
  });
});
