import { describe, expect, it } from "vitest";
import { PUBLIC_REGISTRATION_ROLE, parsePublicRegistration, safeInternalReturnPath } from "./registration";

describe("parsePublicRegistration", () => {
  it("ignores forged public role input", () => {
    const data = new FormData();
    data.set("name", "New User");
    data.set("email", "new@example.com");
    data.set("password", "password123");
    data.set("role", "teacher");

    expect(parsePublicRegistration(data)).toEqual({
      name: "New User",
      email: "new@example.com",
      password: "password123",
    });
    expect(PUBLIC_REGISTRATION_ROLE).toBe("learner");
  });
});

describe("safeInternalReturnPath", () => {
  it("keeps an internal invitation return path", () => {
    expect(safeInternalReturnPath("/invite/Raw_Token-1")).toBe("/invite/Raw_Token-1");
  });

  it.each([
    "https://evil.example/invite/token",
    "//evil.example/invite/token",
    "/\\evil.example/invite/token",
    "invite/token",
    "/login?next=https://evil.example",
  ])("rejects unsafe return path %s", (value) => {
    expect(safeInternalReturnPath(value)).toBeNull();
  });
});
