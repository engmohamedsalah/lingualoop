import Link from "next/link";
import { redirect } from "next/navigation";
import type { ScopedSessionUser, SystemAdminSessionUser } from "@lingualoop/types";
import { prisma } from "@lingualoop/db";
import { Button, GlassCard } from "@lingualoop/ui";
import { Shell } from "@/components/shell";
import { SystemAdminShell } from "@/components/system-admin-shell";
import { getSessionUser } from "@/lib/auth";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/features/notifications/actions";
import {
  createPrismaNotificationRepository,
  getUnreadNotificationCount,
  listNotifications,
  parseNotificationPayload,
  type NotificationCategory,
} from "@/features/notifications/service";

const categories: Array<{ value: NotificationCategory; label: string }> = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  { value: "class", label: "Class" },
  { value: "learning", label: "Learning" },
  { value: "reminder", label: "Reminders" },
];

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ category?: string; cursor?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const isSystemAdmin = user.platformRole === "system_admin" && !user.role;
  if (!isSystemAdmin && (!user.membershipId || !user.orgId || !user.classGroupId || !user.role)) redirect("/choose-class");
  const params = await searchParams;
  const category = categories.some((item) => item.value === params.category) ? params.category as NotificationCategory : "all";
  const repository = createPrismaNotificationRepository(prisma);

  const [classGroup, inbox, unreadNotificationCount] = await Promise.all([
    user.classGroupId && user.orgId ? prisma.classGroup.findFirst({
      where: { id: user.classGroupId, orgId: user.orgId },
      include: { org: { select: { name: true } } },
    }) : Promise.resolve(null),
    listNotifications(repository, { userId: user.id, category, cursor: params.cursor, limit: 20 }),
    getUnreadNotificationCount(repository, user.id),
  ]);
  const notificationGroups = inbox.items.reduce<Array<{ key: string; label: string; items: typeof inbox.items }>>(
    (groups, notification) => {
      const key = notification.createdAt.toISOString().slice(0, 10);
      const previous = groups.at(-1);
      if (previous?.key === key) {
        previous.items.push(notification);
      } else {
        groups.push({
          key,
          label: notification.createdAt.toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
          }),
          items: [notification],
        });
      }
      return groups;
    },
    [],
  );

  const content = (
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Activity</p>
            <h1 className="mt-2 text-headline-md">Notifications</h1>
            <p className="mt-2 text-body-sm text-on-surface-variant">Class requests, approvals, assignments, and progress updates appear here.</p>
          </div>
          {unreadNotificationCount > 0 ? (
            <form action={markAllNotificationsReadAction}><Button type="submit" variant="soft">Mark all as read</Button></form>
          ) : null}
        </header>

        <nav aria-label="Notification filters" className="flex flex-wrap gap-2">
          {categories.map((item) => (
            <Link
              key={item.value}
              href={`/notifications?category=${item.value}`}
              aria-current={category === item.value ? "page" : undefined}
              className={`rounded-full border px-3 py-1.5 text-body-sm font-semibold ${category === item.value ? "border-primary bg-primary text-on-primary" : "border-outline-variant text-on-surface-variant"}`}
            >
              {item.label}{item.value === "unread" && unreadNotificationCount > 0 ? ` (${unreadNotificationCount})` : ""}
            </Link>
          ))}
        </nav>

        {inbox.items.length === 0 ? (
          <GlassCard className="p-8 text-center">
            <h2 className="text-title-sm">You are all caught up</h2>
            <p className="mt-2 text-body-sm text-on-surface-variant">New class and learning activity will appear here.</p>
          </GlassCard>
        ) : (
          <div className="flex flex-col gap-6">
            {notificationGroups.map((group) => (
              <section key={group.key} aria-labelledby={`notifications-${group.key}`}>
                <h2 id={`notifications-${group.key}`} className="mb-3 text-label-caps font-semibold uppercase tracking-wider text-on-surface-variant">
                  {group.label}
                </h2>
                <ul className="flex flex-col gap-3">
                  {group.items.map((notification) => {
                    const payload = parseNotificationPayload(notification.payload);
                    const title = payload?.title ?? notification.kind.replaceAll("_", " ");
                    const body = payload?.body ?? "Open this update for more information.";
                    const href = payload?.href ?? (isSystemAdmin ? "/admin" : user.role === "learner" ? "/app" : "/teach");
                    return (
                      <li key={notification.id}>
                        <GlassCard className={`p-5 ${notification.readAt ? "opacity-75" : "border-primary/30"}`}>
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                {!notification.readAt ? (
                                  <>
                                    <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                                    <span className="sr-only">Unread: </span>
                                  </>
                                ) : null}
                                <h3 className="font-semibold capitalize">{title}</h3>
                                {notification.count > 1 ? (
                                  <span className="rounded-full bg-primary-container px-2 py-0.5 text-[11px] font-bold text-on-primary-container">
                                    {notification.count}
                                    <span className="sr-only"> similar notifications</span>
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-1 text-body-sm text-on-surface-variant">{body}</p>
                              <p className="mt-2 text-[11px] text-on-surface-variant">{notification.createdAt.toLocaleTimeString()}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Link href={href} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Open</Link>
                              {!notification.readAt ? (
                                <form action={markNotificationReadAction}>
                                  {notification.notificationIds.map((notificationId) => (
                                    <input key={notificationId} type="hidden" name="notificationId" value={notificationId} />
                                  ))}
                                  <Button type="submit" variant="ghost">Mark read</Button>
                                </form>
                              ) : null}
                            </div>
                          </div>
                        </GlassCard>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
        {inbox.nextCursor ? (
          <Link href={`/notifications?category=${category}&cursor=${inbox.nextCursor}`} className="self-center rounded-xl border border-outline-variant px-4 py-2 text-body-sm font-semibold text-primary hover:bg-surface-container-high">
            Load older notifications
          </Link>
        ) : null}
      </div>
  );
  if (isSystemAdmin) {
    return <SystemAdminShell user={user as SystemAdminSessionUser} unreadNotificationCount={unreadNotificationCount}>{content}</SystemAdminShell>;
  }
  return <Shell user={user as ScopedSessionUser} classContext={{ schoolName: classGroup?.org.name ?? "Unknown school", className: classGroup?.name ?? "Unknown class" }} unreadNotificationCount={unreadNotificationCount}>{content}</Shell>;
}
