import { PrismaClient } from "@prisma/client";
import { planLegacyAdminRemediation } from "../src/system-admin-remediation";

const prisma = new PrismaClient();

async function findLegacyAdminMemberships() {
  return prisma.membership.findMany({
    where: { role: "admin" },
    select: {
      id: true,
      userId: true,
      user: { select: { email: true } },
    },
    orderBy: { id: "asc" },
  });
}

async function main() {
  const mode = process.argv.includes("--apply") ? "apply" : "check";
  const seedAdmin = await prisma.user.findUnique({
    where: { email: "admin@lingualoop.dev" },
    select: { id: true, platformRole: true },
  });
  const legacy = await findLegacyAdminMemberships();
  const plan = planLegacyAdminRemediation(
    legacy.map((record) => ({
      membershipId: record.id,
      userId: record.userId,
      email: record.user.email,
    })),
    seedAdmin?.platformRole === "system_admin" ? seedAdmin.id : null,
  );

  if (mode === "apply" && plan.autoRemoveMembershipIds.length > 0) {
    await prisma.membership.deleteMany({
      where: { id: { in: plan.autoRemoveMembershipIds } },
    });
  }

  const remaining = await findLegacyAdminMemberships();
  const unresolvedIds = new Set(plan.unresolved.map((record) => record.membershipId));
  console.log(
    JSON.stringify({
      mode,
      removedSeedMemberships: mode === "apply" ? plan.autoRemoveMembershipIds.length : 0,
      remainingLegacyMemberships: remaining.map((record) => ({
        membershipId: record.id,
        userId: record.userId,
        email: record.user.email,
        requiresOperatorMapping: unresolvedIds.has(record.id),
      })),
    }),
  );

  if (remaining.length > 0) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "System Admin remediation failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
