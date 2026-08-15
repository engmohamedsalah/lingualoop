import type { Skill } from "@lingualoop/types";

export interface ProgressLevel {
  level: string | null;
  provenance: "teacher" | "placement" | "none";
}

export interface DerivedLearnerProgress {
  xp: number;
  streakDays: number;
  completedTests: number;
  completedLessons: number;
  practiceAttempts: number;
  dueCards: number;
  averageTestPercent: number | null;
  levels: Record<Skill, ProgressLevel>;
  activity: Array<{ day: string; count: number }>;
}

interface ProgressInput {
  now: Date;
  timezone: string;
  practiceAttempts: Array<{ createdAt: Date }>;
  testAttempts: Array<{ status: string; completedAt: Date | null; score: number; maxScore: number }>;
  lessonDeliveries: Array<{ status: string; completedAt: Date | null }>;
  dueCards: number;
  teacherLevels: Partial<Record<Skill, string>>;
  placementLevels: Partial<Record<Skill, string>>;
}

const skills: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

function dayIndex(date: Date, timezone: string): number {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / 86_400_000;
  } catch {
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000;
  }
}

function indexLabel(index: number): string {
  return new Date(index * 86_400_000).toISOString().slice(0, 10);
}

export function buildLearnerProgress(input: ProgressInput): DerivedLearnerProgress {
  const completedTests = input.testAttempts.filter((attempt) => attempt.status === "completed" && attempt.completedAt);
  const completedLessons = input.lessonDeliveries.filter((delivery) => delivery.status === "completed" && delivery.completedAt);
  const practiceAttempts = input.practiceAttempts.length;
  const activityDates = [
    ...input.practiceAttempts.map((attempt) => attempt.createdAt),
    ...completedTests.flatMap((attempt) => attempt.completedAt ? [attempt.completedAt] : []),
    ...completedLessons.flatMap((delivery) => delivery.completedAt ? [delivery.completedAt] : []),
  ];
  const activityCounts = new Map<number, number>();
  for (const date of activityDates) {
    const index = dayIndex(date, input.timezone);
    activityCounts.set(index, (activityCounts.get(index) ?? 0) + 1);
  }
  const today = dayIndex(input.now, input.timezone);
  let cursor = activityCounts.has(today) ? today : today - 1;
  let streakDays = 0;
  while (activityCounts.has(cursor)) {
    streakDays += 1;
    cursor -= 1;
  }
  const scorableTests = completedTests.filter((attempt) => attempt.maxScore > 0);
  const averageTestPercent = scorableTests.length
    ? Math.round(scorableTests.reduce((sum, attempt) => sum + (attempt.score / attempt.maxScore) * 100, 0) / scorableTests.length)
    : null;
  const levels = Object.fromEntries(skills.map((skill) => {
    if (input.teacherLevels[skill]) return [skill, { level: input.teacherLevels[skill]!, provenance: "teacher" as const }];
    if (input.placementLevels[skill]) return [skill, { level: input.placementLevels[skill]!, provenance: "placement" as const }];
    return [skill, { level: null, provenance: "none" as const }];
  })) as Record<Skill, ProgressLevel>;
  const activity = Array.from({ length: 7 }, (_, offset) => {
    const index = today - (6 - offset);
    return { day: indexLabel(index), count: activityCounts.get(index) ?? 0 };
  });

  return {
    xp: practiceAttempts * 10 + completedTests.length * 100 + completedLessons.length * 50,
    streakDays,
    completedTests: completedTests.length,
    completedLessons: completedLessons.length,
    practiceAttempts,
    dueCards: input.dueCards,
    averageTestPercent,
    levels,
    activity,
  };
}

export function celebrationThresholdForXp(xp: number): number | null {
  const thresholds = [100, 500, 1_000, 2_500, 5_000];
  return thresholds.filter((threshold) => threshold <= xp).at(-1) ?? null;
}
