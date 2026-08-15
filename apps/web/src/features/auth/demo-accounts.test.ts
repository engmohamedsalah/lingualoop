import { describe, expect, it } from "vitest";
import { demoAccountsForEnvironment } from "./demo-accounts";

describe("demoAccountsForEnvironment", () => {
  it("returns no credentials in production", () => {
    expect(demoAccountsForEnvironment("production")).toEqual([]);
  });

  it("returns the seeded local accounts in development", () => {
    expect(demoAccountsForEnvironment("development")).toEqual([
      { label: "System Admin", email: "admin@lingualoop.dev", password: "password123" },
      { label: "Teacher", email: "nancy@lingualoop.dev", password: "password123" },
      { label: "Student", email: "ahmed@lingualoop.dev", password: "password123" },
    ]);
  });
});
