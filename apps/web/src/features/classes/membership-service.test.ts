import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptClassInvite,
  addExistingLearner,
  cancelJoinRequest,
  createManagedClass,
  createTargetedInvite,
  previewClassByCode,
  previewClassInvite,
  prepareLearnerAccess,
  requestClassJoin,
  resolveJoinRequest,
  revokeInvite,
  rotateClassCode,
} from "./membership-service";

const now = new Date("2026-08-14T12:00:00.000Z");
const pepper = "test-class-code-pepper-0123456789abcdef";

const joinCode = {
  id: "code-1",
  classGroupId: "class-1",
  expiresAt: null,
  maxUses: null,
  useCount: 0,
  revokedAt: null,
  acceptedById: null,
  classGroup: {
    id: "class-1",
    name: "Morning Cohort",
    termLabel: "Autumn term",
    org: { name: "Morning Academy" },
    primaryInstructor: { name: "Nancy Teacher" },
  },
};

function repository() {
  return {
    findJoinCodeByHash: vi.fn().mockResolvedValue(joinCode),
    findRequestByClassAndLearner: vi.fn().mockResolvedValue(null),
    findMembership: vi.fn().mockResolvedValue(null),
    createOrGetRequest: vi.fn().mockResolvedValue({ id: "request-1", status: "pending" }),
    resetRequestToPending: vi.fn(),
    cancelPendingRequest: vi.fn().mockResolvedValue(false),
  };
}

describe("previewClassByCode", () => {
  it("returns only the privacy-safe class preview and current request state", async () => {
    const db = repository();
    db.findRequestByClassAndLearner.mockResolvedValue({ id: "request-1", status: "pending" });

    const result = await previewClassByCode(db, {
      learnerId: "learner-1",
      code: " morning-24 ",
      now,
      pepper,
    });

    expect(result).toEqual({
      ok: true,
      preview: {
        classGroupId: "class-1",
        organizationName: "Morning Academy",
        className: "Morning Cohort",
        termLabel: "Autumn term",
        primaryTeacherName: "Nancy Teacher",
        requestState: "pending",
      },
    });
    expect(result).not.toHaveProperty("preview.memberCount");
    expect(result).not.toHaveProperty("preview.primaryTeacherEmail");
  });

  it.each([
    ["unknown", null],
    ["expired", { ...joinCode, expiresAt: new Date("2026-08-14T11:59:59.000Z") }],
    ["revoked", { ...joinCode, revokedAt: new Date("2026-08-14T11:00:00.000Z") }],
    ["exhausted", { ...joinCode, maxUses: 2, useCount: 2 }],
  ])("returns the same unavailable result for an %s code", async (_label, record) => {
    const db = repository();
    db.findJoinCodeByHash.mockResolvedValue(record);

    await expect(
      previewClassByCode(db, { learnerId: "learner-1", code: "MORNING24", now, pepper }),
    ).resolves.toEqual({ ok: false, code: "class_unavailable" });
  });
});

describe("requestClassJoin", () => {
  let db: ReturnType<typeof repository>;

  beforeEach(() => {
    db = repository();
  });

  it("creates a pending request without creating a membership", async () => {
    await expect(
      requestClassJoin(db, {
        learnerId: "learner-1",
        code: "MORNING24",
        message: "I attend on Tuesdays",
        now,
        pepper,
      }),
    ).resolves.toEqual({ ok: true, requestId: "request-1", status: "pending" });

    expect(db.createOrGetRequest).toHaveBeenCalledWith({
      classGroupId: "class-1",
      joinCodeId: "code-1",
      learnerId: "learner-1",
      message: "I attend on Tuesdays",
      requestedAt: now,
    });
  });

  it("returns an existing pending request on retry", async () => {
    db.findRequestByClassAndLearner.mockResolvedValue({ id: "request-existing", status: "pending" });

    await expect(
      requestClassJoin(db, { learnerId: "learner-1", code: "MORNING24", message: "", now, pepper }),
    ).resolves.toEqual({ ok: true, requestId: "request-existing", status: "pending" });
    expect(db.createOrGetRequest).not.toHaveBeenCalled();
  });

  it.each(["rejected", "cancelled"])("resets a %s request to pending", async (status) => {
    db.findRequestByClassAndLearner.mockResolvedValue({ id: "request-existing", status });
    db.resetRequestToPending.mockResolvedValue({ id: "request-existing", status: "pending" });

    await expect(
      requestClassJoin(db, { learnerId: "learner-1", code: "MORNING24", message: "Retry", now, pepper }),
    ).resolves.toEqual({ ok: true, requestId: "request-existing", status: "pending" });
  });

  it("does not create a request for an active member", async () => {
    db.findMembership.mockResolvedValue({ id: "membership-1", status: "active" });

    await expect(
      requestClassJoin(db, { learnerId: "learner-1", code: "MORNING24", message: "", now, pepper }),
    ).resolves.toEqual({ ok: false, code: "already_member" });
    expect(db.createOrGetRequest).not.toHaveBeenCalled();
  });

  it.each(["invited", "suspended", "removed"])("does not bypass a %s membership lifecycle", async (status) => {
    db.findMembership.mockResolvedValue({ id: "membership-1", status });

    await expect(
      requestClassJoin(db, { learnerId: "learner-1", code: "MORNING24", message: "", now, pepper }),
    ).resolves.toEqual({ ok: false, code: "membership_unavailable" });
  });
});

