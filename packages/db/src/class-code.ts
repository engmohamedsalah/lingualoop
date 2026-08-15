import { createHmac } from "node:crypto";

export interface ClassCodeEnvironment {
  NODE_ENV?: string;
  CLASS_CODE_PEPPER?: string;
}

export const DEVELOPMENT_CLASS_CODE_PEPPER = "development-class-code-pepper-0123456789abcdef";

export function normalizeClassCode(value: string): string {
  return value.trim().replace(/[-\s]/g, "").toUpperCase();
}

export function hashClassCode(value: string, pepper: string): string {
  return createHmac("sha256", pepper).update(normalizeClassCode(value)).digest("hex");
}

export function hashClassInviteToken(value: string, pepper: string): string {
  return createHmac("sha256", pepper).update(value).digest("hex");
}

export function resolveClassCodePepper(source: ClassCodeEnvironment = process.env): string {
  const pepper = source.CLASS_CODE_PEPPER;

  if (source.NODE_ENV === "production") {
    if (!pepper || pepper.length < 32) {
      throw new Error("CLASS_CODE_PEPPER must contain at least 32 characters in production.");
    }
    return pepper;
  }

  return pepper ?? DEVELOPMENT_CLASS_CODE_PEPPER;
}
