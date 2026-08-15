import type { Prisma } from "@lingualoop/db";

export function completedAttemptWhere(userId: string): Prisma.TestAttemptWhereInput {
  return { userId, status: "completed" };
}
