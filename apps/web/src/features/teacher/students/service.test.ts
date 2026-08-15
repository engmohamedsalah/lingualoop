import { describe, expect, it, vi } from "vitest";
import type { ScopedSessionUser } from "@lingualoop/types";
import {
  addTeacherNote,
  changeMembershipStatus,
  getStudentDetail,
  listRoster,
  normalizeRosterQuery,
  resetLearnerLevel,
  setLearnerLevel,
  buildRosterMembershipWhere,
} from "./service";

const actor: ScopedSessionUser = {
  id: "teacher-1",
  email: "teacher@example.com",
  name: "Nancy Teacher",
  platformRole: null,
  role: "teacher",
  orgId: "org-1",
  classGroupId: "class-1",
  membershipId: "teacher-membership",
  canTeach: true,
  canLearn: false,
  membershipCount: 1,
};

function repository() {
  return {
    listMemberships: vi.fn().mockResolvedValue({
      records: [
        {
          membershipId: "membership-1",
          learnerId: "learner-1",
          name: "Ahmed K.",
          email: "ahmed@example.com",
          status: "active",
          joinedAt: new Date("2026-08-01T00:00:00.000Z"),
          teacherVisibility: true,
          level: "B1",
          lastActiveAt: new Date("2026-08-10T00:00:00.000Z"),
        },
      ],
      nextCursor: null,
    }),
    findStudent: vi.fn(),
    createNote: vi.fn().mockResolvedValue({ id: "note-1" }),
    upsertLevel: vi.fn().mockResolvedValue(undefined),
    deleteLevel: vi.fn().mockResolvedValue(true),
    transitionMembership: vi.fn().mockResolvedValue(true),
  };
}

