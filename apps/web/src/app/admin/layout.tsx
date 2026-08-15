import { prisma } from "@lingualoop/db";
import { SystemAdminShell } from "@/components/system-admin-shell";
import { requireSystemAdmin } from "@/lib/auth";
import { createPrismaNotificationRepository, getUnreadNotificationCount } from "@/features/notifications/service";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSystemAdmin();
  const unreadNotificationCount = await getUnreadNotificationCount(createPrismaNotificationRepository(prisma), user.id);
  return <SystemAdminShell user={user} unreadNotificationCount={unreadNotificationCount}>{children}</SystemAdminShell>;
}
