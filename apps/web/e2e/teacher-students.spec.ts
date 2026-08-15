import { expect, test, type TestInfo } from "@playwright/test";
import { prisma } from "@lingualoop/db";
import { hash } from "bcryptjs";
import { expectSignedInDestination, signIn } from "./helpers";

function uniqueValue(label: string, testInfo: TestInfo): string {
  return `${label}-${testInfo.workerIndex}-${testInfo.repeatEachIndex}-${Date.now()}`;
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("teacher searches, reviews, notes, levels, and manages learner access", async ({ page }, testInfo) => {
  const identity = uniqueValue("managed-student", testInfo);
  const email = `${identity}@example.com`;
  const learner = await prisma.user.create({
    data: { email, name: `Managed Student ${identity}`, passwordHash: await hash("password123", 10), role: "learner" },
  });
  const classGroup = await prisma.classGroup.findFirstOrThrow({ where: { name: "Morning Cohort" } });
  await prisma.membership.create({
    data: { userId: learner.id, classGroupId: classGroup.id, role: "learner", status: "active", joinedAt: new Date() },
  });

  try {
    await signIn(page, "nancy@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto(`/teach/students?search=${encodeURIComponent(identity)}&status=active`);
    await expect(page.getByRole("searchbox", { name: "Search students" })).toHaveValue(identity);
    await page.getByRole("link", { name: new RegExp(`Managed Student ${identity}`) }).first().click();

    await page.getByLabel("Private teacher note").fill("Focus on speaking confidence.");
    await page.getByRole("button", { name: "Add private note" }).click();
    await expect(page.getByRole("status")).toContainText("Private note added");
    await expect(page.getByText("Focus on speaking confidence.")).toBeVisible();

    await page.getByLabel("Skill").selectOption("Speaking");
    await page.getByLabel("CEFR level").selectOption("B2");
    await page.getByRole("button", { name: "Set level" }).click();
    await expect(page.getByRole("status")).toContainText("Speaking level set to B2");
    await expect(page.getByText("Speaking: B2 · teacher-set", { exact: true })).toBeVisible();

    await page.getByLabel("Reason for access change").fill("Short learning break");
    await page.getByRole("button", { name: "Suspend access" }).click();
    await page.getByRole("dialog", { name: "Suspend class access?" }).getByRole("button", { name: "Suspend access" }).click();
    await expect(page.getByRole("status")).toContainText("changed to suspended");
    await expect(page.getByRole("button", { name: "Reactivate access" })).toBeVisible();

    await page.getByRole("button", { name: "Reactivate access" }).click();
    await page.getByRole("dialog", { name: "Reactivate class access?" }).getByRole("button", { name: "Reactivate access" }).click();
    await expect(page.getByRole("status")).toContainText("changed to active");

    await page.getByLabel("Reason for access change").fill("Transferred to another cohort");
    await page.getByRole("button", { name: "Remove access" }).click();
    await page.getByRole("dialog", { name: "Remove class access?" }).getByRole("button", { name: "Remove access" }).click();
    await expect(page.getByRole("status")).toContainText("changed to removed");
    await expect(page.getByText(/A new teacher invitation or approved join request is required/i)).toBeVisible();

    await expect(prisma.teacherNote.count({ where: { learnerId: learner.id, classGroupId: classGroup.id } })).resolves.toBe(1);
    await expect(prisma.membershipEvent.count({ where: { membership: { userId: learner.id } } })).resolves.toBe(3);
    await expect(prisma.membership.findUnique({
      where: { userId_classGroupId: { userId: learner.id, classGroupId: classGroup.id } },
    })).resolves.toMatchObject({ status: "removed" });
  } finally {
    await prisma.user.deleteMany({ where: { id: learner.id } });
  }
});

test("student detail enforces class scope and learner progress privacy", async ({ page }, testInfo) => {
  const identity = uniqueValue("private-student", testInfo);
  const classGroup = await prisma.classGroup.findFirstOrThrow({ where: { name: "Morning Cohort" } });
  const hiddenLearner = await prisma.user.create({
    data: {
      email: `${identity}@example.com`,
      name: `Private Student ${identity}`,
      passwordHash: await hash("password123", 10),
      role: "learner",
      teacherVisibility: false,
    },
  });
  await prisma.membership.create({
    data: { userId: hiddenLearner.id, classGroupId: classGroup.id, role: "learner", status: "active", joinedAt: new Date() },
  });
  const foreignClass = await prisma.classGroup.create({ data: { orgId: classGroup.orgId, name: `Foreign ${identity}` } });
  const foreignLearner = await prisma.user.create({
    data: {
      email: `foreign-${identity}@example.com`,
      name: `Foreign Student ${identity}`,
      passwordHash: await hash("password123", 10),
      role: "learner",
    },
  });
  await prisma.membership.create({
    data: { userId: foreignLearner.id, classGroupId: foreignClass.id, role: "learner", status: "active", joinedAt: new Date() },
  });

  try {
    await signIn(page, "nancy@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto(`/teach/students/${hiddenLearner.id}`);
    await expect(page.getByText(/chosen not to share educational progress/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Teacher-set level" })).toHaveCount(0);

    await page.goto(`/teach/students/${foreignLearner.id}`);
    await expect(page.getByText("404", { exact: true })).toBeVisible();
    await expect(page.getByText(identity)).toHaveCount(0);
  } finally {
    await prisma.classGroup.deleteMany({ where: { id: foreignClass.id } });
    await prisma.user.deleteMany({ where: { id: { in: [hiddenLearner.id, foreignLearner.id] } } });
  }
});
