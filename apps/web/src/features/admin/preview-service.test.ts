import { describe, expect, it, vi } from "vitest";
import { getAdminPreview } from "./preview-service";

describe("System Admin preview", () => {
  it("returns a sanitized student projection and writes a safe audit event", async () => {
    const repository = {
      findMembership: vi.fn().mockResolvedValue({
        membershipId: "membership-1", role: "learner", status: "active",
        userId: "student-1", userName: "Ahmed K.",
        schoolId: "school-1", schoolName: "Morning Academy",
        classId: "class-1", className: "Morning Cohort",
        studentCount: 8, teacherCount: 1, lessonCount: 4, assignmentCount: 3,
      }),
      appendAudit: vi.fn().mockResolvedValue(undefined),
    };
    const result = await getAdminPreview(repository, { membershipId: "membership-1", actorId: "admin-1", now: new Date("2026-08-15T00:00:00Z") });
    expect(result).toMatchObject({ ok: true, preview: { kind: "student", className: "Morning Cohort" } });
    expect(JSON.stringify(result)).not.toMatch(/message|teacherNote|recording|answerKey|promptText/i);
    expect(repository.appendAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "admin.preview_opened", entityId: "membership-1" }));
  });

  it("rejects inactive and legacy class-admin memberships", async () => {
    const repository = { findMembership: vi.fn(), appendAudit: vi.fn() };
    repository.findMembership.mockResolvedValueOnce({ membershipId: "m1", role: "learner", status: "suspended" });
    await expect(getAdminPreview(repository, { membershipId: "m1", actorId: "a1", now: new Date() })).resolves.toEqual({ ok: false, code: "not_found" });
    repository.findMembership.mockResolvedValueOnce({ membershipId: "m2", role: "admin", status: "active" });
    await expect(getAdminPreview(repository, { membershipId: "m2", actorId: "a1", now: new Date() })).resolves.toEqual({ ok: false, code: "unsupported_role" });
    expect(repository.appendAudit).not.toHaveBeenCalled();
  });
});
