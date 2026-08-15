import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";

const PORT = 3101;
const SERVER_PID_FILE = resolve("test-results", `playwright-server-${process.pid}.pid`);
const TEST_CLASS_CODE_PEPPER = "playwright-class-code-pepper-2026-at-least-32-characters";
process.env.PLAYWRIGHT_SERVER_PID_FILE = SERVER_PID_FILE;
process.env.CLASS_CODE_PEPPER ??= TEST_CLASS_CODE_PEPPER;
process.env.APP_URL ??= `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalTeardown: "./e2e/global-teardown.mjs",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "node e2e/start-test-server.mjs",
    env: {
      PLAYWRIGHT_SERVER_PID_FILE: SERVER_PID_FILE,
      CLASS_CODE_PEPPER: TEST_CLASS_CODE_PEPPER,
      APP_URL: `http://localhost:${PORT}`,
    },
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
