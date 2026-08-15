import { describe, expect, it } from "vitest";
import { prisma } from "./index";
import { backfillContentVersions } from "../prisma/backfill-content-versions";

describe("content version backfill", () => {
  it("creates one version 1 per root and binds legacy assignment and attempt rows idempotently", async () => {
    const [lessonCount, testCount] = await Promise.all([prisma.lesson.count(), prisma.test.count()]);
    expect(lessonCount + testCount).toBeGreaterThan(0);

    await backfillContentVersions(prisma);
    const first = await Promise.all([
      prisma.lessonVersion.count(),
      prisma.testVersion.count(),
      prisma.lessonDelivery.count(),
      prisma.testDelivery.count(),
    ]);
    await backfillContentVersions(prisma);
    const second = await Promise.all([
      prisma.lessonVersion.count(),
      prisma.testVersion.count(),
      prisma.lessonDelivery.count(),
      prisma.testDelivery.count(),
    ]);

    expect(second).toEqual(first);
    expect(await prisma.lessonVersion.count({ where: { versionNumber: 1 } })).toBe(lessonCount);
    expect(await prisma.testVersion.count({ where: { versionNumber: 1 } })).toBe(testCount);
    expect(await prisma.lessonAssignment.count({ where: { lessonVersionId: null } })).toBe(0);
    expect(await prisma.testAssignment.count({ where: { testVersionId: null } })).toBe(0);
    expect(await prisma.testAttempt.count({ where: { testVersionId: null } })).toBe(0);
  });
});