describe("teacher student management", () => {
  it("builds a tenant- and class-scoped roster search", () => {
    expect(buildRosterMembershipWhere({
      orgId: "org-1",
      classGroupId: "class-1",
      search: "student@example.com",
      status: "all",
      visibility: "all",
      sort: "name",
      cursor: null,
      pageSize: 25,
    })).toMatchObject({
      classGroupId: "class-1",
      role: "learner",
      classGroup: { orgId: "org-1" },
      user: { OR: [{ name: { contains: "student@example.com" } }, { email: { contains: "student@example.com" } }] },
    });
  });

  it("normalizes and clamps URL query input", () => {
    expect(normalizeRosterQuery({ search: `  ${"a".repeat(110)}  `, status: "bad", pageSize: "999" })).toEqual({
      search: "a".repeat(100),
      status: "all",
      visibility: "all",
      sort: "name",
      cursor: null,
      pageSize: 50,
    });
    expect(normalizeRosterQuery({ sort: "level" }).sort).toBe("name");
  });

  it("constrains roster search to the active class and hides private evidence", async () => {
    const db = repository();
    db.listMemberships.mockResolvedValue({
      records: [
        {
          membershipId: "membership-hidden",
          learnerId: "learner-hidden",
          name: "Hidden Learner",
          email: "hidden@example.com",
          status: "active",
          joinedAt: null,
          teacherVisibility: false,
          level: "C1",
          lastActiveAt: new Date(),
        },
      ],
      nextCursor: null,
    });

    const result = await listRoster(db, actor, { search: "  hidden " });

    expect(db.listMemberships).toHaveBeenCalledWith(expect.objectContaining({
      orgId: "org-1",
      classGroupId: "class-1",
      search: "hidden",
    }));
    expect(result.rows[0]).toMatchObject({ progressVisible: false, summary: null });
  });

  it("returns not_found for a learner outside the active class", async () => {
    const db = repository();
    db.findStudent.mockResolvedValue(null);

    await expect(getStudentDetail(db, actor, "foreign-user")).resolves.toEqual({
      ok: false,
      code: "student_not_found",
    });
    expect(db.findStudent).toHaveBeenCalledWith({ orgId: "org-1", classGroupId: "class-1", learnerId: "foreign-user" });
  });

  it("omits educational evidence when learner visibility is disabled", async () => {
    const db = repository();
    db.findStudent.mockResolvedValue(detailRecord({ teacherVisibility: false }));

    const result = await getStudentDetail(db, actor, "learner-1");
    expect(result).toMatchObject({ ok: true, student: { progressVisible: false, evidence: null } });
  });

  it("validates and scopes private teacher notes", async () => {
    const db = repository();
    db.findStudent.mockResolvedValue(detailRecord());

    await expect(addTeacherNote(db, actor, "learner-1", "   ")).resolves.toEqual({ ok: false, code: "invalid_note" });
    await expect(addTeacherNote(db, actor, "learner-1", "Needs pronunciation practice")).resolves.toEqual({ ok: true });
    expect(db.createNote).toHaveBeenCalledWith(expect.objectContaining({
      orgId: "org-1",
      classGroupId: "class-1",
      learnerId: "learner-1",
      authorId: "teacher-1",
      body: "Needs pronunciation practice",
    }));
  });

  it("allows private teacher notes when progress sharing is disabled", async () => {
    const db = repository();
    db.findStudent.mockResolvedValue(detailRecord({ teacherVisibility: false }));

    await expect(addTeacherNote(db, actor, "learner-1", "Membership follow-up")).resolves.toEqual({ ok: true });
    expect(db.createNote).toHaveBeenCalledOnce();
  });

  it("sets levels only when educational evidence is visible", async () => {
    const db = repository();
    db.findStudent.mockResolvedValue(detailRecord({ teacherVisibility: false }));
    await expect(setLearnerLevel(db, actor, "learner-1", "Reading", "B2")).resolves.toEqual({
      ok: false,
      code: "progress_hidden",
    });

    db.findStudent.mockResolvedValue(detailRecord());
    await expect(setLearnerLevel(db, actor, "learner-1", "Reading", "B2")).resolves.toEqual({ ok: true });
    expect(db.upsertLevel).toHaveBeenCalledWith(expect.objectContaining({
      learnerId: "learner-1",
      setById: "teacher-1",
      skill: "Reading",
      level: "B2",
    }));
  });

  it("does not mutate educational records after membership removal", async () => {
    const db = repository();
    db.findStudent.mockResolvedValue(detailRecord({ status: "removed" }));

    await expect(addTeacherNote(db, actor, "learner-1", "Archived note")).resolves.toEqual({
      ok: false,
      code: "student_not_found",
    });
    await expect(setLearnerLevel(db, actor, "learner-1", "Reading", "B2")).resolves.toEqual({
      ok: false,
      code: "student_not_found",
    });
    await expect(resetLearnerLevel(db, actor, "learner-1", "Reading")).resolves.toEqual({
      ok: false,
      code: "student_not_found",
    });
    expect(db.createNote).not.toHaveBeenCalled();
    expect(db.upsertLevel).not.toHaveBeenCalled();
    expect(db.deleteLevel).not.toHaveBeenCalled();
  });

  it("enforces membership transitions and requires a removal reason", async () => {
    const db = repository();
    db.findStudent.mockResolvedValue(detailRecord({ status: "active" }));

    await expect(changeMembershipStatus(db, actor, "learner-1", "removed", "")).resolves.toEqual({
      ok: false,
      code: "reason_required",
    });
    await expect(changeMembershipStatus(db, actor, "learner-1", "suspended", "Paused by teacher")).resolves.toEqual({ ok: true });
    expect(db.transitionMembership).toHaveBeenCalledWith(expect.objectContaining({
      membershipId: "membership-1",
      expectedStatus: "active",
      nextStatus: "suspended",
      actorId: "teacher-1",
    }));
  });

  it("does not reactivate a removed membership", async () => {
    const db = repository();
    db.findStudent.mockResolvedValue(detailRecord({ status: "removed" }));

    await expect(changeMembershipStatus(db, actor, "learner-1", "active", "")).resolves.toEqual({
      ok: false,
      code: "invalid_transition",
    });
    expect(db.transitionMembership).not.toHaveBeenCalled();
  });
});

function detailRecord(overrides: Record<string, unknown> = {}) {
  return {
    membershipId: "membership-1",
    learnerId: "learner-1",
    name: "Ahmed K.",
    email: "ahmed@example.com",
    status: "active",
    joinedAt: new Date("2026-08-01T00:00:00.000Z"),
    teacherVisibility: true,
    overrides: [{ skill: "Reading", level: "B1", source: "teacher" }],
    snapshots: [{ skill: "Reading", level: "B1", capturedAt: new Date("2026-08-02T00:00:00.000Z") }],
    assignments: [],
    attempts: [],
    learningItems: [],
    notes: [],
    history: [],
    ...overrides,
  };
}
