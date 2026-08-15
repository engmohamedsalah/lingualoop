import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { prisma } from "@lingualoop/db";
import { hash } from "bcryptjs";

function uniqueValue(label: string, testInfo: TestInfo): string {
  return `${label}-${testInfo.workerIndex}-${testInfo.repeatEachIndex}-${Date.now()}`;
}

async function login(page: Page, email: string, password = "password123"): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /Sign in/i }).click();
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("public registration creates a membershipless learner for approval-first joining", async ({ page }, testInfo) => {
  const identity = uniqueValue("public-learner", testInfo);
  const email = `${identity}@example.com`;

  try {
    await page.goto("/register");
    await expect(page.getByRole("button", { name: /teacher/i })).toHaveCount(0);
    await page.getByLabel("Full name").fill("Public Learner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("password123");
    await page.getByRole("button", { name: /Create account/i }).click();

    await expect(page).toHaveURL(/\/join$/, { timeout: 15_000 });
    const created = await prisma.user.findUnique({
      where: { email },
      include: { memberships: true },
    });
    expect(created?.role).toBe("learner");
    expect(created?.memberships).toHaveLength(0);
  } finally {
    await prisma.user.deleteMany({ where: { email } });
  }
});

test("a learner cannot enter the teaching area", async ({ page }) => {
  await login(page, "ahmed@lingualoop.dev");
  await expect(page).toHaveURL(/\/app$/, { timeout: 15_000 });
  await page.goto("/teach");
  await expect(page).toHaveURL(/\/no-access$/);
});

test("a teacher cannot enter the administrator area", async ({ page }) => {
  await login(page, "nancy@lingualoop.dev");
  await expect(page).toHaveURL(/\/teach$/, { timeout: 15_000 });
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/no-access$/);
});

test("a legacy role claim without memberships grants no privileged class access", async ({ page }, testInfo) => {
  const identity = uniqueValue("membershipless", testInfo);
  const email = `${identity}@example.com`;
  const user = await prisma.user.create({
    data: {
      email,
      name: "Membershipless Admin Claim",
      passwordHash: await hash("password123", 10),
      role: "admin",
    },
  });

  try {
    await login(page, email);
    await expect(page).toHaveURL(/\/join$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Find your class" })).toBeVisible();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/no-access$/);
  } finally {
    await prisma.user.deleteMany({ where: { id: user.id } });
  }
});

test("the legacy class chooser URL redirects to the canonical class-first route", async ({ page }) => {
  await login(page, "nancy@lingualoop.dev");
  await expect(page).toHaveURL(/\/teach$/, { timeout: 15_000 });
  await page.goto("/workspaces");
  await expect(page).toHaveURL(/\/choose-class$/);
  await expect(page.getByRole("heading", { name: "Choose a class" })).toBeVisible();
});

test("System Admin can discover another school globally", async ({ page }, testInfo) => {
  const identity = uniqueValue("foreign-org", testInfo);
  const foreignOrg = await prisma.organization.create({ data: { name: identity } });

  try {
    await prisma.classGroup.create({
      data: { orgId: foreignOrg.id, name: `${identity}-class` },
    });

    await login(page, "admin@lingualoop.dev");
    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await page.goto(`/admin/schools?q=${encodeURIComponent(identity)}`);
    await expect(page.getByRole("heading", { name: identity })).toBeVisible();
    await expect(page.getByText("1").first()).toBeVisible();
  } finally {
    await prisma.organization.deleteMany({ where: { id: foreignOrg.id } });
  }
});
