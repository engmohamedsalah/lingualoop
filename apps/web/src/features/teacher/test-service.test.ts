import { describe, expect, it, vi } from "vitest";
import { updateOwnedTest } from "./test-service";

const questions = [
  {
    type: "mcq",
    prompt: "Choose the greeting",
    passage: "",
    skill: "Reading",
    cefrLevel: "A1",
    points: 1,
    options: ["Hello", "Goodbye"],
    answer: "Hello",
  },
];

function repository(status = "published") {
  return {
    findOwnedTest: vi.fn().mockResolvedValue({ id: "test-1", status }),
    replaceTest: vi.fn().mockResolvedValue(undefined),
  };
}

describe("updateOwnedTest", () => {
  it("creates or updates only a draft when editing published content", async () => {
    const db = repository();
    const result = await updateOwnedTest(db, {
      scope: { teacherId: "teacher-1", orgId: "org-1" },
      testId: "test-1",
      title: "Greeting check",
      instructions: "Choose one.",
      cefrLevel: "A1",
      timeLimitMin: 10,
      shuffle: true,
      questions,
      publish: false,
    });

    expect(result).toEqual({ ok: true, id: "test-1", published: false });
    expect(db.findOwnedTest).toHaveBeenCalledWith({ testId: "test-1", authorId: "teacher-1", orgId: "org-1" });
    expect(db.replaceTest).toHaveBeenCalledWith(expect.objectContaining({ status: "draft", questions }));
  });

  it("publishes a sealed new version", async () => {
    const db = repository();
    const result = await updateOwnedTest(db, {
      scope: { teacherId: "teacher-1", orgId: "org-1" },
      testId: "test-1",
      title: "Greeting check",
      instructions: "Choose one.",
      cefrLevel: "A1",
      timeLimitMin: 10,
      shuffle: false,
      questions,
      publish: true,
    });

    expect(result).toEqual({ ok: true, id: "test-1", published: true });
    expect(db.replaceTest).toHaveBeenCalledWith(expect.objectContaining({ status: "published" }));
  });

  it("rejects foreign and incomplete tests before writing", async () => {
    const db = repository();
    db.findOwnedTest.mockResolvedValue(null);
    const base = {
      scope: { teacherId: "teacher-1", orgId: "org-1" },
      testId: "foreign-test",
      title: "Greeting check",
      instructions: "",
      cefrLevel: "A1",
      timeLimitMin: 10,
      shuffle: false,
      questions,
      publish: false,
    };

    await expect(updateOwnedTest(db, base)).resolves.toEqual({ ok: false, code: "test_not_found" });
    await expect(updateOwnedTest(repository(), { ...base, testId: "test-1", questions: [] })).resolves.toEqual({
      ok: false,
      code: "invalid_test",
    });
    expect(db.replaceTest).not.toHaveBeenCalled();
  });
});
