import type { Prisma, PrismaClient } from "@lingualoop/db";

export interface LearnerAssignmentAccess {
  userId: string;
  classGroupId: string;
  now: Date;
  testId?: string;
  lessonId?: string;
}

interface AssignmentCandidate {
  id: string;
  classGroupId: string;
  learnerId: string | null;
  status: string;
  dueDate: Date | null;
  availableAt?: Date | null;
  deliveries?: Array<{ learnerId: string; status: string }>;
  testId?: string;
  lessonId?: string | null;
  test: { status: string };
}

export function learnerAssignmentWhere(input: LearnerAssignmentAccess): Prisma.TestAssignmentWhereInput {
  const conditions: Prisma.TestAssignmentWhereInput[] = [
    { classGroupId: input.classGroupId },
    { status: "assigned" },
    {
      OR: [
        { deliveries: { some: { learnerId: input.userId, status: { not: "cancelled" } } } },
        { AND: [{ deliveries: { none: {} } }, { OR: [{ learnerId: null }, { learnerId: input.userId }] }] },
      ],
    },
    { OR: [{ testVersion: { status: "published" } }, { testVersionId: null, test: { status: "published" } }] },
    { OR: [{ availableAt: null }, { availableAt: { lte: input.now } }] },
    { OR: [{ dueDate: null }, { dueDate: { gte: input.now } }] },
  ];

  if (input.testId) conditions.push({ testId: input.testId });
  if (input.lessonId) conditions.push({ OR: [{ lessonId: input.lessonId }, { lessonId: null }] });

  return { AND: conditions };
}

function isAccessibleAssignment(assignment: AssignmentCandidate, input: LearnerAssignmentAccess): boolean {
  if (assignment.classGroupId !== input.classGroupId) return false;
  if (assignment.status !== "assigned" || assignment.test.status !== "published") return false;
  if (assignment.availableAt && assignment.availableAt > input.now) return false;
  if (assignment.deliveries?.length) {
    if (!assignment.deliveries.some((delivery) => delivery.learnerId === input.userId && delivery.status !== "cancelled")) return false;
  } else if (assignment.learnerId !== null && assignment.learnerId !== input.userId) return false;
  if (assignment.dueDate && assignment.dueDate < input.now) return false;
  if (input.testId && assignment.testId !== input.testId) return false;
  if (input.lessonId && assignment.lessonId !== input.lessonId && assignment.lessonId !== null) return false;
  return true;
}

export function preferAccessibleAssignment<T extends AssignmentCandidate>(
  assignments: readonly T[],
  input: LearnerAssignmentAccess,
): T | null {
  const eligible = assignments.filter((assignment) => isAccessibleAssignment(assignment, input));
  eligible.sort((left, right) => {
    const leftPriority = left.learnerId === input.userId ? 0 : 1;
    const rightPriority = right.learnerId === input.userId ? 0 : 1;
    return leftPriority - rightPriority || left.id.localeCompare(right.id);
  });
  return eligible[0] ?? null;
}

export function preferAccessibleAssignments<T extends AssignmentCandidate & { testId: string }>(
  assignments: readonly T[],
  input: LearnerAssignmentAccess,
): T[] {
  const byTest = new Map<string, T[]>();
  for (const assignment of assignments) {
    const group = byTest.get(assignment.testId) ?? [];
    group.push(assignment);
    byTest.set(assignment.testId, group);
  }

  return [...byTest.values()].flatMap((group) => {
    const preferred = preferAccessibleAssignment(group, input);
    return preferred ? [preferred] : [];
  });
}

type AssignmentRow = Prisma.TestAssignmentGetPayload<{
  include: {
    test: { include: { questions: true } };
    testVersion: { include: { questions: true } };
    deliveries: { select: { learnerId: true; status: true } };
  };
}>;

export type AccessibleAssignment = Omit<AssignmentRow, "testVersion">;

export async function findAccessibleAssignment(
  db: Pick<PrismaClient, "testAssignment">,
  input: LearnerAssignmentAccess,
): Promise<AccessibleAssignment | null> {
  const assignments = await db.testAssignment.findMany({
    where: learnerAssignmentWhere(input),
    orderBy: { id: "asc" },
    include: {
      test: { include: { questions: { orderBy: { sortOrder: "asc" } } } },
      testVersion: { include: { questions: { orderBy: { sortOrder: "asc" } } } },
      deliveries: { where: { learnerId: input.userId }, select: { learnerId: true, status: true } },
    },
  });

  const preferred = preferAccessibleAssignment(assignments, input);
  if (!preferred) return null;
  const { testVersion, ...assignment } = preferred;
  if (!testVersion) return assignment;
  return {
    ...assignment,
    test: {
      ...assignment.test,
      title: testVersion.title,
      instructions: testVersion.instructions,
      cefrLevel: testVersion.cefrLevel,
      timeLimitMin: testVersion.timeLimitMin,
      shuffle: testVersion.shuffle,
      status: testVersion.status,
      createdAt: testVersion.createdAt,
      updatedAt: testVersion.updatedAt,
      questions: testVersion.questions.map((question) => ({ ...question, testId: assignment.testId })),
    },
  };
}
