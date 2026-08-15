import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSession: vi.fn(),
  createMembership: vi.fn(),
  createNotification: vi.fn(),
  createUser: vi.fn(),
  destroySession: vi.fn(),
  findClass: vi.fn(),
  findMemberships: vi.fn(),
  findUser: vi.fn(),
  hashPassword: vi.fn(),
  issueAccountToken: vi.fn(),
  sendEmail: vi.fn(),
  verifyPassword: vi.fn(),
}));

vi.mock("@lingualoop/db", () => ({
  prisma: {
    classGroup: { findUnique: mocks.findClass },
    membership: { create: mocks.createMembership, findMany: mocks.findMemberships },
    notification: { create: mocks.createNotification },
    user: { create: mocks.createUser, findUnique: mocks.findUser },
  },
}));

vi.mock("@/lib/auth", () => ({
  createSession: mocks.createSession,
  destroySession: mocks.destroySession,
  hashPassword: mocks.hashPassword,
  verifyPassword: mocks.verifyPassword,
}));

vi.mock("./account-token-service", () => ({
  createPrismaAccountTokenRepository: vi.fn(() => ({})),
  issueAccountToken: mocks.issueAccountToken,
}));

vi.mock("@/lib/email/development-outbox", () => ({
  DevelopmentOutboxEmailService: class {
    send = mocks.sendEmail;
  },
}));

import { loginAction, registerAction } from "./actions";

function validLoginForm(): FormData {
  const data = new FormData();
  data.set("email", "person@example.com");
  data.set("password", "password123");
  return data;
}

function validRegistrationForm(): FormData {
  const data = new FormData();
  data.set("name", "New Learner");
  data.set("email", "new@example.com");
  data.set("password", "password123");
  return data;
}

const loginUser = {
  id: "u1",
  email: "person@example.com",
  passwordHash: "stored-hash",
  name: "Person",
  nativeLanguage: "English",
  role: "learner",
  platformRole: null,
  targetExam: null,
  targetScore: null,
  targetDate: null,
  recordingConsent: true,
  teacherVisibility: true,
  leaderboardVisible: false,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

function activeMembership(id: string, role: "learner" | "teacher" | "admin") {
  return { id, role, status: "active", classGroupId: `class-${id}`, classGroup: { orgId: `org-${id}` } };
}

describe("loginAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { existingUser: null, passwordValid: false },
    { existingUser: loginUser, passwordValid: false },
  ])("returns the same error for invalid credentials", async ({ existingUser, passwordValid }) => {
    mocks.findUser.mockResolvedValue(existingUser);
    mocks.verifyPassword.mockResolvedValue(passwordValid);

    await expect(loginAction(validLoginForm())).resolves.toEqual({
      ok: false,
      error: "Invalid email or password.",
    });
  });

  it("selects the only active class membership in the new session", async () => {
    mocks.findUser.mockResolvedValue(loginUser);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.findMemberships.mockResolvedValue([activeMembership("m1", "learner")]);

    await expect(loginAction(validLoginForm())).resolves.toEqual({ ok: true, redirect: "/app" });
    expect(mocks.createSession).toHaveBeenCalledWith("u1", "m1");
  });

  it("creates a membershipless System Admin session", async () => {
    mocks.findUser.mockResolvedValue({ ...loginUser, platformRole: "system_admin" });
    mocks.verifyPassword.mockResolvedValue(true);

    await expect(loginAction(validLoginForm())).resolves.toEqual({ ok: true, redirect: "/admin" });
    expect(mocks.createSession).toHaveBeenCalledWith("u1", null);
    expect(mocks.findMemberships).not.toHaveBeenCalled();
  });

  it("ignores the inert legacy user role", async () => {
    mocks.findUser.mockResolvedValue({ ...loginUser, role: "admin", platformRole: null });
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.findMemberships.mockResolvedValue([]);

    await expect(loginAction(validLoginForm())).resolves.toEqual({ ok: true, redirect: "/join" });
  });

  it("sends a membershipless identity to joining with no active claim", async () => {
    mocks.findUser.mockResolvedValue(loginUser);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.findMemberships.mockResolvedValue([]);

    await expect(loginAction(validLoginForm())).resolves.toEqual({ ok: true, redirect: "/join" });
    expect(mocks.createSession).toHaveBeenCalledWith("u1", null);
  });

  it("requires an explicit choice when multiple active class memberships exist", async () => {
    mocks.findUser.mockResolvedValue(loginUser);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.findMemberships.mockResolvedValue([
      activeMembership("m1", "teacher"),
      activeMembership("m2", "learner"),
    ]);

    await expect(loginAction(validLoginForm())).resolves.toEqual({ ok: true, redirect: "/choose-class" });
    expect(mocks.createSession).toHaveBeenCalledWith("u1", null);
  });

  it("returns to a validated invitation after authentication", async () => {
    mocks.findUser.mockResolvedValue(loginUser);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.findMemberships.mockResolvedValue([]);
    const form = validLoginForm();
    form.set("returnTo", "/invite/Raw_Token-1");

    await expect(loginAction(form)).resolves.toEqual({
      ok: true,
      redirect: "/invite/Raw_Token-1",
    });
  });
});

describe("registerAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUser.mockResolvedValue(null);
    mocks.hashPassword.mockResolvedValue("stored-hash");
    mocks.createUser.mockResolvedValue({ id: "u-new" });
    mocks.issueAccountToken.mockResolvedValue({ id: "token-1", token: "a".repeat(64), expiresAt: new Date("2026-08-16T00:00:00.000Z") });
    mocks.sendEmail.mockResolvedValue({ id: "email-1" });
    mocks.findClass.mockResolvedValue({ id: "class-morning" });
  });

  it("creates a membershipless learner and sends them to the approval-first join flow", async () => {
    await expect(registerAction(validRegistrationForm())).resolves.toEqual({ ok: true, redirect: "/join" });

    expect(mocks.createMembership).not.toHaveBeenCalled();
    expect(mocks.createNotification).not.toHaveBeenCalled();
    expect(mocks.createSession).toHaveBeenCalledWith("u-new", null);
    expect(mocks.createUser).toHaveBeenCalledWith({
      data: expect.not.objectContaining({ role: expect.anything() }),
    });
    expect(mocks.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "new@example.com", template: "verify_email" }));
  });

  it("returns a new learner to a validated invitation", async () => {
    const form = validRegistrationForm();
    form.set("returnTo", "/invite/Raw_Token-1");

    await expect(registerAction(form)).resolves.toEqual({
      ok: true,
      redirect: "/invite/Raw_Token-1",
    });
  });
});
