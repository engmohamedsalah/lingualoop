import { describe, expect, it, vi } from "vitest";
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  toNotificationRecord,
} from "./service";

describe("notification contracts", () => {
  it("maps a class join request to teacher copy and a useful destination", () => {
    expect(
      toNotificationRecord({
        kind: "class_join_requested",
        recipientId: "teacher-1",
        classId: "class-1",
        learnerName: "Amina Hassan",
      }),
    ).toEqual({
      userId: "teacher-1",
      kind: "class_join_requested",
      payload: JSON.stringify({
        title: "New class request",
        body: "Amina Hassan asked to join your class.",
        href: "/teach/classes/class-1#requests",
      }),
    });
  });

  it("counts unread notifications only for the signed-in user", async () => {
    const repository = { countUnread: vi.fn().mockResolvedValue(4) };

    await expect(getUnreadNotificationCount(repository, "user-1")).resolves.toBe(4);
    expect(repository.countUnread).toHaveBeenCalledWith("user-1");
  });

  it("maps teacher level changes to learner progress", () => {
    expect(toNotificationRecord({
      kind: "level_updated",
      recipientId: "learner-1",
      skill: "Reading",
      level: "B2",
    })).toMatchObject({
      userId: "learner-1",
      kind: "level_updated",
      payload: JSON.stringify({
        title: "Teacher-set level updated",
        body: "Your Reading level is now B2.",
        href: "/app/progress",
      }),
    });
  });

  it("lists an owned, cursor-paginated category", async () => {
    const repository = {
      list: vi.fn().mockResolvedValue([
        { id: "n1", userId: "user-1", kind: "lesson_assigned", payload: "{}", readAt: null, createdAt: new Date() },
        { id: "n2", userId: "user-1", kind: "test_assigned", payload: "{}", readAt: null, createdAt: new Date() },
        { id: "n3", userId: "user-1", kind: "grading_completed", payload: "{}", readAt: null, createdAt: new Date() },
      ]),
    };
    await expect(listNotifications(repository, { userId: "user-1", category: "learning", cursor: "cursor-1", limit: 2 })).resolves.toMatchObject({
      items: [{ id: "n1" }, { id: "n2" }],
      nextCursor: "n2",
    });
    expect(repository.list).toHaveBeenCalledWith(expect.objectContaining({ userId: "user-1", cursor: "cursor-1", take: 3 }));
  });

  it("groups consecutive identical notifications without deleting their history", async () => {
    const createdAt = new Date("2026-08-15T12:00:00.000Z");
    const repeatedPayload = JSON.stringify({ title: "Review ready", body: "Three items", href: "/app/review" });
    const repository = {
      list: vi.fn().mockResolvedValue([
        { id: "n3", userId: "user-1", kind: "review_items_ready", payload: repeatedPayload, readAt: null, createdAt },
        { id: "n2", userId: "user-1", kind: "review_items_ready", payload: repeatedPayload, readAt: null, createdAt },
        { id: "n1", userId: "user-1", kind: "lesson_assigned", payload: "{}", readAt: null, createdAt },
      ]),
    };

    const result = await listNotifications(repository, { userId: "user-1", limit: 3 });

    expect(result.items).toEqual([
      expect.objectContaining({ id: "n3", count: 2, notificationIds: ["n3", "n2"] }),
      expect.objectContaining({ id: "n1", count: 1, notificationIds: ["n1"] }),
    ]);
  });

  it("marks only the signed-in recipient notification and keeps replays idempotent", async () => {
    const repository = {
      markRead: vi.fn().mockResolvedValue(1),
      markAllRead: vi.fn().mockResolvedValue(3),
    };
    const now = new Date("2026-08-15T12:00:00.000Z");
    await expect(markNotificationRead(repository, { userId: "u1", notificationIds: ["n1", "n2"], now })).resolves.toEqual({ ok: true });
    expect(repository.markRead).toHaveBeenCalledWith({ userId: "u1", notificationIds: ["n1", "n2"], now });
    repository.markRead.mockResolvedValue(0);
    await expect(markNotificationRead(repository, { userId: "u1", notificationIds: ["n1"], now })).resolves.toEqual({ ok: true });
    await expect(markAllNotificationsRead(repository, { userId: "u1", now })).resolves.toEqual({ ok: true, count: 3 });
  });

  it("creates a complete review reminder payload through the command boundary", () => {
    expect(toNotificationRecord({ kind: "review_items_ready", recipientId: "u1", count: 3 })).toEqual({
      userId: "u1",
      kind: "review_items_ready",
      payload: JSON.stringify({
        title: "Review items ready",
        body: "3 new items are ready in your review queue.",
        href: "/app/review",
      }),
    });
  });
});
