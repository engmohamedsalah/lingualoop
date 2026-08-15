import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const baseURL = process.env.APP_URL ?? "http://localhost:3000";
const outputDirectory = "test-results/visual-review";
const scenarios = [
  { name: "admin-overview-1440", width: 1440, height: 900, email: "admin@lingualoop.dev", path: "/admin" },
  { name: "admin-relationships-1024", width: 1024, height: 768, email: "admin@lingualoop.dev", path: "/admin/relationships" },
  { name: "admin-people-390", width: 390, height: 844, email: "admin@lingualoop.dev", path: "/admin/users" },
  { name: "admin-schools-320", width: 320, height: 568, email: "admin@lingualoop.dev", path: "/admin/schools" },
  { name: "teacher-home-1440", width: 1440, height: 900, email: "nancy@lingualoop.dev", path: "/teach" },
  { name: "learner-home-1024", width: 1024, height: 768, email: "ahmed@lingualoop.dev", path: "/app" },
  { name: "learner-class-390", width: 390, height: 844, email: "ahmed@lingualoop.dev", path: "/app/class" },
  { name: "teacher-students-320", width: 320, height: 568, email: "nancy@lingualoop.dev", path: "/teach/students" },
];

await mkdir(outputDirectory, { recursive: true });
const browser = await chromium.launch();

try {
  for (const scenario of scenarios) {
    const context = await browser.newContext({ viewport: { width: scenario.width, height: scenario.height } });
    const page = await context.newPage();
    await page.goto(`${baseURL}/login`);
    await page.getByLabel("Email").fill(scenario.email);
    await page.getByLabel("Password").fill("password123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/(app|teach|admin)(?:$|\/)/);
    await page.goto(`${baseURL}${scenario.path}`);
    await page.locator("main").waitFor();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    await page.screenshot({ path: `${outputDirectory}/${scenario.name}.png`, fullPage: true });
    process.stdout.write(`${scenario.name}: overflow=${overflow}px\n`);
    await context.close();
  }
} finally {
  await browser.close();
}
