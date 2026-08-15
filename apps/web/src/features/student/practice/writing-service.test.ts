import { describe, expect, it, vi } from "vitest";
import { submitWriting } from "./writing-service";

const input = {
  userId: "learner-1",
  attemptId: "writing_attempt_123",
  cardId: "card-1",
  prompt: "Describe a useful habit.",
  response: "Reading every day is useful because it introduces new ideas and vocabulary. I keep a short list of the words I learn.",
  now: new Date("2026-08-15T12:00:00.000Z"),
};

function repository() {
  return {
    findOwnedCard: vi.fn().mockResolvedValue(true),
    findAttempt: vi.fn().mockResolvedValue(null),
    createPending: vi.fn().mockResolvedValue(undefined),
    attachFeedback: vi.fn().mockResolvedValue(undefined),
  };
}

describe("writing practice", () => {
  it("persists the learner response before requesting feedback", async () => {
    const sequence: string[] = [];
    const db = repository();
    db.createPending.mockImplementation(async () => { sequence.push("persisted"); });
    const grade = vi.fn().mockImplementation(async () => {
      sequence.push("graded");
      return { result: { cefr: "B1", band: 5, criteria: { Coherence: 2 }, feedback: "Clear structure", corrections: [] }, used: "llm" as const };
    });
    await expect(submitWriting(db, { grade }, input)).resolves.toMatchObject({ ok: true, provenance: "ai" });
    expect(sequence).toEqual(["persisted", "graded"]);
    expect(db.attachFeedback).toHaveBeenCalledWith(expect.objectContaining({ attemptId: input.attemptId, feedbackJson: expect.stringContaining("Clear structure") }));
  });

  it("keeps the response and returns deterministic feedback when the provider fails", async () => {
    const db = repository();
    const grade = vi.fn().mockRejectedValue(new Error("provider unavailable"));
    await expect(submitWriting(db, { grade }, input)).resolves.toMatchObject({ ok: true, provenance: "deterministic", feedback: { band: expect.any(Number) } });
    expect(db.createPending).toHaveBeenCalled();
    expect(db.attachFeedback).toHaveBeenCalled();
  });

  it("replays completed feedback without creating a second attempt", async () => {
    const db = repository();
    db.findAttempt.mockResolvedValue({ response: input.response, feedbackJson: JSON.stringify({ status: "completed", provenance: "deterministic", feedback: { cefr: "A2", band: 4, criteria: {}, feedback: "Saved", corrections: [] } }) });
    const grade = vi.fn();
    await expect(submitWriting(db, { grade }, input)).resolves.toMatchObject({ ok: true, replayed: true });
    expect(db.createPending).not.toHaveBeenCalled();
    expect(grade).not.toHaveBeenCalled();
  });
});
