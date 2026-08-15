import { expect, test, type BrowserContext, type TestInfo } from "@playwright/test";
import { prisma } from "@lingualoop/db";
import { hash } from "bcryptjs";
import { expectSignedInDestination, signIn } from "./helpers";

function identity(testInfo: TestInfo): string {
  return `engagement-${testInfo.workerIndex}-${testInfo.repeatEachIndex}-${Date.now()}`;
}

function localDateTime(value: Date): string {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("teacher and learner complete messaging, reporting, leaderboard, and challenge journeys", async ({ browser }, testInfo) => {
  const staleLearners = await prisma.user.findMany({ where: { email: { startsWith: "engagement-" } }, select: { id: true } });
  const staleLearnerIds = staleLearners.map(({ id }) => id);
  await prisma.conversation.deleteMany({ where: { subject: { startsWith: "Check-in engagement-" } } });
  await prisma.challenge.deleteMany({ where: { title: { startsWith: "Practice sprint engagement-" } } });
  if (staleLearnerIds.length) await prisma.user.deleteMany({ where: { id: { in: staleLearnerIds } } });
  const marker = identity(testInfo);
  const learnerName = `Engagement Learner ${marker}`;
  const email = `${marker}@example.com`;
  const challengeTitle = `Practice sprint ${marker}`;
  const subject = `Check-in ${marker}`;
  const teacherText = `Welcome to the challenge, ${marker}.`;
  const learnerText = `I am ready, ${marker}.`;
  const classGroup = await prisma.classGroup.findFirstOrThrow({ where: { name: "Morning Cohort" } });
  const learner = await prisma.user.create({
    data: {
      email,
      name: learnerName,
      passwordHash: await hash("password123", 10),
      role: "learner",
      emailVerifiedAt: new Date(),
      leaderboardVisible: true,
      memberships: { create: { classGroupId: classGroup.id, role: "learner", status: "active" } },
    },
  });
  const contexts: BrowserContext[] = [];
  let challengeId: string | null = null;
  let conversationId: string | null = null;

  try {
    const teacherContext = await browser.newContext();
    const learnerContext = await browser.newContext();
    contexts.push(teacherContext, learnerContext);
    const teacherPage = await teacherContext.newPage();
    const learnerPage = await learnerContext.newPage();

    await signIn(teacherPage, "nancy@lingualoop.dev");
    await expectSignedInDestination(teacherPage);
    await teacherPage.goto("/teach/messages");
    await teacherPage.getByLabel("Student").selectOption(learner.id);
    await teacherPage.getByLabel("Subject").fill(subject);
    await teacherPage.getByRole("button", { name: "Open", exact: true }).click();
    await expect(teacherPage.getByRole("heading", { name: learnerName })).toBeVisible();
    await teacherPage.getByLabel("Message").fill(teacherText);
    await teacherPage.getByRole("button", { name: "Send", exact: true }).click();
    await expect(teacherPage.getByText(teacherText)).toBeVisible();
    conversationId = new URL(teacherPage.url()).pathname.split("/").at(-1) ?? null;

    await signIn(learnerPage, email);
    await expectSignedInDestination(learnerPage);
    await learnerPage.goto("/app/messages");
    await learnerPage.getByText(subject).click();
    await expect(learnerPage.getByText(teacherText)).toBeVisible();
    await learnerPage.getByLabel("Message").fill(learnerText);
    await learnerPage.getByRole("button", { name: "Send", exact: true }).click();
    await expect(learnerPage.getByText(learnerText)).toBeVisible();
    await teacherPage.reload();
    await expect(teacherPage.getByText(learnerText)).toBeVisible();

    await teacherPage.goto("/teach/reports");
    await expect(teacherPage.getByRole("heading", { name: "Class reports" })).toBeVisible();
    await expect(teacherPage.getByRole("link", { name: "Export CSV" })).toHaveAttribute("href", /\/teach\/reports\/export/);
    await teacherPage.goto("/teach/leaderboard");
    await expect(teacherPage.getByRole("heading", { name: "Class leaderboard" })).toBeVisible();

    const now = new Date();
    await teacherPage.goto("/teach/challenges");
    await teacherPage.getByLabel("Title").fill(challengeTitle);
    await teacherPage.getByLabel("Description").fill("Complete two saved practice sessions.");
    await teacherPage.getByLabel("Target sessions").fill("2");
    await teacherPage.getByLabel("Starts").fill(localDateTime(new Date(now.getTime() - 5 * 60_000)));
    await teacherPage.getByLabel("Ends").fill(localDateTime(new Date(now.getTime() + 86_400_000)));
    await teacherPage.getByRole("button", { name: "Save draft" }).click();
    await expect(teacherPage.getByRole("heading", { name: challengeTitle })).toBeVisible();
    challengeId = new URL(teacherPage.url()).pathname.split("/").at(-1) ?? null;
    await teacherPage.getByRole("button", { name: "Publish" }).click();
    await expect(teacherPage.getByText(/^(published|active)$/)).toBeVisible();

    if (!challengeId) throw new Error("Challenge route did not provide an id.");
    await learnerPage.goto("/app/challenges");
    await Promise.all([
      learnerPage.waitForURL(new RegExp(`/app/challenges/${challengeId}$`)),
      learnerPage.getByRole("link", { name: challengeTitle }).click(),
    ]);
    await expect(learnerPage.getByRole("button", { name: "Join challenge" })).toBeVisible();
    await Promise.all([
      learnerPage.waitForURL(
        new RegExp(`/app/challenges/${challengeId}\\?joined=1$`),
      ),
      learnerPage.getByRole("button", { name: "Join challenge" }).click(),
    ]);
    await expect(learnerPage.getByRole("heading", { name: "Your progress" })).toBeVisible();

    await prisma.learningEvent.create({ data: { userId: learner.id, kind: "practice_completed", sourceType: "e2e", sourceId: marker, occurredAt: new Date() } });
    await learnerPage.reload();
    await expect(learnerPage.getByRole("progressbar", { name: "Challenge progress" })).toHaveAttribute("aria-valuenow", "1");
    await expect(learnerPage.getByText("1 / 2").first()).toBeVisible();

    await learnerPage.setViewportSize({ width: 375, height: 812 });
    await learnerPage.reload();
    await expect(learnerPage.getByRole("heading", { name: challengeTitle })).toBeVisible();
  } finally {
    await Promise.allSettled(contexts.map((context) => context.close()));
    await prisma.notification.deleteMany({ where: { userId: learner.id } });
    if (conversationId) await prisma.conversation.deleteMany({ where: { id: conversationId } });
    if (challengeId) await prisma.challenge.deleteMany({ where: { id: challengeId } });
    await prisma.learningEvent.deleteMany({ where: { userId: learner.id } });
    await prisma.user.deleteMany({ where: { id: learner.id } });
  }
});
