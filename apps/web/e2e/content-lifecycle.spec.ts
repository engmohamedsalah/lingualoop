import { expect, test, type TestInfo } from "@playwright/test";
import { prisma } from "@lingualoop/db";
import { expectSignedInDestination, signIn } from "./helpers";

function uniqueValue(label: string, testInfo: TestInfo): string {
  return `${label}-${testInfo.workerIndex}-${testInfo.repeatEachIndex}-${Date.now()}`;
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("teacher drafts, publishes, assigns, and learner completes a sealed lesson", async ({ page }, testInfo) => {
  const identity = uniqueValue("lesson-lifecycle", testInfo);
  const title = `Lesson ${identity}`;
  let lessonId: string | null = null;

  try {
    await signIn(page, "nancy@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto("/teach/lessons/new");
    await page.getByPlaceholder(/The Cashless Future/i).fill(title);
    await page.getByPlaceholder(/Shown on the student's lesson card/i).fill("A versioned browser journey.");
    await page.getByPlaceholder(/What students will be able to do/i).fill("Complete a versioned lesson.");
    await page.getByPlaceholder("e.g. cashless").fill("versioned");
    await page.getByPlaceholder("short definition").fill("stored as an immutable version");
    await page.getByRole("button", { name: /Add vocabulary item/i }).click();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("status").or(page.getByText(/Draft saved/i))).toContainText(/Draft saved/i);

    const lesson = await prisma.lesson.findFirstOrThrow({ where: { title } });
    lessonId = lesson.id;
    await expect(prisma.lessonVersion.count({ where: { lessonId, status: "draft" } })).resolves.toBe(1);

    await page.goto(`/teach/lessons/${lessonId}`);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await page.getByRole("link", { name: "Edit lesson draft" }).click();
    await page.getByRole("button", { name: "Duplicate item 1" }).click();
    await page.getByRole("button", { name: "Move item 2 up" }).click();
    await page.getByRole("button", { name: "Publish lesson" }).click();
    await expect(page.getByText(/Lesson version published/i)).toBeVisible();

    await page.goto(`/teach/lessons/${lessonId}`);
    await page.getByRole("link", { name: "Assign", exact: true }).click();
    await expect(page.getByLabel("Published content")).toContainText(title);
    await page.getByRole("button", { name: "Create assignment" }).click();
    await expect(page.getByRole("status")).toContainText(/Assigned to/i);

    const assignment = await prisma.lessonAssignment.findFirstOrThrow({
      where: { lessonId },
      include: { lessonVersion: true, deliveries: true },
    });
    expect(assignment.lessonVersion?.status).toBe("published");
    expect(assignment.deliveries.length).toBeGreaterThan(0);

    await page.context().clearCookies();
    await signIn(page, "ahmed@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto(`/app/lessons/${lessonId}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("button", { name: "Mark lesson complete" }).click();
    await expect(page.getByRole("status")).toContainText(/marked complete/i);
    await expect(prisma.lessonDelivery.findFirst({
      where: { assignmentId: assignment.id, learner: { email: "ahmed@lingualoop.dev" } },
    })).resolves.toMatchObject({ status: "completed" });
  } finally {
    if (lessonId) {
      await prisma.notification.deleteMany({ where: { payload: { contains: lessonId } } });
      await prisma.lesson.deleteMany({ where: { id: lessonId } });
    }
  }
});

test("teacher edits a published test as a new immutable version", async ({ page }, testInfo) => {
  const identity = uniqueValue("test-version", testInfo);
  const title = `Test ${identity}`;
  let testId: string | null = null;

  try {
    await signIn(page, "nancy@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto("/teach/tests/new");
    await page.getByPlaceholder(/Vocabulary Quiz/i).fill(title);
    await page.getByPlaceholder("Question text…").fill("Choose the immutable answer");
    await page.getByPlaceholder("Option 1").fill("Mutable");
    await page.getByPlaceholder("Option 2").fill("Immutable");
    await page.locator('input[type="radio"]').nth(1).check();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText(/Draft saved/i)).toBeVisible();

    const created = await prisma.test.findFirstOrThrow({ where: { title } });
    testId = created.id;
    await page.goto(`/teach/tests/${testId}`);
    await page.getByRole("link", { name: "Edit test draft" }).click();
    await page.getByRole("button", { name: "Duplicate question 1" }).click();
    await page.getByRole("button", { name: "Move question 2 up" }).click();
    await page.getByRole("button", { name: "Publish test" }).click();
    await expect(page.getByText(/Test version published/i)).toBeVisible();

    const versionOne = await prisma.testVersion.findFirstOrThrow({ where: { testId, status: "published" } });
    await page.goto(`/teach/tests/${testId}`);
    await page.getByRole("button", { name: "Edit test" }).click();
    await expect(page).toHaveURL(new RegExp(`/teach/tests/${testId}/edit$`));
    await page.getByPlaceholder(/Read each question carefully/i).fill("Updated instructions without changing version one.");
    await page.getByRole("button", { name: "Publish new version" }).click();
    await expect(page.getByText(/Test version published/i)).toBeVisible();

    const versions = await prisma.testVersion.findMany({ where: { testId }, orderBy: { versionNumber: "asc" } });
    expect(versions).toHaveLength(2);
    expect(versions[0]).toMatchObject({ id: versionOne.id, versionNumber: 1, instructions: "" });
    expect(versions[1]).toMatchObject({ versionNumber: 2, instructions: "Updated instructions without changing version one." });
  } finally {
    if (testId) await prisma.test.deleteMany({ where: { id: testId } });
  }
});
