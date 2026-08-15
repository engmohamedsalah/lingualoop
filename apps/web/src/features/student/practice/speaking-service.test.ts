import { describe, expect, it, vi } from "vitest";
import { gradeSpeakingTranscript, submitSpeaking } from "./speaking-service";

function repository() {
  return {
    findOwnedCard: vi.fn().mockResolvedValue(true),
    findAttempt: vi.fn().mockResolvedValue(null),
    createAttempt: vi.fn().mockResolvedValue(undefined),
  };
}

describe("speaking practice", () => {
  it("denies submission unless recording consent is active", async () => {
    const db = repository();
    await expect(submitSpeaking(db, {
      userId: "u1", attemptId: "speaking_attempt_1", cardId: "card-1", prompt: "Introduce yourself", transcript: "Hello, my name is Amina and I enjoy learning English.", consent: false, mediaId: null, now: new Date(),
    })).resolves.toEqual({ ok: false, code: "consent_required" });
    expect(db.createAttempt).not.toHaveBeenCalled();
  });

  it("scores the editable transcript deterministically and labels its limitation", async () => {
    const transcript = "I believe daily practice is helpful because it builds confidence and makes new vocabulary easier to remember.";
    expect(gradeSpeakingTranscript(transcript)).toEqual(gradeSpeakingTranscript(transcript));
    const db = repository();
    await expect(submitSpeaking(db, {
      userId: "u1", attemptId: "speaking_attempt_1", cardId: "card-1", prompt: "Give an opinion", transcript, consent: true, mediaId: "media-1", now: new Date(),
    })).resolves.toMatchObject({ ok: true, feedback: { provenance: "deterministic", limitation: expect.stringContaining("transcript") } });
    expect(db.createAttempt).toHaveBeenCalledWith(expect.objectContaining({ mediaId: "media-1", feedbackJson: expect.stringContaining("deterministic") }));
  });
});
