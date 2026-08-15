import { describe, expect, it } from "vitest";
import { completedAttemptWhere } from "./progress-policy";

describe("completedAttemptWhere", () => {
  it("excludes in-progress and expired attempts from scored history", () => {
    expect(completedAttemptWhere("learner-1")).toEqual({
      userId: "learner-1",
      status: "completed",
    });
  });
});
