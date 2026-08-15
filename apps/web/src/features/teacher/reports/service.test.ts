import { describe, expect, it } from "vitest";
import { buildClassReport, deriveRiskEvidence, exportClassReportCsv } from "./service";

describe("teacher reports", () => {
  it("derives completion and activity from completed evidence only", () => {
    const report = buildClassReport({
      learners: [{ id: "u1", name: "Amina" }, { id: "u2", name: "Omar" }],
      lessonDeliveries: [{ learnerId: "u1", status: "completed", dueDate: null }, { learnerId: "u2", status: "assigned", dueDate: new Date("2026-08-10") }],
      testAttempts: [
        { userId: "u1", status: "completed", score: 8, maxScore: 10, completedAt: new Date("2026-08-14") },
        { userId: "u2", status: "expired", score: 2, maxScore: 10, completedAt: new Date("2026-08-13") },
      ],
      practiceEvents: [{ userId: "u1", occurredAt: new Date("2026-08-15") }],
      now: new Date("2026-08-15T12:00:00.000Z"),
    });
    expect(report).toMatchObject({ activeLearners: 2, lessonCompletionPercent: 50, completedTests: 1, practiceEvents: 1 });
    expect(report.learners.find((row) => row.learnerId === "u2")?.risk).toEqual(expect.arrayContaining([expect.objectContaining({ code: "overdue_assignments" })]));
  });

  it("requires enough evidence for accuracy risk and escapes CSV formulas", () => {
    expect(deriveRiskEvidence({ overdueAssignments: 0, recentActivity: 2, priorActivity: 2, completedTests: 1, recentAccuracy: 10 })).toEqual([]);
    expect(deriveRiskEvidence({ overdueAssignments: 0, recentActivity: 2, priorActivity: 2, completedTests: 2, recentAccuracy: 40 })).toEqual([expect.objectContaining({ code: "low_recent_accuracy" })]);
    const csv = exportClassReportCsv([{ learnerId: "u1", name: "=cmd", completedLessons: 1, completedTests: 2, practiceEvents: 3, recentAccuracy: 75, risk: [] }]);
    expect(csv).toContain("'=cmd");
  });

  it("uses only the latest seven-day test evidence for recent accuracy", () => {
    const report = buildClassReport({
      learners: [{ id: "u1", name: "Amina" }],
      lessonDeliveries: [],
      testAttempts: [
        { userId: "u1", status: "completed", score: 10, maxScore: 10, completedAt: new Date("2026-08-01") },
        { userId: "u1", status: "completed", score: 10, maxScore: 10, completedAt: new Date("2026-08-02") },
        { userId: "u1", status: "completed", score: 2, maxScore: 10, completedAt: new Date("2026-08-12") },
        { userId: "u1", status: "completed", score: 2, maxScore: 10, completedAt: new Date("2026-08-14") },
      ],
      practiceEvents: [],
      now: new Date("2026-08-15T12:00:00.000Z"),
    });
    expect(report.learners[0]).toMatchObject({
      completedTests: 4,
      recentAccuracy: 20,
      risk: [expect.objectContaining({ code: "low_recent_accuracy", detail: "20% across 2 completed tests." })],
    });
  });
});
