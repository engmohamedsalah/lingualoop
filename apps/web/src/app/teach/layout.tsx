import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { Shell } from "@/components/shell";
import { createPrismaNotificationRepository, getUnreadNotificationCount } from "@/features/notifications/service";

export default async function TeachLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("teacher");
  const [classGroup, unreadNotificationCount] = await Promise.all([
    prisma.classGroup.findFirst({
      where: { id: user.classGroupId, orgId: user.orgId },
      include: { org: { select: { name: true } } },
    }),
    getUnreadNotificationCount(createPrismaNotificationRepository(prisma), user.id),
  ]);
  return (
    <Shell
      user={user}
      classContext={{
        schoolName: classGroup?.org.name ?? "Unknown school",
        className: classGroup?.name ?? "Unknown class",
      }}
      unreadNotificationCount={unreadNotificationCount}
    >
      {children}
    </Shell>
  );
}
