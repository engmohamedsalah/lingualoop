import { describe, expect, it, vi } from "vitest";
import { listAdminRelationships, listAdminPeople } from "./catalog-service";

describe("System Admin catalog", () => {
  it("lists teacher-class-student relationships globally with bounded pagination", async () => {
    const rows = [
      {
        membershipId: "student-membership-1",
        schoolId: "school-1",
        schoolName: "Morning Academy",
        classId: "class-1",
        className: "Morning Cohort",
        teacherId: "teacher-1",
        teacherName: "Nancy Okafor",
        studentId: "student-1",
        studentName: "Ahmed K.",
        status: "active",
      },
    ];
    const repository = { listRelationships: vi.fn().mockResolvedValue(rows) };

    await expect(
      listAdminRelationships(repository, { query: "  morning  ", limit: 500 }),
    ).resolves.toEqual({ items: rows, nextCursor: null });
    expect(repository.listRelationships).toHaveBeenCalledWith({
      query: "morning",
      schoolId: undefined,
      classId: undefined,
      cursor: undefined,
      take: 51,
    });
  });

  it("filters people by class role without treating System Admin as a class role", async () => {
    const repository = { listPeople: vi.fn().mockResolvedValue([]) };
    await listAdminPeople(repository, { role: "teacher", query: "nancy" });
    expect(repository.listPeople).toHaveBeenCalledWith({
      query: "nancy",
      role: "teacher",
      status: undefined,
      schoolId: undefined,
      classId: undefined,
      cursor: undefined,
      take: 26,
    });
  });
});
