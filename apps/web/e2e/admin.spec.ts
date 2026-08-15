import { expect, test } from "@playwright/test";
import { prisma } from "@lingualoop/db";
import { expectSignedInDestination, signIn } from "./helpers";

test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe("System Admin perspective", () => {
  test("production login does not expose demo credentials", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Local demo accounts")).toHaveCount(0);
    await expect(page.getByText(/admin@lingualoop\.dev/i)).toHaveCount(0);
  });

  test("lands on a global overview without a current class", async ({ page }) => {
    await signIn(page, "admin@lingualoop.dev");
    await expectSignedInDestination(page);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "System overview" })).toBeVisible();
    await expect(page.getByText("Current class")).toHaveCount(0);
    await expect(page.getByText("Teacher portal")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Schools" }).first()).toBeVisible();
  });

  test("cannot enter class perspectives without a selected class role", async ({ page }) => {
    await signIn(page, "admin@lingualoop.dev");
    await expectSignedInDestination(page);
    for (const path of ["/teach", "/app"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/no-access$/);
    }
  });

  test("shows teacher-class-student relationships globally", async ({ page }) => {
    await signIn(page, "admin@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto("/admin/relationships");
    await expect(page.getByText("Teacher → Class → Student")).toBeVisible();
    await expect(page.getByText("Nancy Okafor").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Morning Cohort" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Ahmed K." }).first()).toBeVisible();
  });

  test("teacher and student cannot enter system administration", async ({ browser }) => {
    for (const email of ["nancy@lingualoop.dev", "ahmed@lingualoop.dev"]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await signIn(page, email);
      await expectSignedInDestination(page);
      await page.goto("/admin");
      await expect(page).toHaveURL(/\/no-access$/);
      await context.close();
    }
  });

  test("read-only preview exposes no mutation controls and exits safely", async ({ page }) => {
    const membership = await prisma.membership.findFirstOrThrow({ where: { user: { email: "ahmed@lingualoop.dev" }, role: "learner", status: "active" }, select: { id: true, userId: true } });
    await signIn(page, "admin@lingualoop.dev");
    await expectSignedInDestination(page);
    await page.goto(`/admin/preview/${membership.id}?returnTo=${encodeURIComponent(`/admin/users/${membership.userId}`)}`);
    await expect(page.getByRole("status")).toContainText("Read-only preview");
    await expect(page.getByRole("button", { name: /save|submit|assign|message/i })).toHaveCount(0);
    await page.getByRole("link", { name: "Exit preview" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/users/${membership.userId}$`));
  });
});