describe("cancelJoinRequest", () => {
  it("cancels only the learner's own pending request", async () => {
    const db = repository();
    db.cancelPendingRequest.mockResolvedValue(true);

    await expect(
      cancelJoinRequest(db, { learnerId: "learner-1", requestId: "request-1", now }),
    ).resolves.toEqual({ ok: true, status: "cancelled" });
    expect(db.cancelPendingRequest).toHaveBeenCalledWith({
      learnerId: "learner-1",
      requestId: "request-1",
      cancelledAt: now,
    });
  });

  it("returns unavailable when ownership or state does not match", async () => {
    const db = repository();
    await expect(
      cancelJoinRequest(db, { learnerId: "learner-2", requestId: "request-1", now }),
    ).resolves.toEqual({ ok: false, code: "request_unavailable" });
  });
});

function managementRepository() {
  return {
    findManageableJoinRequest: vi.fn(),
    approveJoinRequest: vi.fn(),
    rejectJoinRequest: vi.fn(),
    findManageableClass: vi.fn().mockResolvedValue({ id: "class-1", orgId: "org-1", name: "Morning Cohort" }),
    findUserByEmail: vi.fn(),
    findMembership: vi.fn().mockResolvedValue(null),
    addActiveMembership: vi.fn().mockResolvedValue({
      ok: true,
      membershipId: "membership-new",
    }),
    replaceTargetedInvite: vi.fn().mockResolvedValue({ id: "invite-1" }),
    findManageableInvite: vi.fn(),
    revokeInvite: vi.fn().mockResolvedValue(true),
    replaceClassJoinCode: vi.fn().mockResolvedValue({ id: "code-new" }),
    createClassWithOwnerMembership: vi.fn().mockResolvedValue({
      ok: true,
      classGroupId: "class-new",
      membershipId: "membership-teacher",
      codeId: "code-new",
    }),
  };
}

const teacherActor = { id: "teacher-1", orgId: "org-1", classGroupId: "class-1", role: "teacher" as const };

describe("resolveJoinRequest", () => {
  it("approves a scoped pending request and activates one learner membership", async () => {
    const db = managementRepository();
    db.findManageableJoinRequest.mockResolvedValue({
      id: "request-1",
      classGroupId: "class-1",
      learnerId: "learner-1",
      status: "pending",
    });
    db.approveJoinRequest.mockResolvedValue({ ok: true, membershipId: "membership-new" });

    await expect(
      resolveJoinRequest(db, { actor: teacherActor, requestId: "request-1", decision: "approve", now }),
    ).resolves.toEqual({ ok: true, status: "approved", membershipId: "membership-new" });
  });

  it("does not reveal a request outside the actor's teaching scope", async () => {
    const db = managementRepository();
    db.findManageableJoinRequest.mockResolvedValue(null);
    await expect(
      resolveJoinRequest(db, { actor: teacherActor, requestId: "foreign", decision: "approve", now }),
    ).resolves.toEqual({ ok: false, code: "request_not_found" });
  });
});

describe("createManagedClass", () => {
  it("creates a teacher class with a hashed initial join code", async () => {
    const db = managementRepository();

    await expect(
      createManagedClass(db, {
        actor: teacherActor,
        name: " Evening Cohort ",
        termLabel: " Autumn term ",
        rawCode: "evening-24",
        pepper,
        now,
      }),
    ).resolves.toEqual({
      ok: true,
      classGroupId: "class-new",
      membershipId: "membership-teacher",
      plaintextCode: "EVENING24",
    });
    expect(db.createClassWithOwnerMembership).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Evening Cohort",
        termLabel: "Autumn term",
        codeHash: expect.not.stringContaining("EVENING24"),
        codeHint: "...NG24",
      }),
    );
  });

  it("rejects invalid names and codes before writing", async () => {
    const db = managementRepository();

    await expect(
      createManagedClass(db, {
        actor: teacherActor,
        name: "X",
        termLabel: "",
        rawCode: "short",
        pepper,
        now,
      }),
    ).resolves.toEqual({ ok: false, code: "invalid_class" });
    expect(db.createClassWithOwnerMembership).not.toHaveBeenCalled();
  });
});

