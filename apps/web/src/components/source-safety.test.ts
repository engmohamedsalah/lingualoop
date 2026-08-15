import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SOURCE_ROOT = fileURLToPath(new URL("../", import.meta.url));
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".css"]);

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (entry.name === "source-safety.test.ts" || !SOURCE_EXTENSIONS.has(extname(entry.name))) return [];
    return [path];
  });
}

describe("source UX safety", () => {
  it("does not use browser-native dialogs or runtime font services", () => {
    const forbidden = [
      /window\.(?:alert|confirm)\s*\(/,
      /fonts\.(?:googleapis|gstatic)\.com/,
      /material-symbols/,
    ];
    const offenders = sourceFiles(SOURCE_ROOT).flatMap((path) => {
      const source = readFileSync(path, "utf8");
      return forbidden.some((pattern) => pattern.test(source)) ? [path] : [];
    });

    expect(offenders).toEqual([]);
  });

  it("accepts only server-revocable opaque cookies for authentication", () => {
    const auth = readFileSync(join(SOURCE_ROOT, "lib", "auth.ts"), "utf8");
    const middleware = readFileSync(join(SOURCE_ROOT, "middleware.ts"), "utf8");
    expect(auth).not.toContain("verifyToken");
    expect(middleware).not.toContain("verifyToken");
    expect(middleware).not.toContain("isAuthPage");
    expect(middleware).toContain("/^[a-f0-9]{64}$/");
  });

  it("grants System Admin authority only through the platform role", () => {
    const adminSources = sourceFiles(join(SOURCE_ROOT, "app", "admin"))
      .concat(sourceFiles(join(SOURCE_ROOT, "features", "admin")))
      .map((path) => readFileSync(path, "utf8"))
      .join("\n");
    expect(adminSources).not.toMatch(/admin@lingualoop\.dev.*systemAdmin|NODE_ENV.*systemAdmin/);
    expect(adminSources).not.toMatch(/systemAdmin:\s*(true|false)/);
    expect(adminSources).not.toMatch(/requireRole\(["']admin["']\)/);

    const authActions = readFileSync(join(SOURCE_ROOT, "features", "auth", "actions.ts"), "utf8");
    const adminService = readFileSync(join(SOURCE_ROOT, "features", "admin", "service.ts"), "utf8");
    expect(authActions).not.toMatch(/role:\s*PUBLIC_REGISTRATION_ROLE/);
    expect(adminService).not.toMatch(/name:\s*["']Deleted user["'][\s\S]{0,300}role:\s*["']learner["']/);
  });
});
