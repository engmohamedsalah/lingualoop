import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireTeachingContext: vi.fn(),
  requireUser: vi.fn(),
  suggestLessonContent: vi.fn(),
}));

vi.mock("@lingualoop/db", () => ({ prisma: {} }));
vi.mock("@lingualoop/ai", () => ({ suggestLessonContent: mocks.suggestLessonContent }));
vi.mock("@/lib/ai-deps", () => ({ aiDeps: {} }));
vi.mock("@/lib/auth", () => ({
  requireTeachingContext: mocks.requireTeachingContext,
  requireUser: mocks.requireUser,
}));

import { aiSuggestAction } from "./actions";

const suggestion = {
  title: "Travel English",
  objective: "Ask for directions",
  items: [],
  quizTitle: "Directions check",
  quizQuestions: [],
};

describe("aiSuggestAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ id: "legacy-user" });
    mocks.suggestLessonContent.mockResolvedValue({ result: suggestion });
  });

  it("rejects before invoking AI when teaching context is denied", async () => {
    mocks.requireTeachingContext.mockRejectedValue(new Error("forbidden"));

    await expect(aiSuggestAction("travel")).rejects.toThrow("forbidden");
    expect(mocks.suggestLessonContent).not.toHaveBeenCalled();
  });

  it("returns a suggestion for an authorized teaching context", async () => {
    mocks.requireTeachingContext.mockResolvedValue({
      id: "teacher-1",
      email: "teacher@example.com",
      name: "Teacher",
      role: "teacher",
      orgId: "org-1",
      classGroupId: "class-1",
      membershipId: "membership-1",
      canTeach: true,
      canLearn: false,
    });

    await expect(aiSuggestAction("travel")).resolves.toEqual(suggestion);
  });
});
