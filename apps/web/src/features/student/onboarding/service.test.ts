import { describe, expect, it, vi } from "vitest";
import { completePlacement, saveOnboardingStep, startPlacement, submitPlacementAnswer } from "./service";

const now = new Date("2026-08-15T12:00:00.000Z");

function repository() {
  return {
    saveStep: vi.fn().mockResolvedValue(undefined),
    findOpenPlacement: vi.fn().mockResolvedValue(null),
    createPlacement: vi.fn().mockImplementation(async (input) => ({ id: "placement-1", ...input })),
    findOwnedPlacement: vi.fn(),
    updateAnswers: vi.fn().mockResolvedValue(undefined),
    completePlacement: vi.fn().mockResolvedValue(undefined),
  };
}

describe("learner onboarding", () => {
  it("persists normalized preferences and explicit recording consent", async () => {
    const db = repository();
    await expect(saveOnboardingStep(db, {
      userId: "learner-1",
      step: 3,
      data: { recordingConsent: true, teacherVisibility: false },
      now,
    })).resolves.toEqual({ ok: true, nextStep: null });
    expect(db.saveStep).toHaveBeenCalledWith(expect.objectContaining({
      recordingConsent: true,
      recordingConsentAt: now,
      teacherVisibility: false,
      onboardingCompletedAt: now,
    }));
  });

  it("rejects unknown fields instead of silently storing them", async () => {
    const db = repository();
    await expect(saveOnboardingStep(db, {
      userId: "learner-1",
      step: 1,
      data: { nativeLanguage: "Arabic", unexpected: "value" },
      now,
    })).resolves.toMatchObject({ ok: false });
    expect(db.saveStep).not.toHaveBeenCalled();
  });

  it("reuses an owned in-progress placement and keeps repeat attempts separate", async () => {
    const db = repository();
    const open = { id: "open-1", userId: "learner-1", questionsJson: "[]", answersJson: "[]", status: "in_progress" };
    db.findOpenPlacement.mockResolvedValue(open);
    await expect(startPlacement(db, { userId: "learner-1", now })).resolves.toMatchObject({ id: "open-1" });
    expect(db.createPlacement).not.toHaveBeenCalled();

    db.findOpenPlacement.mockResolvedValue(null);
    await startPlacement(db, { userId: "learner-1", now });
    expect(db.createPlacement).toHaveBeenCalledTimes(1);
  });

  it("rejects duplicate answers and derives bounded per-skill levels from server-owned answers", async () => {
    const db = repository();
    const started = await startPlacement(db, { userId: "learner-1", now });
    const internal = db.createPlacement.mock.calls[0]![0];
    db.findOwnedPlacement.mockResolvedValue({ id: started.id, userId: "learner-1", status: "in_progress", questionsJson: internal.questionsJson, answersJson: "[]" });

    const first = started.questions[0]!;
    const firstAnswer = first.options[0]!;
    await expect(submitPlacementAnswer(db, { userId: "learner-1", attemptId: started.id, questionId: first.id, answer: firstAnswer })).resolves.toMatchObject({ ok: true });
    db.findOwnedPlacement.mockResolvedValue({ ...await db.findOwnedPlacement(), answersJson: JSON.stringify([{ questionId: first.id, answer: firstAnswer }]) });
    await expect(submitPlacementAnswer(db, { userId: "learner-1", attemptId: started.id, questionId: first.id, answer: firstAnswer })).resolves.toEqual({ ok: false, code: "duplicate" });

    const questions = JSON.parse(internal.questionsJson) as Array<{ id: string; answer: string }>;
    db.findOwnedPlacement.mockResolvedValue({
      id: started.id,
      userId: "learner-1",
      status: "in_progress",
      questionsJson: internal.questionsJson,
      answersJson: JSON.stringify(questions.map((question) => ({ questionId: question.id, answer: question.answer }))),
    });
    await expect(completePlacement(db, { userId: "learner-1", attemptId: started.id, now })).resolves.toMatchObject({
      ok: true,
      score: 100,
      levels: { Reading: "B1", Listening: "B1", Writing: "B1", Speaking: "B1" },
    });
  });
});
