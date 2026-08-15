import { describe, expect, it } from "vitest";
import { buildStudyPlan } from "./service";

describe("buildStudyPlan", () => {
  it("prioritizes overdue reviews, then due reviews and assigned work", () => {
    const now = new Date("2026-08-15T12:00:00.000Z");
    const plan = buildStudyPlan({
      now,
      cards: [
        { id: "future", dueAt: new Date("2026-08-16T12:00:00.000Z") },
        { id: "overdue", dueAt: new Date("2026-08-13T12:00:00.000Z") },
        { id: "due", dueAt: new Date("2026-08-15T10:00:00.000Z") },
      ],
      lessonCount: 2,
      testCount: 1,
    });
    expect(plan).toMatchObject({ overdueCount: 1, dueCount: 2, upcomingCount: 1 });
    expect(plan.actions.map((action) => action.href)).toEqual(["/app/review", "/app/lessons", "/app/tests/history"]);
  });
});
