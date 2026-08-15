import { describe, expect, it, vi } from "vitest";
import type { GradeInput, ScopedSessionUser } from "@lingualoop/types";
import { gradeAttempt, type GradingRepository } from "./service";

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

function repository(): GradingRepository {
  return {
    findGradeableAttempt: vi.fn().mockResolvedValue({
      attemptId: "attempt-1",
      learnerId: "learner-1",
      gradingStatus: "pending_manual",
      objectiveScore: 3,
      objectiveMaxScore: 3,
      objectivePerSkill: { Reading: { correct: 2, total: 2 }, Listening: { correct: 1, total: 1 } },
      questions: [
        { id: "writing-1", skill: "Writing", points: 5, learnerAnswer: "My response" },
        { id: "speaking-1", skill: "Speaking", points: 2, learnerAnswer: "Recording transcript" },
      ],
      existingGrades: [],
      persistedScore: 3,
      persistedMaxScore: 3,
    }),
    persistGrades: vi.fn().mockResolvedValue(undefined),
  };
}

describe("manual grading", () => {
  const complete: GradeInput = {
    attemptId: "attempt-1",
    grades: [
      { questionId: "writing-1", points: 4, feedback: "Clear argument" },
      { questionId: "speaking-1", points: 1, feedback: "Good pace" },
    ],
  };

  it("finalizes pending manual work with bounded points", async () => {
    const db = repository();
    await expect(gradeAttempt(db, { actor, input: complete, now: new Date("2026-08-14T12:00:00.000Z") })).resolves.toEqual({
      ok: true,
      gradingStatus: "graded",
      score: 8,
      maxScore: 10,
      replayed: false,
    });
    expect(db.persistGrades).toHaveBeenCalledWith(expect.objectContaining({
      attemptId: "attempt-1",
      finalScore: 8,
      finalMaxScore: 10,
      gradingStatus: "graded",
    }));
  });

  it("keeps a partial grade pending and rejects invalid points", async () => {
    const db = repository();
    await expect(gradeAttempt(db, {
      actor,
      input: { attemptId: "attempt-1", grades: [complete.grades[0]!] },
      now: new Date(),
    })).resolves.toMatchObject({ ok: true, gradingStatus: "pending_manual", score: 7 });

    await expect(gradeAttempt(repository(), {
      actor,
      input: { attemptId: "attempt-1", grades: [{ questionId: "writing-1", points: 6, feedback: "" }] },
      now: new Date(),
    })).resolves.toEqual({ ok: false, code: "invalid_grade" });
  });

  it("returns not found outside the scoped class and replays an identical final grade", async () => {
    const foreign = repository();
    vi.mocked(foreign.findGradeableAttempt).mockResolvedValue(null);
    await expect(gradeAttempt(foreign, { actor, input: complete, now: new Date() })).resolves.toEqual({
      ok: false,
      code: "attempt_not_found",
    });

    const replay = repository();
    const record = await replay.findGradeableAttempt({ orgId: "org-1", classGroupId: "class-1", attemptId: "attempt-1" });
    vi.mocked(replay.findGradeableAttempt).mockResolvedValue({
      ...record!,
      gradingStatus: "graded",
      existingGrades: complete.grades,
      persistedScore: 8,
      persistedMaxScore: 10,
    });
    await expect(gradeAttempt(replay, { actor, input: complete, now: new Date() })).resolves.toEqual({
      ok: true,
      gradingStatus: "graded",
      score: 8,
      maxScore: 10,
      replayed: true,
    });
    expect(replay.persistGrades).not.toHaveBeenCalled();
  });
});
