import { prisma } from "@lingualoop/db";
import type { Skill } from "@lingualoop/types";
import { requireRole } from "@/lib/auth";
import { ProgressDashboard } from "@/features/student/progress/progress-dashboard";
import { buildLearnerProgress } from "@/features/student/progress/service";

function placementLevels(raw: string | undefined): Partial<Record<Skill, string>> {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return {};
    const record = value as Record<string, unknown>;
    return Object.fromEntries(["Reading", "Listening", "Writing", "Speaking"].flatMap((skill) => typeof record[skill] === "string" ? [[skill, record[skill]]] : []));
  } catch {
    return {};
  }
}

export default async function ProgressPage() {
  const user = await requireRole("learner");
  const now = new Date();
  const [preference, overrides, placement, practiceAttempts, testAttempts, lessonDeliveries, dueCards] = await Promise.all([
    prisma.userPreference.findUnique({ where: { userId: user.id }, select: { timezone: true } }),
    prisma.cefrOverride.findMany({ where: { userId: user.id }, select: { skill: true, level: true } }),
    prisma.placementAttempt.findFirst({ where: { userId: user.id, status: "completed" }, orderBy: { completedAt: "desc" }, select: { levelsJson: true } }),
    prisma.practiceAttempt.findMany({ where: { userId: user.id }, select: { createdAt: true } }),
    prisma.testAttempt.findMany({ where: { userId: user.id }, select: { status: true, completedAt: true, score: true, maxScore: true } }),
    prisma.lessonDelivery.findMany({ where: { learnerId: user.id }, select: { status: true, completedAt: true } }),
    prisma.reviewCard.count({ where: { userId: user.id, dueAt: { lte: now } } }),
  ]);
  const teacherLevels = Object.fromEntries(overrides.map((override) => [override.skill, override.level])) as Partial<Record<Skill, string>>;
  const progress = buildLearnerProgress({
    now,
    timezone: preference?.timezone ?? "UTC",
    practiceAttempts,
    testAttempts,
    lessonDeliveries,
    dueCards,
    teacherLevels,
    placementLevels: placementLevels(placement?.levelsJson),
  });

  return <div className="flex flex-col gap-6"><header><h1 className="text-headline-md">Progress</h1><p className="text-body-sm text-on-surface-variant">Every number comes from saved tests, completed lessons, placement, or review attempts.</p></header><ProgressDashboard progress={progress} /></div>;
}
