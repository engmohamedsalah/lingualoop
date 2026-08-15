import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { hashClassCode, prisma } from "@lingualoop/db";
import { hash } from "bcryptjs";
import { expectSignedInDestination, signIn } from "./helpers";

function uniqueValue(label: string, testInfo: TestInfo): string {
  return `${label}-${testInfo.workerIndex}-${testInfo.repeatEachIndex}-${Date.now()}`;
}

async function close(contexts: BrowserContext[]): Promise<void> {
  await Promise.all(contexts.map((context) => context.close()));
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("learner request is approved by the scoped teacher", async ({ browser }, testInfo) => {
  const identity = uniqueValue("join-request", testInfo);
  const learnerName = `Join Learner ${identity}`;
  const email = `${identity}@example.com`;
  const learner = await prisma.user.create({
    data: { email, name: learnerName, passwordHash: await hash("password123", 10), role: "learner" },
  });
  const classGroup = await prisma.classGroup.findFirstOrThrow({ where: { name: "Morning Cohort" } });
  const teacher = await prisma.user.findUniqueOrThrow({ where: { email: "nancy@lingualoop.dev" } });
  const rawCode = `JOIN${Date.now()}`;
  const pepper = process.env.CLASS_CODE_PEPPER;
  if (!pepper) throw new Error("CLASS_CODE_PEPPER is required for the class-membership E2E fixture.");
  const joinCode = await prisma.classJoinCode.create({
    data: {
      classGroupId: classGroup.id,
      createdById: teacher.id,
      codeHash: hashClassCode(rawCode, pepper),
      codeHint: `...${rawCode.slice(-4)}`,
    },
  });
  const contexts: BrowserContext[] = [];

  try {
    const learnerContext = await browser.newContext();
    const teacherContext = await browser.newContext();
    contexts.push(learnerContext, teacherContext);
    const learnerPage = await learnerContext.newPage();
    const teacherPage = await teacherContext.newPage();

    await signIn(learnerPage, email);
    await expectSignedInDestination(learnerPage);
    await expect(learnerPage).toHaveURL(/\/join$/);
    await learnerPage.getByLabel("Class code").fill(rawCode);
    await learnerPage.getByRole("button", { name: "Preview class" }).click();
    await expect(learnerPage.getByRole("heading", { name: "Morning Cohort" })).toBeVisible();
    await learnerPage.getByLabel("Message to your teacher").fill("Please approve my E2E request.");
    await learnerPage.getByRole("button", { name: "Request to join" }).click();
    await expect(learnerPage.getByText("Request sent. Your teacher will review it.")).toBeVisible();

    await signIn(teacherPage, "nancy@lingualoop.dev");
    await expectSignedInDestination(teacherPage);
    await teacherPage.goto(`/teach/classes/${classGroup.id}`);
    await expect(teacherPage.getByRole("link", { name: /Notifications, [1-9]\d* unread/i })).toBeVisible();
    await teacherPage.getByRole("button", { name: `Approve ${learnerName}` }).click();
    await expect(teacherPage.getByRole("status")).toContainText("Student approved and added");
    await teacherPage.goto(`/teach/students?search=${encodeURIComponent(email)}&status=active`);
    await expect(teacherPage.getByText(email).first()).toBeVisible();

    await learnerPage.reload();
    await expect(learnerPage.getByText(/Your request was approved/i)).toBeVisible();
    await learnerPage.getByRole("link", { name: "Choose this class" }).click();
    await learnerPage.getByRole("button", { name: "Continue learning" }).click();
    await expect(learnerPage).toHaveURL(/\/app$/);
    await learnerPage.goto("/app/class");
    await expect(learnerPage.getByRole("heading", { name: "Morning Cohort" })).toBeVisible();
    await expect(learnerPage.getByRole("link", { name: /Notifications, [1-9]\d* unread/i })).toBeVisible();
  } finally {
    await close(contexts);
    await prisma.notification.deleteMany({
      where: {
        OR: [
          { userId: learner.id },
          { kind: "class_join_requested", payload: { contains: learnerName } },
        ],
      },
    });
    await prisma.user.deleteMany({ where: { id: learner.id } });
    await prisma.classJoinCode.deleteMany({ where: { id: joinCode.id } });
  }
});

test("teacher can add an existing learner and create then revoke a targeted invite", async ({ page }, testInfo) => {
  const identity = uniqueValue("teacher-add", testInfo);
  const learnerEmail = `${identity}@example.com`;
  const inviteEmail = `invite-${identity}@example.com`;
  const learner = await prisma.user.create({
    data: {
      email: learnerEmail,
      name: `Added Learner ${identity}`,
      passwordHash: await hash("password123", 10),
      role: "learner",
    },
  });
  const classGroup = await prisma.classGroup.findFirstOrThrow({ where: { name: "Morning Cohort" } });

  try {
    await signIn(page, "nancy@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto(`/teach/classes/${classGroup.id}`);

    await page.getByLabel("Student email").fill(learnerEmail);
    await page.getByRole("button", { name: "Add student" }).click();
    await expect(page.getByRole("status")).toContainText("Student access is ready");
    await page.goto(`/teach/students?search=${encodeURIComponent(learnerEmail)}&status=active`);
    await expect(page.getByText(learnerEmail).first()).toBeVisible();
    await page.goto(`/teach/classes/${classGroup.id}#students-access`);

    await page.getByLabel("Student email").fill(inviteEmail);
    await page.getByRole("button", { name: "Add student" }).click();
    await expect(page.getByLabel("Class access link")).toHaveValue(/^http:\/\/localhost:(?:3000|3101)\/invite\//);
    const inviteRow = page.getByRole("listitem").filter({ hasText: inviteEmail });
    await expect(inviteRow).toContainText("active");
    await inviteRow.getByRole("button", { name: "Revoke" }).click();
    await expect(page.getByRole("status")).toContainText("Invitation revoked");

    await expect(
      prisma.membership.findUnique({
        where: { userId_classGroupId: { userId: learner.id, classGroupId: classGroup.id } },
      }),
    ).resolves.toMatchObject({ status: "active", role: "learner" });
  } finally {
    await prisma.classInvite.deleteMany({ where: { classGroupId: classGroup.id, email: inviteEmail } });
    await prisma.notification.deleteMany({ where: { userId: learner.id } });
    await prisma.user.deleteMany({ where: { id: learner.id } });
  }
});

test("mobile shell exposes class context, keyboard navigation, and logout", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, "nancy@lingualoop.dev");
  await expectSignedInDestination(page);
  await expect(page.getByText("Morning Cohort").last()).toBeVisible();

  const menuTrigger = page.getByRole("button", { name: "Open menu" });
  await menuTrigger.click();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCount(0);
  await expect(menuTrigger).toBeFocused();

  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
});
