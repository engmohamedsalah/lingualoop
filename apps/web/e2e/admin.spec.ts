import { test, expect, type Page } from "@playwright/test";

export async function login(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page).toHaveURL(/\/(app|teach|admin)/, { timeout: 15_000 });
}

test.describe("System admin perspective", () => {
  test("admin login lands on the platform admin overview", async ({ page }) => {
    await login(page, "admin@lingualoop.dev", "password123");
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole("heading", { name: "Platform Admin" })).toBeVisible();
    await expect(page.getByText("Overview only")).toBeVisible();
    await expect(page.getByText("Coming soon")).toBeVisible();
  });

  test("admin overview shows real platform stats", async ({ page }) => {
    await login(page, "admin@lingualoop.dev", "password123");
    await expect(page.getByText(/users · memberships/i)).toBeVisible();
    await expect(page.getByText(/lessons ·/i)).toBeVisible();
    await expect(page.getByText("AI job health")).toBeVisible();
  });

  test("admin can still access the teacher workspace", async ({ page }) => {
    await login(page, "admin@lingualoop.dev", "password123");
    await page.goto("/teach");
    await expect(page.getByRole("heading", { name: "Teacher Dashboard" })).toBeVisible();
  });

  test("admin sees the Admin entry in the sidebar", async ({ page }) => {
    await login(page, "admin@lingualoop.dev", "password123");
    await expect(page.getByRole("link", { name: /Admin/i })).toBeVisible();
  });

  test("admin is blocked from the learner-only flow", async ({ page }) => {
    await login(page, "admin@lingualoop.dev", "password123");
    await page.goto("/app");
    await expect(page).toHaveURL(/\/teach/);
  });
});
