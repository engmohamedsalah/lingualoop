import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { prisma } from "@lingualoop/db";
import { hash } from "bcryptjs";

interface AssessmentFixture {
  identity: string;
  userId: string;
  email: string;
  testId: string;
  assignmentId: string;
  objectiveQuestionId: string;
  manualQuestionId: string | null;
}

function uniqueValue(label: string, testInfo: TestInfo): string {
  return `${label}-${testInfo.workerIndex}-${testInfo.repeatEachIndex}-${Date.now()}`;
}

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 15_000 });
}

async function createAssessmentFixture(
  testInfo: TestInfo,
  label: string,
  options: { includeManual: boolean },
): Promise<AssessmentFixture> {
  const identity = uniqueValue(label, testInfo);
  const email = `${identity}@example.com`;
  const teacher = await prisma.user.findUniqueOrThrow({ where: { email: "nancy@lingualoop.dev" } });
  const teacherMembership = await prisma.membership.findFirstOrThrow({
    where: { userId: teacher.id, role: "teacher" },
    include: { classGroup: true },
  });
  const learner = await prisma.user.create({
    data: {
      email,
      name: `Fixture Learner ${identity}`,
      passwordHash: await hash("password123", 10),
      role: "learner",
      emailVerifiedAt: new Date(),
      preference: { create: { onboardingStep: 3, onboardingCompletedAt: new Date() } },
      memberships: {
        create: { classGroupId: teacherMembership.classGroupId, role: "learner" },
      },
    },
  });
  const testId = `${identity}-test`;
  const assignmentId = `${identity}-assignment`;
  const objectiveQuestionId = `${identity}-objective`;
  const manualQuestionId = options.includeManual ? `${identity}-manual` : null;
  const questions = [
    {
      id: objectiveQuestionId,
      type: "mcq",
      prompt: `Choose the card option for ${identity}.`,
      options: JSON.stringify(["Cash", "Card"]),
      answer: "Card",
      skill: "Reading",
      sortOrder: 0,
    },
    ...(manualQuestionId
      ? [
          {
            id: manualQuestionId,
            type: "writing",
            prompt: `Explain your choice for ${identity}.`,
            options: "[]",
            answer: "Teacher rubric",
            skill: "Writing",
            sortOrder: 1,
          },
        ]
      : []),
  ];

  await prisma.test.create({
    data: {
      id: testId,
      orgId: teacherMembership.classGroup.orgId,
      authorId: teacher.id,
      title: `Assessment ${identity}`,
      instructions: "Complete this fixture assessment.",
      timeLimitMin: 5,
      status: "published",
      questions: { create: questions },
    },
  });
  await prisma.testAssignment.create({
    data: {
      id: assignmentId,
      testId,
      classGroupId: teacherMembership.classGroupId,
      learnerId: learner.id,
      attemptsAllowed: 1,
    },
  });

  return {
    identity,
    userId: learner.id,
    email,
    testId,
    assignmentId,
    objectiveQuestionId,
    manualQuestionId,
  };
}

async function cleanupAssessmentFixture(fixture: AssessmentFixture): Promise<void> {
  await prisma.testAttempt.deleteMany({ where: { assignmentId: fixture.assignmentId } });
  await prisma.testAssignment.deleteMany({ where: { id: fixture.assignmentId } });
  await prisma.test.deleteMany({ where: { id: fixture.testId } });
  await prisma.user.deleteMany({ where: { id: fixture.userId } });
}

