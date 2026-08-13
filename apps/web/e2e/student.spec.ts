import { test, expect, type Page } from "@playwright/test";
import { prisma } from "@lingualoop/db";

// Keep the flow repeatable: clear previous attempts so the 1-attempt limit never blocks reruns.
test.beforeAll(async () => {
  const ahmed = await prisma.user.findUnique({ where: { email: "ahmed@lingualoop.dev" } });
  if (ahmed) await prisma.testAttempt.deleteMany({ where: { userId: ahmed.id } });
});

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /Sign in/i }).click();
  // Wait until the client-side redirect from the server action lands.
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
    await expect(page.getByRole("link", { name: /Take the attached test/i })).toBeVisible();
    await page.goto("/app/tests/test-vocab-cashless");
    await expect(page.getByText("Vocabulary Quiz — The Cashless Future")).toBeVisible();
    await expect(page.getByText(/1 attempt allowed/)).toBeVisible();
  });

  test("student can submit the test and see results", async ({ page }) => {
    await login(page, "ahmed@lingualoop.dev", "password123");
    page.on("dialog", (d) => d.accept());
    await page.goto("/app/tests/test-vocab-cashless");
    // Q1 MCQ: pick the first option (radio is visually hidden — force the check)
    await page.locator('input[type="radio"]').first().check({ force: true });
    await page.getByRole("button", { name: /Next/i }).click();
    // Q2 gap-fill
    await page.getByPlaceholder("Type your answer…").fill("digital");
    await page.getByRole("button", { name: /Submit test/i }).click();
    await expect(page.getByText(/Test complete!/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: /See my progress/i })).toBeVisible();
  });

  test("student is blocked from the teacher workspace", async ({ page }) => {
    await login(page, "ahmed@lingualoop.dev", "password123");
    await page.goto("/teach");
    await expect(page).toHaveURL(/\/app/);
  });

  test("student settings show learner goals and privacy toggles", async ({ page }) => {
    await login(page, "ahmed@lingualoop.dev", "password123");
    await page.goto("/app/settings");
    await expect(page.getByText("Learning goals")).toBeVisible();
    await expect(page.getByLabel("Target exam")).toBeVisible();
    await expect(page.getByText("Record my speaking for AI feedback")).toBeVisible();
  });
});
