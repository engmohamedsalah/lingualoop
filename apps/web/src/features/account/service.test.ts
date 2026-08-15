import { describe, expect, it, vi } from "vitest";
import { buildOwnDataExport, cancelAccountDeletion, requestAccountDeletion } from "./service";

describe("account operations", () => {
  it("builds a versioned export from explicit owned allowlists without secrets", () => {
    const exported = buildOwnDataExport({
      generatedAt: new Date("2026-08-15T12:00:00.000Z"),
      profile: { id: "u1", email: "learner@example.com", name: "Learner", nativeLanguage: "Arabic", createdAt: new Date("2026-01-01T00:00:00.000Z") },
      memberships: [{ id: "m1", role: "learner", status: "active", className: "Morning", organizationName: "Academy" }],
      learningItems: [{ id: "i1", aspect: "Vocabulary", fields: "{\"f1\":\"hello\"}", cefrLevel: "A1", skill: "Reading", status: "learning", createdAt: new Date("2026-01-02T00:00:00.000Z") }],
      practiceAttempts: [],
      testAttempts: [],
    });
    expect(exported.version).toBe(1);
    expect(JSON.stringify(exported)).not.toMatch(/password|tokenHash|answerKey|teacherNote/i);
    expect(exported.profile.email).toBe("learner@example.com");
  });

  it("deduplicates pending deletion requests and supports owner cancellation", async () => {
    const db = {
      findPendingDeletion: vi.fn().mockResolvedValueOnce({ id: "d1", status: "requested" }).mockResolvedValueOnce(null),
      createDeletion: vi.fn().mockResolvedValue({ id: "d2", status: "requested" }),
      cancelDeletion: vi.fn().mockResolvedValue(1),
      appendAudit: vi.fn().mockResolvedValue(undefined),
    };
    await expect(requestAccountDeletion(db, { userId: "u1", reason: "No longer needed", now: new Date() })).resolves.toMatchObject({ id: "d1", replayed: true });
    await expect(requestAccountDeletion(db, { userId: "u1", reason: "No longer needed", now: new Date() })).resolves.toMatchObject({ id: "d2", replayed: false });
    await expect(cancelAccountDeletion(db, { userId: "u1", requestId: "d2", now: new Date() })).resolves.toEqual({ ok: true });
    expect(db.cancelDeletion).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", requestId: "d2" }));
  });
});
