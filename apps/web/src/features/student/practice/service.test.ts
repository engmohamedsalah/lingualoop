import { describe, expect, it, vi } from "vitest";
import { getDueCards, recordPracticeAttempt } from "./service";

const now = new Date("2026-08-15T10:00:00.000Z");
const card = {
  id: "card-1",
  userId: "learner-1",
  dueAt: now,
  intervalDays: 0,
  easeFactor: 2.5,
  repetition: 0,
  lapseCount: 0,
  learningItem: {
    aspect: "Vocabulary",
    fields: JSON.stringify({ f1: "hello", f2: "a greeting" }),
    cefrLevel: "A1",
    skill: "Reading",
  },
};

function repository() {
  return {
    listDueCards: vi.fn().mockResolvedValue([card]),
    findOwnedCard: vi.fn().mockResolvedValue(card),
    findOwnedAttempt: vi.fn().mockResolvedValue(null),
    persistAttempt: vi.fn().mockResolvedValue({ replayed: false }),
  };
}

describe("practice service", () => {
  it("lists only server-selected due cards in due order", async () => {
    const db = repository();
    await expect(getDueCards(db, { userId: "learner-1", now, limit: 20 })).resolves.toHaveLength(1);
    expect(db.listDueCards).toHaveBeenCalledWith({ userId: "learner-1", dueBefore: now, limit: 20 });
  });

  it("records one owned attempt and updates the deterministic schedule", async () => {
    const db = repository();
    await expect(recordPracticeAttempt(db, {
      userId: "learner-1",
      attemptId: "attempt_12345678",
      cardId: "card-1",
      mode: "flashcard",
      rating: "good",
      answer: { revealed: true },
      now,
    })).resolves.toMatchObject({ ok: true, replayed: false, schedule: { intervalDays: 3 } });
    expect(db.persistAttempt).toHaveBeenCalledWith(expect.objectContaining({
      attemptId: "attempt_12345678",
      userId: "learner-1",
      correct: true,
      promptJson: expect.stringContaining("hello"),
    }));
  });

  it("denies foreign cards and replays an owned duplicate attempt", async () => {
    const foreign = repository();
    foreign.findOwnedCard.mockResolvedValue(null);
    await expect(recordPracticeAttempt(foreign, {
      userId: "learner-1", attemptId: "attempt_12345678", cardId: "foreign", mode: "flashcard", rating: "good", answer: {}, now,
    })).resolves.toEqual({ ok: false, code: "not_found" });

    const replay = repository();
    replay.findOwnedAttempt.mockResolvedValue({ rating: "good", scheduleJson: JSON.stringify({ intervalDays: 3 }) });
    await expect(recordPracticeAttempt(replay, {
      userId: "learner-1", attemptId: "attempt_12345678", cardId: "card-1", mode: "flashcard", rating: "good", answer: {}, now,
    })).resolves.toMatchObject({ ok: true, replayed: true });
    expect(replay.persistAttempt).not.toHaveBeenCalled();
  });
});
