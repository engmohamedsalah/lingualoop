import { describe, expect, it, vi } from "vitest";
import type { ScopedSessionUser } from "@lingualoop/types";
import { archiveRoot, clonePublishedToDraft, publishDraft, type ContentVersionRepository } from "./version-service";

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

function repository(): ContentVersionRepository {
  return {
    findRoot: vi.fn().mockResolvedValue({ id: "lesson-1", orgId: "org-1", authorId: "teacher-1", status: "published" }),
    findDraft: vi.fn().mockResolvedValue(null),
    findLatestPublished: vi.fn().mockResolvedValue({ id: "published-v1", versionNumber: 1 }),
    cloneVersion: vi.fn().mockResolvedValue({ id: "draft-v2", versionNumber: 2, status: "draft" }),
    findVersion: vi.fn().mockResolvedValue({
      id: "draft-v2",
      rootId: "lesson-1",
      orgId: "org-1",
      authorId: "teacher-1",
      status: "draft",
      contentCount: 2,
      invalidCount: 0,
    }),
    publishVersion: vi.fn().mockResolvedValue(true),
    archiveOwnedRoot: vi.fn().mockResolvedValue(true),
  };
}

describe("content version policy", () => {
  it("clones a sealed version instead of mutating it", async () => {
    const db = repository();
    await expect(clonePublishedToDraft(db, { actor, rootId: "lesson-1", kind: "lesson" })).resolves.toEqual({
      ok: true,
      draft: { id: "draft-v2", versionNumber: 2, status: "draft" },
    });
    expect(db.cloneVersion).toHaveBeenCalledWith({
      kind: "lesson",
      rootId: "lesson-1",
      sourceVersionId: "published-v1",
      versionNumber: 2,
      actorId: "teacher-1",
    });
  });

  it("rejects foreign ownership and returns an existing draft idempotently", async () => {
    const foreign = repository();
    vi.mocked(foreign.findRoot).mockResolvedValue({ id: "lesson-1", orgId: "org-1", authorId: "other", status: "published" });
    await expect(clonePublishedToDraft(foreign, { actor, rootId: "lesson-1", kind: "lesson" })).resolves.toEqual({
      ok: false,
      code: "not_found",
    });

    const replay = repository();
    vi.mocked(replay.findDraft).mockResolvedValue({ id: "draft-v2", versionNumber: 2 });
    await expect(clonePublishedToDraft(replay, { actor, rootId: "lesson-1", kind: "lesson" })).resolves.toMatchObject({
      ok: true,
      replayed: true,
    });
    expect(replay.cloneVersion).not.toHaveBeenCalled();
  });

  it("publishes only a complete owned draft using compare-and-set", async () => {
    const db = repository();
    await expect(publishDraft(db, { actor, versionId: "draft-v2", kind: "lesson" })).resolves.toEqual({ ok: true });
    expect(db.publishVersion).toHaveBeenCalledWith({ kind: "lesson", versionId: "draft-v2", publishedAt: expect.any(Date) });

    vi.mocked(db.findVersion).mockResolvedValue({
      id: "draft-v3",
      rootId: "lesson-1",
      orgId: "org-1",
      authorId: "teacher-1",
      status: "draft",
      contentCount: 0,
      invalidCount: 0,
    });
    await expect(publishDraft(db, { actor, versionId: "draft-v3", kind: "lesson" })).resolves.toEqual({
      ok: false,
      code: "incomplete",
    });
  });

  it("archives only an owned root", async () => {
    const db = repository();
    await expect(archiveRoot(db, { actor, rootId: "lesson-1", kind: "lesson" })).resolves.toEqual({ ok: true });
    expect(db.archiveOwnedRoot).toHaveBeenCalledWith({ kind: "lesson", rootId: "lesson-1", orgId: "org-1", authorId: "teacher-1" });
  });
});
