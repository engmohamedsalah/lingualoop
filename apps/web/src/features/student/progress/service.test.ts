import { describe, expect, it } from "vitest";
import { buildLearnerProgress, celebrationThresholdForXp } from "./service";

describe("learner progress derivation", () => {
  it("uses immutable completion evidence and ignores expired or in-progress tests", () => {
    const result = buildLearnerProgress({
      now: new Date("2026-08-15T12:00:00.000Z"),
      timezone: "UTC",
      practiceAttempts: [
        { createdAt: new Date("2026-08-15T08:00:00.000Z") },
        { createdAt: new Date("2026-08-14T08:00:00.000Z") },
      ],
      testAttempts: [
        { status: "completed", completedAt: new Date("2026-08-15T09:00:00.000Z"), score: 8, maxScore: 10 },
        { status: "expired", completedAt: new Date("2026-08-14T09:00:00.000Z"), score: 5, maxScore: 10 },
        { status: "in_progress", completedAt: null, score: 0, maxScore: 10 },
      ],
      lessonDeliveries: [{ status: "completed", completedAt: new Date("2026-08-13T09:00:00.000Z") }],
      dueCards: 4,
      teacherLevels: { Reading: "B2" },
      placementLevels: { Reading: "A2", Listening: "A2", Writing: "A1", Speaking: "A1" },
    });
    expect(result).toMatchObject({ practiceAttempts: 2, completedTests: 1, completedLessons: 1, dueCards: 4, xp: 170, streakDays: 3 });
    expect(result.levels.Reading).toEqual({ level: "B2", provenance: "teacher" });
    expect(result.levels.Listening).toEqual({ level: "A2", provenance: "placement" });
  });

  it("returns honest empty progress and stable celebration thresholds", () => {
    expect(buildLearnerProgress({
      now: new Date(), timezone: "UTC", practiceAttempts: [], testAttempts: [], lessonDeliveries: [], dueCards: 0, teacherLevels: {}, placementLevels: {},
    })).toMatchObject({ xp: 0, streakDays: 0, completedTests: 0, practiceAttempts: 0 });
    expect(celebrationThresholdForXp(99)).toBeNull();
    expect(celebrationThresholdForXp(670)).toBe(500);
  });
});
