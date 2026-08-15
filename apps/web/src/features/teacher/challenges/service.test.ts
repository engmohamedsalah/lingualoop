import { describe, expect, it } from "vitest";
import {
  buildChallengeProgress,
  completeChallengeWindow,
  transitionChallengeStatus,
  validateChallengeDraft,
} from "./service";

describe("challenge lifecycle", () => {
  it("allows only the documented status transitions", () => {
    expect(transitionChallengeStatus("draft", "published")).toBe(true);
    expect(transitionChallengeStatus("published", "active")).toBe(true);
    expect(transitionChallengeStatus("active", "completed")).toBe(true);
    expect(transitionChallengeStatus("draft", "completed")).toBe(false);
    expect(transitionChallengeStatus("completed", "active")).toBe(false);
    expect(transitionChallengeStatus("cancelled", "published")).toBe(false);
  });

  it("rejects invalid targets and windows", () => {
    const valid = {
      title: "Five practice sessions",
      kind: "practice_sessions" as const,
      targetValue: 5,
      startsAt: new Date("2026-08-15T10:00:00Z"),
      endsAt: new Date("2026-08-20T10:00:00Z"),
    };
    expect(validateChallengeDraft(valid)).toEqual({ ok: true });
    expect(validateChallengeDraft({ ...valid, targetValue: 0 })).toEqual({ ok: false, code: "invalid_target" });
    expect(validateChallengeDraft({ ...valid, endsAt: valid.startsAt })).toEqual({ ok: false, code: "invalid_window" });
    expect(validateChallengeDraft({ ...valid, title: " " })).toEqual({ ok: false, code: "invalid_title" });
  });

  it("advances published and active challenges from server time", () => {
    const startsAt = new Date("2026-08-15T10:00:00Z");
    const endsAt = new Date("2026-08-20T10:00:00Z");
    expect(completeChallengeWindow("published", startsAt, endsAt, new Date("2026-08-15T09:00:00Z"))).toEqual([]);
    expect(completeChallengeWindow("published", startsAt, endsAt, new Date("2026-08-16T09:00:00Z"))).toEqual(["active"]);
    expect(completeChallengeWindow("published", startsAt, endsAt, new Date("2026-08-21T09:00:00Z"))).toEqual(["active", "completed"]);
    expect(completeChallengeWindow("active", startsAt, endsAt, new Date("2026-08-21T09:00:00Z"))).toEqual(["completed"]);
  });
});

describe("challenge progress", () => {
  const challenge = {
    kind: "practice_sessions" as const,
    targetValue: 2,
    startsAt: new Date("2026-08-15T10:00:00Z"),
    endsAt: new Date("2026-08-20T10:00:00Z"),
    status: "completed" as const,
  };

  it("uses only matching evidence in the challenge window and resolves winner ties deterministically", () => {
    const rows = buildChallengeProgress({
      challenge,
      participants: [
        { learnerId: "u2", name: "Omar", leaderboardVisible: true },
        { learnerId: "u1", name: "Amina", leaderboardVisible: true },
      ],
      events: [
        { userId: "u1", kind: "practice_completed", occurredAt: new Date("2026-08-16T10:00:00Z") },
        { userId: "u1", kind: "writing_completed", occurredAt: new Date("2026-08-17T10:00:00Z") },
        { userId: "u2", kind: "practice_completed", occurredAt: new Date("2026-08-18T10:00:00Z") },
        { userId: "u2", kind: "practice_completed", occurredAt: new Date("2026-08-19T10:00:00Z") },
        { userId: "u2", kind: "practice_completed", occurredAt: new Date("2026-08-21T10:00:00Z") },
      ],
      currentUserId: null,
    });
    expect(rows.map((row) => [row.learnerId, row.progress, row.rank, row.isWinner])).toEqual([
      ["u1", 2, 1, true],
      ["u2", 2, 1, true],
    ]);
  });

  it("does not expose opted-out names to other viewers", () => {
    const [row] = buildChallengeProgress({
      challenge,
      participants: [{ learnerId: "u1", name: "Private Name", leaderboardVisible: false }],
      events: [{ userId: "u1", kind: "practice_completed", occurredAt: new Date("2026-08-16T10:00:00Z") }],
      currentUserId: null,
    });
    expect(row?.displayName).toBe("Private participant");
  });
});
