import { describe, expect, it } from "vitest";
import { DEVELOPMENT_SECRET, resolveSessionSecret } from "./session-secret";

describe("resolveSessionSecret", () => {
  it("rejects a missing production secret", () => {
    expect(() => resolveSessionSecret({ NODE_ENV: "production" })).toThrow(/SESSION_SECRET/);
  });

  it("rejects a short production secret", () => {
    expect(() =>
      resolveSessionSecret({ NODE_ENV: "production", SESSION_SECRET: "too-short" }),
    ).toThrow(/32/);
  });

  it("allows the deterministic fallback only outside production", () => {
    expect(resolveSessionSecret({ NODE_ENV: "test" })).toBe(DEVELOPMENT_SECRET);
  });
});
