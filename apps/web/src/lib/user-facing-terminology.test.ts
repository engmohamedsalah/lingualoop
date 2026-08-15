import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { USER_FACING_TERMINOLOGY_ALLOWLIST } from "./user-facing-terminology-allowlist";
import { findLegacyClassContextTerminology } from "./user-facing-terminology";

const WEB_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"]);
const POLICY_FILES = new Set([
  "src/lib/user-facing-terminology-allowlist.ts",
  "src/lib/user-facing-terminology.test.ts",
  "src/lib/user-facing-terminology.ts",
]);

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return SOURCE_EXTENSIONS.has(extname(entry.name)) ? [path] : [];
  });
}

describe("user-facing terminology policy", () => {
  it("reports each line that exposes the retired class-context term", () => {
    const retiredSingular = `${"work"}${"space"}`;
    const findings = findLegacyClassContextTerminology(
      `Choose a ${retiredSingular}\nCurrent class\nSwitch ${retiredSingular}s`,
      "example.tsx",
    );

    expect(findings).toEqual([
      { path: "example.tsx", line: 1 },
      { path: "example.tsx", line: 3 },
    ]);
  });

  it("allows only the audited migration inventory", () => {
    const findings = [join(WEB_ROOT, "src"), join(WEB_ROOT, "e2e")]
      .flatMap(sourceFiles)
      .flatMap((path) => {
        const projectPath = relative(WEB_ROOT, path).replaceAll("\\", "/");
        if (POLICY_FILES.has(projectPath)) return [];
        return findLegacyClassContextTerminology(readFileSync(path, "utf8"), projectPath);
      })
      .map(({ path, line }) => `${path}:${line}`)
      .sort();

    expect(findings).toEqual([...USER_FACING_TERMINOLOGY_ALLOWLIST].sort());
  });
});
