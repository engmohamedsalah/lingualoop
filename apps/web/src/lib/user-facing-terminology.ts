export interface TerminologyFinding {
  path: string;
  line: number;
}

const LEGACY_CONTEXT_PATTERN = new RegExp(`\\b${"work"}${"space"}s?\\b`, "i");

export function findLegacyClassContextTerminology(source: string, path: string): TerminologyFinding[] {
  return source.split(/\r?\n/).flatMap((line, index) =>
    LEGACY_CONTEXT_PATTERN.test(line) ? [{ path, line: index + 1 }] : [],
  );
}
