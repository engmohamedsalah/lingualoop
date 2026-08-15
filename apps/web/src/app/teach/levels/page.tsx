import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { LevelSchemes } from "@/features/teacher/levels";

export default async function LevelsPage() {
  const user = await requireTeachingContext();
  const [schemes, klass] = await Promise.all([
    prisma.levelScheme.findMany({
      where: { orgId: user.orgId },
      orderBy: { id: "asc" },
    }),
    prisma.classGroup.findUnique({
      where: { id: user.classGroupId },
      select: { levelSchemeId: true },
    }),
  ]);
  const activeId = klass?.levelSchemeId ?? null;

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
