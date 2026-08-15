import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { prisma } from "@lingualoop/db";
import { expectSignedInDestination, signIn } from "./helpers";

async function expectAccessiblePage(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator("main")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  const blockingViolations = results.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical",
  );
  expect(blockingViolations, `${path} has serious or critical accessibility violations`).toEqual([]);

  const horizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(horizontalOverflow, `${path} has horizontal page overflow`).toBeLessThanOrEqual(1);
}

async function expectButtonTouchTargets(page: Page): Promise<void> {
  const undersized = await page.locator("button:visible").evaluateAll((buttons) =>
    buttons.flatMap((button) => {
      const rect = button.getBoundingClientRect();
      if (rect.width >= 44 && rect.height >= 44) return [];
      return [{
        label: button.getAttribute("aria-label") ?? button.textContent?.trim() ?? "unlabelled button",
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      }];
    }),
  );
  expect(undersized, "Visible buttons must expose a 44 by 44 pixel touch target").toEqual([]);
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test("learner shell and class-first routes meet the accessibility baseline", async ({ page }) => {
  await signIn(page, "ahmed@lingualoop.dev");
  await expectSignedInDestination(page);

  for (const path of ["/app", "/app/class", "/notifications", "/choose-class"]) {
    await expectAccessiblePage(page, path);
  }
  await page.goto("/app");
  await expectButtonTouchTargets(page);
});

test("teacher management and authoring routes meet the accessibility baseline", async ({ page }) => {
  await signIn(page, "nancy@lingualoop.dev");
  await expectSignedInDestination(page);

  const [lesson, testItem] = await Promise.all([
    prisma.lesson.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } }),
    prisma.test.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } }),
  ]);
  const paths = [
    "/teach",
    "/teach/students",
    "/teach/lessons/new",
    "/teach/tests/new",
    ...(lesson ? [`/teach/lessons/${lesson.id}`] : []),
    ...(testItem ? [`/teach/tests/${testItem.id}`] : []),
  ];

  for (const path of paths) {
    await expectAccessiblePage(page, path);
  }
  await page.goto("/teach/lessons/new");
  await expectButtonTouchTargets(page);
});

test("System Admin directories and preview meet the accessibility baseline", async ({ page }) => {
  await signIn(page, "admin@lingualoop.dev");
  await expectSignedInDestination(page);
  const membership = await prisma.membership.findFirst({
    where: { role: "learner", status: "active" },
    select: { id: true },
  });
  const paths = [
    "/admin",
    "/admin/schools",
    "/admin/classes",
    "/admin/users",
    "/admin/relationships",
    ...(membership ? [`/admin/preview/${membership.id}`] : []),
  ];
  for (const path of paths) {
    await expectAccessiblePage(page, path);
  }
});

test("mobile shell stays operable without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, "ahmed@lingualoop.dev");
  await expectSignedInDestination(page);
  await expectAccessiblePage(page, "/app");
  await expectButtonTouchTargets(page);
  const transitionDuration = await page.locator("main").evaluate((main) => getComputedStyle(main).transitionDuration);
  expect(Number.parseFloat(transitionDuration), "Reduced-motion mode must suppress animated transitions").toBeLessThanOrEqual(0.00001);

  await page.getByRole("button", { name: "More navigation" }).click();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeHidden();
});
