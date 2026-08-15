import type { RiskEvidence } from "@lingualoop/types";

export interface LearnerReportRow {
  learnerId: string;
  name: string;
  completedLessons: number;
  completedTests: number;
  practiceEvents: number;
  recentAccuracy: number | null;
  risk: RiskEvidence[];
}

export function deriveRiskEvidence(input: { overdueAssignments: number; recentActivity: number; priorActivity: number; completedTests: number; recentAccuracy: number | null }): RiskEvidence[] {
  const result: RiskEvidence[] = [];
  if (input.overdueAssignments > 0) result.push({ code: "overdue_assignments", label: "Work needs attention", detail: `${input.overdueAssignments} assignment${input.overdueAssignments === 1 ? " is" : "s are"} overdue.`, sourceHref: "/teach/assignments" });
  if (input.recentActivity === 0 && input.priorActivity >= 3) result.push({ code: "declining_activity", label: "Recent activity changed", detail: `No activity in the latest 7-day window after ${input.priorActivity} events in the prior window.`, sourceHref: "/teach/reports" });
  if (input.completedTests >= 2 && input.recentAccuracy !== null && input.recentAccuracy < 50) result.push({ code: "low_recent_accuracy", label: "Recent test accuracy is below 50%", detail: `${input.recentAccuracy}% across ${input.completedTests} completed tests.`, sourceHref: "/teach/grading" });
  return result;
}

export function buildClassReport(input: {
  learners: Array<{ id: string; name: string }>;
  lessonDeliveries: Array<{ learnerId: string; status: string; dueDate: Date | null }>;
  testAttempts: Array<{ userId: string; status: string; score: number; maxScore: number; completedAt: Date | null }>;
  practiceEvents: Array<{ userId: string; occurredAt: Date }>;
  now: Date;
}) {
  const recentStart = new Date(input.now.getTime() - 7 * 86_400_000);
  const priorStart = new Date(input.now.getTime() - 14 * 86_400_000);
  const rows: LearnerReportRow[] = input.learners.map((learner) => {
    const deliveries = input.lessonDeliveries.filter((delivery) => delivery.learnerId === learner.id);
    const attempts = input.testAttempts.filter((attempt) => attempt.userId === learner.id && attempt.status === "completed" && attempt.completedAt);
    const events = input.practiceEvents.filter((event) => event.userId === learner.id);
    const recentScorable = attempts.filter((attempt) => attempt.maxScore > 0 && attempt.completedAt! >= recentStart && attempt.completedAt! <= input.now);
    const recentAccuracy = recentScorable.length ? Math.round(recentScorable.reduce((sum, attempt) => sum + attempt.score / attempt.maxScore * 100, 0) / recentScorable.length) : null;
    const recentActivity = events.filter((event) => event.occurredAt >= recentStart && event.occurredAt <= input.now).length + attempts.filter((attempt) => attempt.completedAt! >= recentStart).length;
    const priorActivity = events.filter((event) => event.occurredAt >= priorStart && event.occurredAt < recentStart).length + attempts.filter((attempt) => attempt.completedAt! >= priorStart && attempt.completedAt! < recentStart).length;
    const overdueAssignments = deliveries.filter((delivery) => delivery.status !== "completed" && delivery.status !== "cancelled" && delivery.dueDate && delivery.dueDate < input.now).length;
    return {
      learnerId: learner.id,
      name: learner.name,
      completedLessons: deliveries.filter((delivery) => delivery.status === "completed").length,
      completedTests: attempts.length,
      practiceEvents: events.length,
      recentAccuracy,
      risk: deriveRiskEvidence({ overdueAssignments, recentActivity, priorActivity, completedTests: recentScorable.length, recentAccuracy }),
    };
  });
  const completedDeliveries = input.lessonDeliveries.filter((delivery) => delivery.status === "completed").length;
  const relevantDeliveries = input.lessonDeliveries.filter((delivery) => delivery.status !== "cancelled").length;
  return {
    activeLearners: input.learners.length,
    lessonCompletionPercent: relevantDeliveries ? Math.round(completedDeliveries / relevantDeliveries * 100) : 0,
    completedTests: input.testAttempts.filter((attempt) => attempt.status === "completed" && attempt.completedAt).length,
    practiceEvents: input.practiceEvents.length,
    learners: rows,
  };
}

function csvCell(value: string | number | null): string {
  let text = value === null ? "" : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function exportClassReportCsv(rows: LearnerReportRow[]): string {
  const header = ["Learner", "Completed lessons", "Completed tests", "Practice events", "Recent accuracy", "Risk evidence"];
  return [header, ...rows.map((row) => [row.name, row.completedLessons, row.completedTests, row.practiceEvents, row.recentAccuracy, row.risk.map((risk) => risk.label).join("; ")])].map((row) => row.map(csvCell).join(",")).join("\r\n");
}
