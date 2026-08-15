import { describe, expect, it, vi } from "vitest";
import { changeUserMembership, completeAccountDeletion } from "./service";

const actor = { id: "admin-1" };

describe("system administration", () => {
  it("changes a membership across schools after a server-side lookup and audits its school", async () => {
    const now = new Date("2026-08-15T00:00:00.000Z");
    const repository = {
      findMembership: vi.fn().mockResolvedValue({
        id: "membership-1",
        userId: "student-1",
        orgId: "school-2",
        role: "learner",
        status: "active",
      }),
      updateMembership: vi.fn().mockResolvedValue(undefined),
      appendAudit: vi.fn().mockResolvedValue(undefined),
    };

    await expect(
      changeUserMembership(repository, actor, {
        membershipId: "membership-1",
        role: "learner",
        status: "suspended",
        now,
      }),
    ).resolves.toEqual({ ok: true });
    expect(repository.findMembership).toHaveBeenCalledWith({ membershipId: "membership-1" });
    expect(repository.appendAudit).toHaveBeenCalledWith(expect.objectContaining({
      orgId: "school-2",
      actorId: "admin-1",
      action: "admin.membership_changed",
    }));
  });

  it("rejects a missing membership and changing the actor's own access", async () => {
    const repository = {
      findMembership: vi.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: "membership-2", userId: "admin-1", orgId: "school-1", role: "teacher", status: "active" }),
      updateMembership: vi.fn(),
      appendAudit: vi.fn(),
    };
    const input = { membershipId: "membership-1", role: "teacher" as const, status: "active" as const, now: new Date() };
    await expect(changeUserMembership(repository, actor, input)).resolves.toEqual({ ok: false, code: "not_found" });
    await expect(changeUserMembership(repository, actor, { ...input, membershipId: "membership-2", status: "suspended" }))
      .resolves.toEqual({ ok: false, code: "self_change_denied" });
  });

  it("protects System Admin identities from account deletion", async () => {
    const repository = {
      findApprovedDeletion: vi.fn().mockResolvedValue({
        id: "deletion-1",
        userId: "admin-2",
        email: "other-admin@example.com",
        platformRole: "system_admin",
        primaryOrgId: null,
      }),
      completeDeletion: vi.fn(),
    };

    await expect(completeAccountDeletion(repository, actor, {
      requestId: "deletion-1",
      replacementPasswordHash: "hash",
      now: new Date(),
    })).resolves.toEqual({ ok: false, code: "system_admin_protected" });
    expect(repository.completeDeletion).not.toHaveBeenCalled();
  });

  it("completes an approved deletion globally", async () => {
    const repository = {
      findApprovedDeletion: vi.fn().mockResolvedValue({
        id: "deletion-1",
        userId: "student-1",
        email: "student@example.com",
        platformRole: null,
        primaryOrgId: "school-2",
      }),
      completeDeletion: vi.fn().mockResolvedValue(true),
    };

    await expect(completeAccountDeletion(repository, actor, {
      requestId: "deletion-1",
      replacementPasswordHash: "hash",
      now: new Date("2026-08-15T00:00:00.000Z"),
    })).resolves.toEqual({ ok: true });
    expect(repository.completeDeletion).toHaveBeenCalledWith(expect.objectContaining({
      actorId: "admin-1",
      orgId: "school-2",
      userId: "student-1",
    }));
  });
});
