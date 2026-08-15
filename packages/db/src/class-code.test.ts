import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

describe("class code helpers", () => {
  it("normalizes case, spaces, and hyphens before hashing", async () => {
    const db = await import("./index");
    expect(db.normalizeClassCode).toBeTypeOf("function");
    expect(db.hashClassCode).toBeTypeOf("function");

    const pepper = "test-pepper-0123456789-0123456789";
    const expected = createHmac("sha256", pepper).update("MORNING24").digest("hex");
    expect(db.hashClassCode(" morning-24 ", pepper)).toBe(expected);
  });

  it("hashes opaque invitation tokens without case normalization", async () => {
    const db = await import("./index");
    expect(db.hashClassInviteToken).toBeTypeOf("function");

    const pepper = "test-pepper-0123456789-0123456789";
    expect(db.hashClassInviteToken("Ab-c_12", pepper)).toBe(
      createHmac("sha256", pepper).update("Ab-c_12").digest("hex"),
    );
    expect(db.hashClassInviteToken("Ab-c_12", pepper)).not.toBe(db.hashClassInviteToken("AB-C_12", pepper));
  });

  it("fails closed without a strong production pepper", async () => {
    const db = await import("./index");
    expect(db.resolveClassCodePepper).toBeTypeOf("function");

    expect(() => db.resolveClassCodePepper({ NODE_ENV: "production" })).toThrow(/CLASS_CODE_PEPPER/);
    expect(() =>
      db.resolveClassCodePepper({ NODE_ENV: "production", CLASS_CODE_PEPPER: "too-short" }),
    ).toThrow(/32/);
  });

  it("uses an explicit stable value outside production", async () => {
    const db = await import("./index");
    expect(db.resolveClassCodePepper).toBeTypeOf("function");

    expect(db.resolveClassCodePepper({ NODE_ENV: "test" })).toBe(
      "development-class-code-pepper-0123456789abcdef",
    );
  });
});
