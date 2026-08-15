import { describe, expect, it } from "vitest";
import { buildLeaderboard } from "./service";

describe("privacy-aware leaderboard", () => {
  it("derives points, applies competition ranks, and excludes hidden/inactive learners", () => {
    const rows = buildLeaderboard({
      learners: [
        { id: "u1", name: "Amina", visible: true, status: "active" },
        { id: "u2", name: "Omar", visible: true, status: "active" },
        { id: "u3", name: "Hidden", visible: false, status: "active" },
        { id: "u4", name: "Removed", visible: true, status: "removed" },
      ],
      events: [
        { userId: "u1", kind: "practice_completed" },
        { userId: "u2", kind: "practice_completed" },
        { userId: "u3", kind: "test_completed" },
      ],
      currentUserId: null,
    });
    expect(rows.map((row) => [row.displayName, row.points, row.rank])).toEqual([["Amina", 10, 1], ["Omar", 10, 1]]);
  });

  it("shows a hidden learner only to themselves without exposing their name", () => {
    const rows = buildLeaderboard({ learners: [{ id: "u1", name: "Private Name", visible: false, status: "active" }], events: [{ userId: "u1", kind: "practice_completed" }], currentUserId: "u1" });
    expect(rows).toEqual([{ learnerId: "u1", displayName: "You (private)", points: 10, rank: 1, isCurrentUser: true }]);
  });
});
