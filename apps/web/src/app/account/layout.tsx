import { redirect } from "next/navigation";
import { prisma } from "@lingualoop/db";
import type { ScopedSessionUser, SystemAdminSessionUser } from "@lingualoop/types";
import { Shell } from "@/components/shell";
import { SystemAdminShell } from "@/components/system-admin-shell";
import { requireUser } from "@/lib/auth";
import { createPrismaNotificationRepository, getUnreadNotificationCount } from "@/features/notifications/service";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const unread = await getUnreadNotificationCount(createPrismaNotificationRepository(prisma), user.id);
  if (user.platformRole === "system_admin" && !user.role) {
    return <SystemAdminShell user={user as SystemAdminSessionUser} unreadNotificationCount={unread}>{children}</SystemAdminShell>;
  }
  if (!user.membershipId || !user.orgId || !user.classGroupId || !user.role) redirect("/choose-class");
  const classGroup = await prisma.classGroup.findFirst({ where: { id: user.classGroupId, orgId: user.orgId }, include: { org: { select: { name: true } } } });
  return <Shell user={user as ScopedSessionUser} classContext={{ schoolName: classGroup?.org.name ?? "Unknown school", className: classGroup?.name ?? "Unknown class" }} unreadNotificationCount={unread}>{children}</Shell>;
}
