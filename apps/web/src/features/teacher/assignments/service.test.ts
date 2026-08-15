import { describe, expect, it, vi } from "vitest";
import type { ScopedSessionUser } from "@lingualoop/types";
import { cancelAssignment, createAssignment, updateAssignmentWindow, type AssignmentRepository } from "./service";

const actor: ScopedSessionUser = {
  id: "teacher-1",
  email: "teacher@example.com",
  name: "Teacher",
  platformRole: null,
  role: "teacher",
  orgId: "org-1",
  classGroupId: "class-1",
  membershipId: "membership-1",
  canTeach: true,
  canLearn: false,
  membershipCount: 1,
};

function repository(): AssignmentRepository {
  return {
    findPublishedContent: vi.fn().mockResolvedValue({ versionId: "lesson-v1", rootId: "lesson-1", status: "published" }),
    listActiveLearnerIds: vi.fn().mockResolvedValue(["learner-1", "learner-2"]),
    createBoundAssignment: vi.fn().mockResolvedValue({ assignmentId: "assignment-1", replayed: false }),
  };
}

describe("assignment policy", () => {
  it("assigns a sealed version only to selected active learners in the scoped class", async () => {
    const db = repository();
    await expect(createAssignment(db, {
      actor,
      content: { kind: "lesson", versionId: "lesson-v1" },
      target: { kind: "learners", classGroupId: "class-1", learnerIds: ["learner-2"] },
      window: { availableAt: null, dueAt: "2026-08-20T12:00:00.000Z" },
      idempotencyKey: "assign-1",
    })).resolves.toEqual({ ok: true, assignmentId: "assignment-1", recipientCount: 1, replayed: false });
    expect(db.createBoundAssignment).toHaveBeenCalledWith(expect.objectContaining({
      versionId: "lesson-v1",
      rootId: "lesson-1",
      learnerIds: ["learner-2"],
    }));
  });

  it("fans a class assignment out to every active learner", async () => {
    const db = repository();
    await expect(createAssignment(db, {
      actor,
      content: { kind: "test", versionId: "test-v1", attemptsAllowed: 2 },
      target: { kind: "class", classGroupId: "class-1" },
      window: { availableAt: null, dueAt: null },
      idempotencyKey: "assign-2",
    })).resolves.toMatchObject({ ok: true, recipientCount: 2 });
  });

  it("rejects foreign learners, draft content, and invalid windows", async () => {
    const db = repository();
    await expect(createAssignment(db, {
      actor,
      content: { kind: "lesson", versionId: "lesson-v1" },
      target: { kind: "learners", classGroupId: "class-1", learnerIds: ["foreign"] },
      window: { availableAt: null, dueAt: null },
      idempotencyKey: "assign-3",
    })).resolves.toEqual({ ok: false, code: "invalid_recipients" });

    vi.mocked(db.findPublishedContent).mockResolvedValue(null);
    await expect(createAssignment(db, {
      actor,
      content: { kind: "lesson", versionId: "draft-v2" },
      target: { kind: "class", classGroupId: "class-1" },
      window: { availableAt: null, dueAt: null },
      idempotencyKey: "assign-4",
    })).resolves.toEqual({ ok: false, code: "content_not_found" });

    await expect(createAssignment(repository(), {
      actor,
      content: { kind: "lesson", versionId: "lesson-v1" },
      target: { kind: "class", classGroupId: "class-1" },
      window: { availableAt: "2026-08-21T00:00:00.000Z", dueAt: "2026-08-20T00:00:00.000Z" },
      idempotencyKey: "assign-5",
    })).resolves.toEqual({ ok: false, code: "invalid_window" });
  });

  it("updates valid windows and cancels only assignments in the active class", async () => {
    const management = {
      updateOwnedWindow: vi.fn().mockResolvedValue(true),
      cancelOwned: vi.fn().mockResolvedValue(true),
    };
    await expect(updateAssignmentWindow(management, {
      actor,
      kind: "lesson",
      assignmentId: "assignment-1",
      window: { availableAt: "2026-08-15T00:00:00.000Z", dueAt: "2026-08-20T00:00:00.000Z" },
    })).resolves.toEqual({ ok: true });
    await expect(cancelAssignment(management, {
      actor,
      kind: "lesson",
      assignmentId: "assignment-1",
    })).resolves.toEqual({ ok: true });
    expect(management.cancelOwned).toHaveBeenCalledWith(expect.objectContaining({ classGroupId: "class-1" }));
  });

  it("rejects an invalid management window before writing", async () => {
    const management = { updateOwnedWindow: vi.fn(), cancelOwned: vi.fn() };
    await expect(updateAssignmentWindow(management, {
      actor,
      kind: "test",
      assignmentId: "assignment-1",
      window: { availableAt: "2026-08-21T00:00:00.000Z", dueAt: "2026-08-20T00:00:00.000Z" },
    })).resolves.toEqual({ ok: false, code: "invalid_window" });
    expect(management.updateOwnedWindow).not.toHaveBeenCalled();
  });
});
