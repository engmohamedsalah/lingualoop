import type { PrismaClient } from "@lingualoop/db";

export type NotificationCommand =
  | { kind: "class_join_requested"; recipientId: string; classId: string; learnerName: string }
  | { kind: "class_join_approved"; recipientId: string; classId: string; className: string }
  | { kind: "class_invited"; recipientId: string; classId: string; className: string }
  | { kind: "level_updated"; recipientId: string; skill: string; level: string }
  | { kind: "membership_status_changed"; recipientId: string; className: string; status: string }
  | { kind: "lesson_assigned"; recipientId: string; lessonId: string; title: string }
  | { kind: "test_assigned"; recipientId: string; testId: string; title: string }
  | { kind: "grading_completed"; recipientId: string; attemptId: string; title: string }
  | { kind: "new_message"; recipientId: string; conversationId: string; senderName: string }
  | { kind: "challenge_published"; recipientId: string; challengeId: string; title: string }
  | { kind: "review_items_ready"; recipientId: string; count: number };

export interface NotificationPayload {
  title: string;
  body: string;
  href: string;
}

export interface NotificationRecordInput {
  userId: string;
  kind: NotificationCommand["kind"];
  payload: string;
}

export interface NotificationListRecord {
  id: string;
  userId: string;
  kind: string;
  payload: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface NotificationViewItem extends NotificationListRecord {
  count: number;
  notificationIds: string[];
}

export type NotificationCategory = "all" | "unread" | "class" | "learning" | "reminder";

interface NotificationListQuery {
  userId: string;
  kinds?: string[];
  unreadOnly?: boolean;
  cursor?: string;
  take: number;
}

export interface NotificationRepository {
  countUnread(userId: string): Promise<number>;
  create(record: NotificationRecordInput): Promise<{ id: string }>;
  list(input: NotificationListQuery): Promise<NotificationListRecord[]>;
  markRead(input: { userId: string; notificationIds: string[]; now: Date }): Promise<number>;
  markAllRead(input: { userId: string; now: Date }): Promise<number>;
}

function payloadFor(command: NotificationCommand): NotificationPayload {
  switch (command.kind) {
    case "class_join_requested":
      return {
        title: "New class request",
        body: `${command.learnerName} asked to join your class.`,
        href: `/teach/classes/${command.classId}#requests`,
      };
    case "class_join_approved":
      return {
        title: "Class request approved",
        body: `You can now open ${command.className}.`,
        href: "/choose-class",
      };
    case "class_invited":
      return {
        title: "Class invitation",
        body: `You were invited to ${command.className}.`,
        href: "/choose-class",
      };
    case "level_updated":
      return {
        title: "Teacher-set level updated",
        body: `Your ${command.skill} level is now ${command.level}.`,
        href: "/app/progress",
      };
    case "membership_status_changed":
      return {
        title: "Class access updated",
        body: `Your access to ${command.className} is now ${command.status}.`,
        href: "/choose-class",
      };
    case "lesson_assigned":
      return {
        title: "New lesson assigned",
        body: command.title,
        href: `/app/lessons/${command.lessonId}`,
      };
    case "test_assigned":
      return {
        title: "New test assigned",
        body: command.title,
        href: `/app/tests/${command.testId}`,
      };
    case "grading_completed":
      return {
        title: "Your result is ready",
        body: command.title,
        href: `/app/tests/history/${command.attemptId}`,
      };
    case "new_message":
      return {
        title: `New message from ${command.senderName}`,
        body: "Open the conversation to read and reply.",
        href: `/app/messages/${command.conversationId}`,
      };
    case "challenge_published":
      return {
        title: "New class challenge",
        body: command.title,
        href: `/app/challenges/${command.challengeId}`,
      };
    case "review_items_ready":
      return {
        title: "Review items ready",
        body: `${command.count} new ${command.count === 1 ? "item is" : "items are"} ready in your review queue.`,
        href: "/app/review",
      };
  }
}

export function toNotificationRecord(command: NotificationCommand): NotificationRecordInput {
  return {
    userId: command.recipientId,
    kind: command.kind,
    payload: JSON.stringify(payloadFor(command)),
  };
}

export async function createNotification(
  repository: NotificationRepository,
  command: NotificationCommand,
): Promise<{ id: string }> {
  return repository.create(toNotificationRecord(command));
}

export function getUnreadNotificationCount(
  repository: Pick<NotificationRepository, "countUnread">,
  userId: string,
): Promise<number> {
  return repository.countUnread(userId);
}

const notificationKinds: Record<Exclude<NotificationCategory, "all" | "unread">, string[]> = {
  class: ["class_join_requested", "class_join_approved", "class_invited", "membership_status_changed"],
  learning: ["lesson_assigned", "test_assigned", "grading_completed", "level_updated", "new_message", "challenge_published"],
  reminder: ["reminder", "practice_reminder", "review_items_ready"],
};

function groupConsecutiveNotifications(rows: NotificationListRecord[]): NotificationViewItem[] {
  const groups: NotificationViewItem[] = [];
  for (const row of rows) {
    const previous = groups.at(-1);
    const sameReadState = previous?.readAt?.getTime() === row.readAt?.getTime();
    if (previous && previous.kind === row.kind && previous.payload === row.payload && sameReadState) {
      previous.count += 1;
      previous.notificationIds.push(row.id);
      continue;
    }
    groups.push({ ...row, count: 1, notificationIds: [row.id] });
  }
  return groups;
}

export async function listNotifications(
  repository: Pick<NotificationRepository, "list">,
  input: { userId: string; category?: NotificationCategory; cursor?: string; limit?: number },
): Promise<{ items: NotificationViewItem[]; nextCursor: string | null }> {
  const category = input.category ?? "all";
  const limit = Math.max(1, Math.min(input.limit ?? 20, 50));
  const rows = await repository.list({
    userId: input.userId,
    ...(category === "unread" ? { unreadOnly: true } : {}),
    ...(category !== "all" && category !== "unread" ? { kinds: notificationKinds[category] } : {}),
    ...(input.cursor ? { cursor: input.cursor } : {}),
    take: limit + 1,
  });
  const hasMore = rows.length > limit;
  const pageRows = rows.slice(0, limit);
  const items = groupConsecutiveNotifications(pageRows);
  return { items, nextCursor: hasMore ? pageRows.at(-1)?.id ?? null : null };
}

export async function markNotificationRead(
  repository: Pick<NotificationRepository, "markRead">,
  input: { userId: string; notificationIds: string[]; now: Date },
): Promise<{ ok: true } | { ok: false }> {
  const notificationIds = [...new Set(input.notificationIds)];
  if (
    notificationIds.length < 1 ||
    notificationIds.length > 50 ||
    notificationIds.some((notificationId) => notificationId.length < 1 || notificationId.length > 100)
  ) return { ok: false };
  await repository.markRead({ ...input, notificationIds });
  return { ok: true };
}

export async function markAllNotificationsRead(
  repository: Pick<NotificationRepository, "markAllRead">,
  input: { userId: string; now: Date },
): Promise<{ ok: true; count: number }> {
  const count = await repository.markAllRead(input);
  return { ok: true, count };
}

export function createPrismaNotificationRepository(prisma: PrismaClient): NotificationRepository {
  return {
    countUnread(userId) {
      return prisma.notification.count({ where: { userId, readAt: null } });
    },
    create(record) {
      return prisma.notification.create({ data: record, select: { id: true } });
    },
    list(input) {
      return prisma.notification.findMany({
        where: {
          userId: input.userId,
          ...(input.kinds ? { kind: { in: input.kinds } } : {}),
          ...(input.unreadOnly ? { readAt: null } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
        take: input.take,
      });
    },
    async markRead(input) {
      const result = await prisma.notification.updateMany({
        where: { id: { in: input.notificationIds }, userId: input.userId, readAt: null },
        data: { readAt: input.now },
      });
      return result.count;
    },
    async markAllRead(input) {
      const result = await prisma.notification.updateMany({
        where: { userId: input.userId, readAt: null },
        data: { readAt: input.now },
      });
      return result.count;
    },
  };
}

export function parseNotificationPayload(value: string): NotificationPayload | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.title !== "string" ||
      typeof candidate.body !== "string" ||
      typeof candidate.href !== "string"
    ) {
      return null;
    }
    const href = candidate.href;
    const allowedPrefixes = ["/app", "/teach", "/admin", "/choose-class", "/join", "/invite"];
    if (
      !href.startsWith("/") ||
      href.startsWith("//") ||
      !allowedPrefixes.some((prefix) => href === prefix || href.startsWith(`${prefix}/`) || href.startsWith(`${prefix}?`))
    ) return null;
    return { title: candidate.title, body: candidate.body, href };
  } catch {
    return null;
  }
}
