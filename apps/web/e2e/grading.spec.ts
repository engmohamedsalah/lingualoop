import { expect, test, type TestInfo } from "@playwright/test";
import { hash } from "bcryptjs";
import { prisma } from "@lingualoop/db";
import { expectSignedInDestination, signIn } from "./helpers";

function uniqueValue(label: string, testInfo: TestInfo): string {
  return `${label}-${testInfo.workerIndex}-${testInfo.repeatEachIndex}-${Date.now()}`;
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("teacher grades a manual response and learner sees only released feedback", async ({ page }, testInfo) => {
  const identity = uniqueValue("grading", testInfo);
  const learnerEmail = `${identity}@example.com`;
  const learnerName = `Grading Learner ${identity}`;
  const testId = `${identity}-test`;
  const versionId = `${identity}-version`;
  const questionId = `${identity}-question`;
  const assignmentId = `${identity}-assignment`;
  const attemptId = `${identity}-attempt`;
  let learnerId: string | null = null;

  const teacher = await prisma.user.findUniqueOrThrow({ where: { email: "nancy@lingualoop.dev" } });
  const membership = await prisma.membership.findFirstOrThrow({
    where: { userId: teacher.id, role: "teacher", status: "active" },
    include: { classGroup: true },
  });

  try {
    const learner = await prisma.user.create({
      data: {
        email: learnerEmail,
        name: learnerName,
        passwordHash: await hash("password123", 10),
        role: "learner",
        memberships: { create: { classGroupId: membership.classGroupId, role: "learner", status: "active", joinedAt: new Date() } },
      },
    });
    learnerId = learner.id;
    await prisma.test.create({
      data: {
        id: testId,
        orgId: membership.classGroup.orgId,
        authorId: teacher.id,
        title: `Writing test ${identity}`,
        status: "published",
        questions: {
          create: { type: "writing", prompt: "Explain your learning goal", answer: "Legacy rubric", skill: "Writing", points: 4 },
        },
        versions: {
          create: {
            id: versionId,
            versionNumber: 1,
            status: "published",
            title: `Writing test ${identity}`,
            createdById: teacher.id,
            publishedAt: new Date(),
            questions: {
              create: {
                id: questionId,
                type: "writing",
                prompt: "Explain your learning goal",
                answer: "Private teacher rubric: clarity and detail",
                skill: "Writing",
                points: 4,
              },
            },
          },
        },
      },
    });
    await prisma.testAssignment.create({
      data: {
        id: assignmentId,
        testId,
        testVersionId: versionId,
        classGroupId: membership.classGroupId,
        learnerId: learner.id,
        deliveries: { create: { learnerId: learner.id, status: "opened", openedAt: new Date() } },
      },
    });
    await prisma.testAttempt.create({
      data: {
        id: attemptId,
        assignmentId,
        testId,
        testVersionId: versionId,
        userId: learner.id,
        attemptNumber: 1,
        answers: JSON.stringify([{ questionId, answer: "I want to speak with more confidence." }]),
        manualCount: 1,
        gradingStatus: "pending_manual",
        score: 0,
        maxScore: 0,
        perSkill: "{}",
        status: "completed",
        startedAt: new Date(),
        completedAt: new Date(),
      },
    });

    await signIn(page, "nancy@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto("/teach/grading");
    await expect(page.getByRole("link").filter({ hasText: learnerName })).toHaveAttribute("href", `/teach/grading/${attemptId}`);
    await page.goto(`/teach/grading/${attemptId}`);
    await expect(page.getByText("I want to speak with more confidence.")).toBeVisible();
    await page.getByLabel("Points").fill("3");
    await page.getByLabel("Feedback").fill("Clear goal. Add one measurable practice target.");
    await page.getByRole("button", { name: "Finalize grades" }).click();
    await expect(page.getByRole("status")).toContainText("Result finalized: 3/4");
    await expect(prisma.testAttempt.findUnique({ where: { id: attemptId } })).resolves.toMatchObject({
      gradingStatus: "graded",
      score: 3,
      maxScore: 4,
    });

    await page.context().clearCookies();
    await signIn(page, learnerEmail);
    await expectSignedInDestination(page);
    await page.goto(`/app/tests/history/${attemptId}`);
    await expect(page.getByText("Teacher score:")).toBeVisible();
    await expect(page.getByText("Clear goal. Add one measurable practice target.")).toBeVisible();
    await expect(page.getByText("Private teacher rubric: clarity and detail")).toHaveCount(0);
    await page.goto("/notifications");
    await expect(page.getByText(/Writing test.*3\/4/i)).toBeVisible();
  } finally {
    await prisma.notification.deleteMany({ where: { payload: { contains: attemptId } } });
    await prisma.test.deleteMany({ where: { id: testId } });
    if (learnerId) await prisma.user.deleteMany({ where: { id: learnerId } });
  }
});