describe("addExistingLearner", () => {
  it("normalizes exact email and creates an active learner membership", async () => {
    const db = managementRepository();
    db.findUserByEmail.mockResolvedValue({ id: "learner-1" });

    await expect(
      addExistingLearner(db, {
        actor: teacherActor,
        classGroupId: "class-1",
        email: " LEARNER@Example.com ",
        now,
      }),
    ).resolves.toEqual({ ok: true, membershipId: "membership-new", replayed: false });
    expect(db.findUserByEmail).toHaveBeenCalledWith("learner@example.com");
  });

  it("signals that an unknown email needs an invitation without creating a membership", async () => {
    const db = managementRepository();
    db.findUserByEmail.mockResolvedValue(null);
    await expect(
      addExistingLearner(db, {
        actor: teacherActor,
        classGroupId: "class-1",
        email: "new@example.com",
        now,
      }),
    ).resolves.toEqual({ ok: false, code: "invitation_required" });
    expect(db.addActiveMembership).not.toHaveBeenCalled();
  });

  it("does not silently reactivate a suspended learner", async () => {
    const db = managementRepository();
    db.findUserByEmail.mockResolvedValue({ id: "learner-1" });
    db.findMembership.mockResolvedValue({ id: "membership-old", status: "suspended" });
    await expect(
      addExistingLearner(db, {
        actor: teacherActor,
        classGroupId: "class-1",
        email: "learner@example.com",
        now,
      }),
    ).resolves.toEqual({ ok: false, code: "membership_requires_review" });
  });
});

describe("prepareLearnerAccess", () => {
  const input = {
    actor: teacherActor,
    classGroupId: "class-1",
    email: "person@another-school.test",
    rawToken: "Raw_Token-1",
    pepper,
    appUrl: "http://localhost:3000",
    now,
  };

  it("returns the same shareable-link contract for an existing cross-school identity", async () => {
    const db = managementRepository();
    db.findUserByEmail.mockResolvedValue({ id: "shared-identity" });
    const delivery = { deliver: vi.fn().mockResolvedValue({ kind: "development_copy_link", acceptUrl: "/invite/raw" }) };

    await expect(prepareLearnerAccess(db, delivery, input)).resolves.toMatchObject({
      ok: true,
      inviteId: "invite-1",
      delivery: { kind: "development_copy_link", acceptUrl: "/invite/raw" },
    });
    expect(db.addActiveMembership).toHaveBeenCalledWith(expect.objectContaining({
      classGroupId: "class-1",
      learnerId: "shared-identity",
    }));
  });

  it("returns the same shareable-link contract for an email without an account", async () => {
    const db = managementRepository();
    db.findUserByEmail.mockResolvedValue(null);
    const delivery = { deliver: vi.fn().mockResolvedValue({ kind: "development_copy_link", acceptUrl: "/invite/raw" }) };

    await expect(prepareLearnerAccess(db, delivery, input)).resolves.toMatchObject({
      ok: true,
      inviteId: "invite-1",
      delivery: { kind: "development_copy_link", acceptUrl: "/invite/raw" },
    });
    expect(db.addActiveMembership).not.toHaveBeenCalled();
  });

  it("does not reveal why current-class access needs review", async () => {
    const db = managementRepository();
    db.findUserByEmail.mockResolvedValue({ id: "learner-1" });
    db.findMembership.mockResolvedValue({ id: "membership-old", status: "suspended" });
    const delivery = { deliver: vi.fn() };

    await expect(prepareLearnerAccess(db, delivery, input)).resolves.toEqual({ ok: false, code: "access_unavailable" });
    expect(delivery.deliver).not.toHaveBeenCalled();
  });
});

