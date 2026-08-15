import { test, expect, type Page } from "@playwright/test";
import { prisma } from "@lingualoop/db";

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page).toHaveURL(/\/(app|teach|admin)/, { timeout: 15_000 });
}

test.describe("Teacher perspective", () => {
  test("login lands on the teacher home with one priority and linked attention counts", async ({ page }) => {
    await login(page, "nancy@lingualoop.dev", "password123");
    await expect(page).toHaveURL(/\/teach$/);
    await expect(page.getByRole("heading", { name: "Teacher home" })).toBeVisible();
    await expect(page.getByRole("main").getByText(/Morning Cohort · \d+ students?/i)).toBeVisible();
    await expect(page.getByText("Next action")).toBeVisible();
    await expect(page.getByRole("link", { name: /Active students/i })).toBeVisible();
    await expect(page.getByText("Ahmed K.")).toHaveCount(0);
  });

  test("teacher can open the Item Library with the type-aware composer", async ({ page }) => {
    await login(page, "nancy@lingualoop.dev", "password123");
    await page.goto("/teach/items");
    await expect(page.getByRole("heading", { name: "Item Library" })).toBeVisible();
    await expect(page.getByText("reusable teaching items")).toBeVisible();
    // all 9 aspects present (the composer chip — the library filter row also lists aspects)
    for (const aspect of ["Vocabulary", "Grammar", "Preposition", "Collocation", "Phrasal verb", "Pronunciation", "Idiom", "Function", "Listening"]) {
      await expect(page.getByRole("button", { name: aspect, exact: true }).first()).toBeVisible();
    }
    // composer fields swap per aspect
    await page.getByRole("button", { name: "Grammar", exact: true }).first().click();
    await expect(page.getByText("STRUCTURE / RULE")).toBeVisible();
    await page.getByRole("button", { name: "Listening", exact: true }).first().click();
    await expect(page.getByText("AUDIO / VIDEO TITLE")).toBeVisible();
  });

  test("teacher can save an item to the library without a reload", async ({ page }) => {
    const word = `e2e-vocab-${Date.now()}`;
    const teacher = await prisma.user.findUniqueOrThrow({ where: { email: "nancy@lingualoop.dev" } });

    try {
      await login(page, "nancy@lingualoop.dev", "password123");
      await page.goto("/teach/items");
      await page.getByPlaceholder("e.g. cashless").fill(word);
      await page.getByRole("button", { name: /Add to library/i }).click();
      await expect(page.getByText("Item saved to your library.")).toBeVisible();
      await expect(page.getByText(word)).toBeVisible();
    } finally {
      const created = await prisma.itemBankItem.findFirst({
        where: { authorId: teacher.id, fields: { contains: word } },
        select: { id: true },
      });
      if (created) await prisma.itemBankItem.delete({ where: { id: created.id } });
    }
  });

  test("teacher sees Lessons and Tests indexes", async ({ page }) => {
    await login(page, "nancy@lingualoop.dev", "password123");
    await page.goto("/teach/lessons");
    await expect(page.getByRole("heading", { name: "Lessons" })).toBeVisible();
    await expect(page.getByText("The Cashless Future")).toBeVisible();
    await page.goto("/teach/tests");
    await expect(page.getByRole("heading", { name: "Tests" })).toBeVisible();
    await expect(page.getByText("Vocabulary Quiz — The Cashless Future")).toBeVisible();
  });

  test("teacher settings have class info but no learner goals", async ({ page }) => {
    await login(page, "nancy@lingualoop.dev", "password123");
    await page.goto("/teach/settings");
    await expect(page.getByText("My class")).toBeVisible();
    await expect(page.getByRole("link", { name: /Manage students, requests, and class code/i })).toBeVisible();
    await expect(page.getByText("Learning goals")).toHaveCount(0);
    await expect(page.getByText("Target exam")).toHaveCount(0);
  });

  test("teacher is blocked from the admin area", async ({ page }) => {
    await login(page, "nancy@lingualoop.dev", "password123");
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/no-access/);
  });
});
