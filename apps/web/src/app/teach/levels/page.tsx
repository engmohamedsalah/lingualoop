import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { LevelSchemes } from "@/features/teacher/levels";

export default async function LevelsPage() {
  const user = await requireRole("teacher", "admin");

  const memberships = await prisma.membership.findMany({
    where: { userId: user.id },
    include: { classGroup: true },
  });
  const orgIds = [...new Set(memberships.map((m) => m.classGroup.orgId))];

  const schemes = await prisma.levelScheme.findMany({
    where: { orgId: { in: orgIds } },
    orderBy: { id: "asc" },
  });
  const activeId = memberships[0]?.classGroup.levelSchemeId ?? null;

  return (
    <LevelSchemes
      schemes={schemes.map((s) => ({
        id: s.id,
        orgId: s.orgId,
        name: s.name,
        levels: JSON.parse(s.levels) as string[],
        perSkill: s.perSkill,
        levelsBySkill: JSON.parse(s.levelsBySkill),
        isDefault: s.isDefault,
      }))}
      activeId={activeId}
    />
  );
}
