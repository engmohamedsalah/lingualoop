import { PrismaClient } from "@prisma/client";

export { Prisma, PrismaClient } from "@prisma/client";
export {
  DEVELOPMENT_CLASS_CODE_PEPPER,
  hashClassCode,
  hashClassInviteToken,
  normalizeClassCode,
  resolveClassCodePepper,
} from "./class-code";
export type { ClassCodeEnvironment } from "./class-code";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
