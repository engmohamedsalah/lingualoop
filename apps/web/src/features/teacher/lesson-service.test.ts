import { describe, expect, it, vi } from "vitest";
import { updateOwnedLesson } from "./lesson-service";

const scope = { teacherId: "teacher-1", orgId: "org-1", classGroupId: "class-1" };
const input = {
  scope,
  lessonId: "lesson-1",
  title: "Updated lesson",
  description: "New description",
  objective: "New objective",
  cefrLevel: "B2",
  skills: ["Reading", "Writing"],
  items: [
    { aspect: "Vocabulary", fields: { f1: "sustainable" }, cefrLevel: "B2", skill: "Reading" },
  ],
  resources: [{ url: "https://example.com/article", title: "Article" }],
  publish: true,
};

function repository() {
  return {
    findOwnedLesson: vi.fn().mockResolvedValue({ id: "lesson-1", status: "draft" }),
    replaceLesson: vi.fn().mockResolvedValue(undefined),
  };
}

describe("updateOwnedLesson", () => {
  it("replaces only a lesson owned in the active teaching organization", async () => {
    const db = repository();

    await expect(updateOwnedLesson(db, input)).resolves.toEqual({
      ok: true,
      id: "lesson-1",
      published: true,
      newlyPublished: true,
    });
    expect(db.findOwnedLesson).toHaveBeenCalledWith({
      lessonId: "lesson-1",
      authorId: "teacher-1",
      orgId: "org-1",
    });
    expect(db.replaceLesson).toHaveBeenCalledWith(expect.objectContaining({
      lessonId: "lesson-1",
      status: "published",
      items: input.items,
      resources: input.resources,
    }));
  });

  it("does not reveal or update a lesson outside the teacher scope", async () => {
    const db = repository();
    db.findOwnedLesson.mockResolvedValue(null);

    await expect(updateOwnedLesson(db, input)).resolves.toEqual({ ok: false, code: "lesson_not_found" });
    expect(db.replaceLesson).not.toHaveBeenCalled();
  });

  it("requires at least one item", async () => {
    const db = repository();

    await expect(updateOwnedLesson(db, { ...input, items: [] })).resolves.toEqual({
      ok: false,
      code: "invalid_lesson",
    });
    expect(db.findOwnedLesson).not.toHaveBeenCalled();
  });

  it("saves edits to a published lesson as a draft until the teacher publishes", async () => {
    const db = repository();
    db.findOwnedLesson.mockResolvedValue({ id: "lesson-1", status: "published" });

    await expect(updateOwnedLesson(db, { ...input, publish: false })).resolves.toEqual({
      ok: true,
      id: "lesson-1",
      published: false,
      newlyPublished: false,
    });
    expect(db.replaceLesson).toHaveBeenCalledWith(expect.objectContaining({
      lessonId: "lesson-1",
      status: "draft",
    }));
  });
});
