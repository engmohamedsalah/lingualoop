import { prisma } from "@lingualoop/db";
import type { ScopedSessionUser } from "@lingualoop/types";
import { requireUser } from "@/lib/auth";
import { Shell } from "@/components/shell";
import { createPrismaNotificationRepository, getUnreadNotificationCount } from "@/features/notifications/service";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (
    user.role === "learner" &&
    user.membershipId &&
    user.orgId &&
    user.classGroupId
  ) {
    const [classGroup, unreadNotificationCount] = await Promise.all([
      prisma.classGroup.findFirst({
        where: { id: user.classGroupId, orgId: user.orgId },
        include: { org: { select: { name: true } } },
      }),
      getUnreadNotificationCount(createPrismaNotificationRepository(prisma), user.id),
    ]);
    return (
      <Shell
        user={user as ScopedSessionUser}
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
  return children;
}