async function waitForAttempt(fixture: AssessmentFixture): Promise<string> {
  let attemptId: string | null = null;
  await expect
    .poll(async () => {
      const attempt = await prisma.testAttempt.findFirst({
        where: { assignmentId: fixture.assignmentId, userId: fixture.userId },
        orderBy: { attemptNumber: "desc" },
      });
      attemptId = attempt?.id ?? null;
      return attemptId;
    })
    .not.toBeNull();
  return attemptId!;
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("a learner-targeted assignment is visible only to its recipient", async ({ page }, testInfo) => {
  const fixture = await createAssessmentFixture(testInfo, "targeted-assignment", { includeManual: false });

  try {
    await login(page, fixture.email);
    await expect(page.getByText(`Assessment ${fixture.identity}`, { exact: true })).toBeVisible();
    await page.goto(`/app/tests/${fixture.testId}`);
    await expect(page.getByRole("heading", { name: `Assessment ${fixture.identity}` })).toBeVisible();

    await page.context().clearCookies();
    await login(page, "ahmed@lingualoop.dev");
    await expect(page.getByText(`Assessment ${fixture.identity}`)).toHaveCount(0);
    await page.goto(`/app/tests/${fixture.testId}`);
    await expect(page.getByText("404", { exact: true })).toBeVisible();
    await expect(page.getByText("This page could not be found.", { exact: true })).toBeVisible();
    await expect(page.getByText(`Assessment ${fixture.identity}`)).toHaveCount(0);
  } finally {
    await cleanupAssessmentFixture(fixture);
  }
});

test("submission persists objective and manual answers on the bound assignment", async ({ page }, testInfo) => {
  const fixture = await createAssessmentFixture(testInfo, "manual-persistence", { includeManual: true });

  try {
    await login(page, fixture.email);
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto(`/app/tests/${fixture.testId}`);
    const cardOption = page.getByRole("radio", { name: /Card/i });
    await expect(cardOption).toBeEnabled();
    await page.getByText("Card", { exact: true }).click();
    await expect(cardOption).toBeChecked();
    await page.getByRole("button", { name: /Next/i }).click();
    await page.getByPlaceholder(/Type your answer/i).fill("Cards are convenient.");
    await page.getByRole("button", { name: /Submit test/i }).click();
    await page.getByRole("dialog", { name: "Submit test?" }).getByRole("button", { name: "Submit test" }).click();
    await expect(page.getByText("Test complete!")).toBeVisible({ timeout: 15_000 });

    const attempt = await prisma.testAttempt.findFirstOrThrow({
      where: { assignmentId: fixture.assignmentId, userId: fixture.userId },
    });
    expect(attempt.assignmentId).toBe(fixture.assignmentId);
    expect(JSON.parse(attempt.answers)).toEqual([
      { questionId: fixture.objectiveQuestionId, answer: "1" },
      { questionId: fixture.manualQuestionId, answer: "Cards are convenient." },
    ]);
    expect(attempt).toMatchObject({
      manualCount: 1,
      gradingStatus: "pending_manual",
      status: "completed",
      score: 1,
      maxScore: 1,
    });
  } finally {
    await cleanupAssessmentFixture(fixture);
  }
});

test("a server-expired attempt saves answers without creating progress", async ({ page }, testInfo) => {
  const fixture = await createAssessmentFixture(testInfo, "expired-attempt", { includeManual: false });

  try {
    await login(page, fixture.email);
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto(`/app/tests/${fixture.testId}`);
    const cardOption = page.getByRole("radio", { name: /Card/i });
    await expect(cardOption).toBeEnabled();
    const attemptId = await waitForAttempt(fixture);
    await prisma.testAttempt.update({
      where: { id: attemptId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    await page.getByText("Card", { exact: true }).click();
    await expect(cardOption).toBeChecked();
    await page.getByRole("button", { name: /Submit test/i }).click();
    await page.getByRole("dialog", { name: "Submit test?" }).getByRole("button", { name: "Submit test" }).click();
    await expect(page.getByRole("heading", { name: "Time expired" })).toBeVisible({ timeout: 15_000 });

    const attempt = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(JSON.parse(attempt.answers)).toEqual([
      { questionId: fixture.objectiveQuestionId, answer: "1" },
    ]);
    expect(attempt).toMatchObject({
      status: "expired",
      gradingStatus: "not_graded",
      score: 0,
      maxScore: 0,
    });
    await expect(prisma.progressSnapshot.count({ where: { userId: fixture.userId } })).resolves.toBe(0);
  } finally {
    await cleanupAssessmentFixture(fixture);
  }
});