describe("teacher invitations and code rotation", () => {
  it("stores a hashed targeted invite and returns its one-time delivery result", async () => {
    const db = managementRepository();
    const delivery = { deliver: vi.fn().mockResolvedValue({ kind: "development_copy_link", acceptUrl: "/invite/raw" }) };

    await expect(
      createTargetedInvite(db, delivery, {
        actor: teacherActor,
        classGroupId: "class-1",
        email: "new@example.com",
        rawToken: "Raw_Token-1",
        pepper,
        appUrl: "http://localhost:3000",
        now,
      }),
    ).resolves.toEqual({
      ok: true,
      inviteId: "invite-1",
      delivery: { kind: "development_copy_link", acceptUrl: "/invite/raw" },
    });
    expect(db.replaceTargetedInvite).toHaveBeenCalledWith(
      expect.objectContaining({ email: "new@example.com", tokenHash: expect.not.stringContaining("Raw_Token-1") }),
    );
  });

  it("revokes only an invitation in the teacher's scope", async () => {
    const db = managementRepository();
    db.findManageableInvite.mockResolvedValue({ id: "invite-1", classGroupId: "class-1" });
    await expect(revokeInvite(db, { actor: teacherActor, inviteId: "invite-1", now })).resolves.toEqual({ ok: true });
  });

  it("rotates the class code and returns plaintext only once", async () => {
    const db = managementRepository();
    await expect(
      rotateClassCode(db, {
        actor: teacherActor,
        classGroupId: "class-1",
        rawCode: "NEW-CODE-7",
        pepper,
        now,
      }),
    ).resolves.toEqual({ ok: true, codeId: "code-new", plaintextCode: "NEWCODE7" });
    expect(db.replaceClassJoinCode).toHaveBeenCalledWith(
      expect.objectContaining({ codeHash: expect.not.stringContaining("NEWCODE7"), codeHint: "...ODE7" }),
    );
  });
});

const classInvite = {
  id: "invite-1",
  classGroupId: "class-1",
  email: "learner@example.com",
  expiresAt: new Date("2026-08-21T12:00:00.000Z"),
  maxUses: 1,
  useCount: 0,
  revokedAt: null,
  classGroup: {
    id: "class-1",
    name: "Morning Cohort",
    termLabel: "Autumn term",
    org: { name: "Morning Academy" },
    primaryInstructor: { name: "Nancy Teacher" },
  },
};

function invitationRepository() {
  return {
    findInviteByHash: vi.fn().mockResolvedValue(classInvite),
    acceptInvite: vi.fn().mockResolvedValue({ ok: true, membershipId: "membership-1" }),
  };
}

describe("class invitation acceptance", () => {
  it("previews only safe class identity for a usable invitation", async () => {
    const db = invitationRepository();

    await expect(previewClassInvite(db, { rawToken: "Raw_Token-1", pepper, now })).resolves.toEqual({
      ok: true,
      preview: {
        organizationName: "Morning Academy",
        className: "Morning Cohort",
        termLabel: "Autumn term",
        primaryTeacherName: "Nancy Teacher",
      },
    });
  });

  it.each([
    ["unknown", null],
    ["expired", { ...classInvite, expiresAt: now }],
    ["revoked", { ...classInvite, revokedAt: new Date("2026-08-14T11:00:00.000Z") }],
    ["used", { ...classInvite, useCount: 1 }],
  ])("uses one public unavailable result for an %s invite", async (_label, record) => {
    const db = invitationRepository();
    db.findInviteByHash.mockResolvedValue(record);

    await expect(previewClassInvite(db, { rawToken: "Raw_Token-1", pepper, now })).resolves.toEqual({
      ok: false,
      code: "invite_unavailable",
    });
  });

  it("accepts with the signed-in user's normalized matching email", async () => {
    const db = invitationRepository();

    await expect(
      acceptClassInvite(db, {
        rawToken: "Raw_Token-1",
        pepper,
        userId: "learner-1",
        userEmail: " Learner@Example.com ",
        now,
      }),
    ).resolves.toEqual({ ok: true, membershipId: "membership-1" });
    expect(db.acceptInvite).toHaveBeenCalledWith({
      inviteId: "invite-1",
      userId: "learner-1",
      userEmail: "learner@example.com",
      acceptedAt: now,
    });
  });

  it("does not reveal whether a token or targeted email mismatched", async () => {
    const db = invitationRepository();

    await expect(
      acceptClassInvite(db, {
        rawToken: "Raw_Token-1",
        pepper,
        userId: "learner-2",
        userEmail: "other@example.com",
        now,
      }),
    ).resolves.toEqual({ ok: false, code: "invite_unavailable" });
    expect(db.acceptInvite).not.toHaveBeenCalled();
  });

  it("replays a consumed invitation only for the learner who already accepted it", async () => {
    const db = invitationRepository();
    db.findInviteByHash.mockResolvedValue({
      ...classInvite,
      useCount: 1,
      acceptedById: "learner-1",
    });

    await expect(
      acceptClassInvite(db, {
        rawToken: "Raw_Token-1",
        pepper,
        userId: "learner-1",
        userEmail: "learner@example.com",
        now,
      }),
    ).resolves.toEqual({ ok: true, membershipId: "membership-1" });
  });
});
