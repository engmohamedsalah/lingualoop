import { describe, expect, it, vi } from "vitest";
import { getSystemOverview } from "./overview-service";

describe("System Admin overview", () => {
  it("returns global counts without requiring an organization scope", async () => {
    const repository = {
      countSchools: vi.fn().mockResolvedValue(2),
      countClasses: vi.fn().mockResolvedValue(4),
      countTeachers: vi.fn().mockResolvedValue(3),
      countStudents: vi.fn().mockResolvedValue(18),
      countPendingJoinRequests: vi.fn().mockResolvedValue(5),
      countPendingAccountRequests: vi.fn().mockResolvedValue(1),
      countSuspendedMemberships: vi.fn().mockResolvedValue(2),
      countClassesWithoutTeacher: vi.fn().mockResolvedValue(1),
      listRecentAuditEvents: vi.fn().mockResolvedValue([
        { id: "audit-1", action: "admin.membership_changed", entityType: "membership", entityId: "m1", createdAt: new Date("2026-08-15T10:00:00.000Z") },
      ]),
    };

    await expect(getSystemOverview(repository)).resolves.toEqual({
      schoolCount: 2,
      classCount: 4,
      teacherCount: 3,
      studentCount: 18,
      pendingJoinRequestCount: 5,
      pendingAccountRequestCount: 1,
      suspendedMembershipCount: 2,
      classWithoutTeacherCount: 1,
      recentAuditEvents: [
        { id: "audit-1", action: "admin.membership_changed", entityType: "membership", entityId: "m1", createdAt: new Date("2026-08-15T10:00:00.000Z") },
      ],
    });

    expect(repository.countSchools).toHaveBeenCalledWith();
    expect(repository.countClasses).toHaveBeenCalledWith();
  });
});
