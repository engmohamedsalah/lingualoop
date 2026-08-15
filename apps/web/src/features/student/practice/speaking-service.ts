import type { PrismaClient } from "@lingualoop/db";
import type { SpeakingFeedback } from "@lingualoop/types";

export interface SpeakingAttemptRepository {
  findOwnedCard(input: { userId: string; cardId: string }): Promise<boolean>;
  findAttempt(input: { userId: string; attemptId: string }): Promise<{ feedbackJson: string } | null>;
  createAttempt(input: {
    userId: string;
    attemptId: string;
    cardId: string;
    prompt: string;
    transcript: string;
    mediaId: string | null;
    feedbackJson: string;
    createdAt: Date;
  }): Promise<void>;
}

export function gradeSpeakingTranscript(transcript: string): SpeakingFeedback {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  const uniqueRatio = words.length ? new Set(words.map((word) => word.toLowerCase().replace(/[^a-z']/g, ""))).size / words.length : 0;
  const connectors = words.filter((word) => /^(because|although|however|therefore|also|first|finally)$/i.test(word)).length;
  const fillerCount = words.filter((word) => /^(um|uh|like)$/i.test(word)).length;
  const score = Math.max(1, Math.min(5, Math.round(1 + words.length / 25 + uniqueRatio + Math.min(1, connectors / 2) - Math.min(1, fillerCount / 3))));
  const suggestions: string[] = [];
  if (words.length < 50) suggestions.push("Develop the answer with a reason and an example.");
  if (connectors === 0) suggestions.push("Use a connector such as because, however, or therefore.");
  if (fillerCount > 2) suggestions.push("Pause silently instead of relying on filler words.");
  return {
    cefr: score >= 4 ? "B2" : score >= 3 ? "B1" : "A2",
    score,
    criteria: {
      Development: Math.min(5, Math.max(1, Math.round(words.length / 20))),
      Vocabulary: Math.min(5, Math.max(1, Math.round(uniqueRatio * 6))),
      Cohesion: Math.min(5, Math.max(1, 2 + connectors)),
      Fluency: Math.min(5, Math.max(1, 4 - fillerCount)),
    },
    feedback: `Transcript-based speaking estimate: ${score}/5.`,
    suggestions,
    provenance: "deterministic",
    limitation: "This fallback evaluates the editable transcript, not pronunciation, pace, or audio quality.",
  };
}

function parseFeedback(raw: string): SpeakingFeedback | null {
  try {
    const value = JSON.parse(raw) as Partial<SpeakingFeedback>;
    return typeof value.score === "number" && typeof value.feedback === "string" ? value as SpeakingFeedback : null;
  } catch {
    return null;
  }
}

export async function submitSpeaking(
  repository: SpeakingAttemptRepository,
  input: { userId: string; attemptId: string; cardId: string; prompt: string; transcript: string; consent: boolean; mediaId: string | null; now: Date },
): Promise<{ ok: true; replayed: boolean; feedback: SpeakingFeedback } | { ok: false; code: "consent_required" | "invalid" | "not_found" }> {
  if (!input.consent) return { ok: false, code: "consent_required" };
  const prompt = input.prompt.trim();
  const transcript = input.transcript.trim();
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(input.attemptId) || prompt.length < 5 || transcript.length < 20 || transcript.length > 10_000) return { ok: false, code: "invalid" };
  const existing = await repository.findAttempt({ userId: input.userId, attemptId: input.attemptId });
  if (existing) {
    const feedback = parseFeedback(existing.feedbackJson);
    return feedback ? { ok: true, replayed: true, feedback } : { ok: false, code: "invalid" };
  }
  if (!await repository.findOwnedCard({ userId: input.userId, cardId: input.cardId })) return { ok: false, code: "not_found" };
  const feedback = gradeSpeakingTranscript(transcript);
  await repository.createAttempt({ ...input, prompt, transcript, feedbackJson: JSON.stringify(feedback), createdAt: input.now });
  return { ok: true, replayed: false, feedback };
}

export function createPrismaSpeakingRepository(prisma: PrismaClient): SpeakingAttemptRepository {
  return {
    async findOwnedCard(input) {
      return Boolean(await prisma.reviewCard.findFirst({ where: { id: input.cardId, userId: input.userId }, select: { id: true } }));
    },
    findAttempt(input) {
      return prisma.practiceAttempt.findFirst({ where: { id: input.attemptId, userId: input.userId }, select: { feedbackJson: true } });
    },
    createAttempt(input) {
      return prisma.$transaction(async (transaction) => {
        await transaction.practiceAttempt.create({
          data: {
            id: input.attemptId,
            reviewCardId: input.cardId,
            userId: input.userId,
            mode: "speaking",
            promptJson: JSON.stringify({ prompt: input.prompt }),
            answerJson: JSON.stringify({ transcript: input.transcript, mediaId: input.mediaId }),
            rating: "good",
            correct: true,
            feedbackJson: input.feedbackJson,
            createdAt: input.createdAt,
          },
        });
        await transaction.learningEvent.create({ data: { userId: input.userId, kind: "speaking_completed", sourceType: "practice_attempt", sourceId: input.attemptId, occurredAt: input.createdAt } });
      });
    },
  };
}
