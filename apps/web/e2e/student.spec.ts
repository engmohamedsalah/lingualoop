import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { prisma } from "@lingualoop/db";

function uniqueValue(label: string, testInfo: TestInfo): string {
  return `${label}-${testInfo.workerIndex}-${testInfo.repeatEachIndex}-${Date.now()}`;
}

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page).toHaveURL(/\/(app|teach|admin)/, { timeout: 15_000 });
}

test.describe("Student perspective", () => {
  test("login lands on the student home with lesson, test and review queue", async ({ page }) => {
    await login(page, "ahmed@lingualoop.dev", "password123");
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole("heading", { name: /Hi, Ahmed/i })).toBeVisible();
    await expect(page.getByText("The Cashless Future").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Take test/i }).first()).toBeVisible();
    await expect(page.getByText("Review queue")).toBeVisible();
  });

  test("student can open a lesson and reach the attached test runner", async ({ page }) => {
    await login(page, "ahmed@lingualoop.dev", "password123");
    await page.goto("/app/lessons/lesson-cashless");
    await expect(page.getByRole("heading", { name: "The Cashless Future" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Take attached test/i })).toBeVisible();
    await page.goto("/app/tests/test-vocab-cashless");
    await expect(page.getByText(/Vocabulary Quiz.*The Cashless Future/)).toBeVisible();
    await expect(page.getByText("Many shops have ___ out cash.")).toBeVisible();
  });

  test("student can submit the test and see results", async ({ page }, testInfo) => {
    const identity = uniqueValue("student-submit", testInfo);
    const fixtureTestId = `${identity}-test`;
    const assignmentId = `${identity}-assignment`;
    const ahmed = await prisma.user.findUniqueOrThrow({ where: { email: "ahmed@lingualoop.dev" } });
    const membership = await prisma.membership.findFirstOrThrow({ where: { userId: ahmed.id, role: "learner" } });
    const classGroup = await prisma.classGroup.findUniqueOrThrow({ where: { id: membership.classGroupId } });
    const teacher = await prisma.user.findUniqueOrThrow({ where: { email: "nancy@lingualoop.dev" } });

    await prisma.test.create({
      data: {
        id: fixtureTestId,
        orgId: classGroup.orgId,
        authorId: teacher.id,
        title: `Student submission ${identity}`,
        instructions: "Answer both questions.",
        timeLimitMin: 5,
        status: "published",
        questions: {
          create: [
            {
              id: `${identity}-mcq`,
              type: "mcq",
              prompt: "Choose the digital payment method.",
              options: JSON.stringify(["Cash", "Card"]),
              answer: "Card",
              skill: "Reading",
              sortOrder: 0,
            },
            {
              id: `${identity}-gap`,
              type: "gapFill",
              prompt: "She pays by ___ wallet.",
              answer: "digital",
              skill: "Listening",
              sortOrder: 1,
            },
          ],
        },
      },
    });
    await prisma.testAssignment.create({
      data: {
        id: assignmentId,
        testId: fixtureTestId,
        classGroupId: membership.classGroupId,
        learnerId: ahmed.id,
        attemptsAllowed: 1,
      },
    });

    try {
      await login(page, "ahmed@lingualoop.dev", "password123");
      await page.goto(`/app/tests/${fixtureTestId}`);
      const cardOption = page.getByRole("radio", { name: /Card/i });
      await expect(cardOption).toBeEnabled();
      await page.getByText("Card", { exact: true }).click();
      await expect(cardOption).toBeChecked();
      await page.getByRole("button", { name: /Next/i }).click();
      await page.getByPlaceholder(/Type your answer/i).fill("digital");
      await page.getByRole("button", { name: /Submit test/i }).click();
      await page.getByRole("dialog", { name: "Submit test?" }).getByRole("button", { name: "Submit test" }).click();
      await expect(page.getByText(/Test complete!/i)).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("button", { name: /See my progress/i })).toBeVisible();
    } finally {
      await prisma.testAttempt.deleteMany({ where: { assignmentId } });
      await prisma.testAssignment.deleteMany({ where: { id: assignmentId } });
      await prisma.test.deleteMany({ where: { id: fixtureTestId } });
    }
  });

  test("student is blocked from the teacher area", async ({ page }) => {
    await login(page, "ahmed@lingualoop.dev", "password123");
    await page.goto("/teach");
    await expect(page).toHaveURL(/\/no-access/);
  });

  test("student settings show learner goals and privacy toggles", async ({ page }) => {
    await login(page, "ahmed@lingualoop.dev", "password123");
    await page.goto("/app/settings");
    await expect(page.getByText("Learning goals")).toBeVisible();
    await expect(page.getByLabel("Target exam")).toBeVisible();
    await expect(page.getByText("Record my speaking for AI feedback")).toBeVisible();
  });
});
