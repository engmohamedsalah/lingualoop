import { expect, type Page } from "@playwright/test";

export async function signIn(page: Page, email: string, password = "password123"): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function expectSignedInDestination(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/(app|teach|admin|join|choose-class|no-access)(?:$|\?)/, { timeout: 15_000 });
}
