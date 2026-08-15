import type { PrismaClient } from "@lingualoop/db";
import type { WritingGrade } from "@lingualoop/types";

interface WritingAttemptRecord {
  response: string;
  feedbackJson: string;
}

export interface WritingAttemptRepository {
  findOwnedCard(input: { userId: string; cardId: string }): Promise<boolean>;
  findAttempt(input: { userId: string; attemptId: string }): Promise<WritingAttemptRecord | null>;
  createPending(input: {
    userId: string;
    attemptId: string;
    cardId: string;
    prompt: string;
    response: string;
    createdAt: Date;
  }): Promise<void>;
  attachFeedback(input: { userId: string; attemptId: string; feedbackJson: string }): Promise<void>;
}

interface WritingGrader {
  grade(prompt: string, response: string): Promise<{ result: WritingGrade; used: "llm" | "fallback" }>;
}

interface StoredWritingFeedback {
  status: "completed";
  provenance: "ai" | "deterministic";
  feedback: WritingGrade;
  limitation?: string;
}

function deterministicWritingGrade(response: string): WritingGrade {
  const words = response.trim().split(/\s+/).filter(Boolean);
  const sentences = response.split(/[.!?]+/).filter((sentence) => sentence.trim()).length;
  const averageSentenceLength = sentences ? words.length / sentences : words.length;
  const band = Math.max(2, Math.min(7, Math.round(2 + words.length / 45 + (averageSentenceLength >= 8 ? 1 : 0))));
  return {
    cefr: band >= 6 ? "B2" : band >= 5 ? "B1" : "A2",
    band,
    criteria: {
      "Task response": words.length >= 80 ? 3 : 2,
      Coherence: sentences >= 3 ? 3 : 2,
      "Lexical resource": new Set(words.map((word) => word.toLowerCase())).size >= 50 ? 3 : 2,
      Grammar: averageSentenceLength >= 8 && averageSentenceLength <= 25 ? 3 : 2,
    },
    feedback: `Estimated band ${band}.0 from response length, sentence structure, and vocabulary variety.`,
    corrections: words.length < 80 ? ["Develop your answer with another example or supporting reason."] : [],
  };
}

function parseCompletedFeedback(raw: string): StoredWritingFeedback | null {
  try {
    const parsed = JSON.parse(raw) as Partial<StoredWritingFeedback>;
    if (parsed.status !== "completed" || !parsed.feedback || (parsed.provenance !== "ai" && parsed.provenance !== "deterministic")) return null;
    return parsed as StoredWritingFeedback;
  } catch {
    return null;
  }
}

export async function submitWriting(
  repository: WritingAttemptRepository,
  deps: WritingGrader,
  input: { userId: string; attemptId: string; cardId: string; prompt: string; response: string; now: Date },
): Promise<
  | { ok: true; replayed: boolean; provenance: "ai" | "deterministic"; feedback: WritingGrade; limitation?: string }
  | { ok: false; code: "invalid" | "not_found" | "conflict" }
> {
  const prompt = input.prompt.trim();
  const response = input.response.trim();
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(input.attemptId) || prompt.length < 5 || prompt.length > 1_000 || response.length < 20 || response.length > 10_000) {
    return { ok: false, code: "invalid" };
  }
  const existing = await repository.findAttempt({ userId: input.userId, attemptId: input.attemptId });
  if (existing) {
    if (existing.response !== response) return { ok: false, code: "conflict" };
    const completed = parseCompletedFeedback(existing.feedbackJson);
    if (completed) return { ok: true, replayed: true, provenance: completed.provenance, feedback: completed.feedback, limitation: completed.limitation };
  } else {
    if (!await repository.findOwnedCard({ userId: input.userId, cardId: input.cardId })) return { ok: false, code: "not_found" };
    await repository.createPending({ ...input, prompt, response, createdAt: input.now });
  }

  let feedback: WritingGrade;
  let provenance: "ai" | "deterministic";
  let limitation: string | undefined;
  try {
    const graded = await deps.grade(prompt, response);
    feedback = graded.result;
    provenance = graded.used === "llm" ? "ai" : "deterministic";
    if (graded.used === "fallback") limitation = "AI feedback was unavailable, so this estimate uses local writing heuristics.";
  } catch {
    feedback = deterministicWritingGrade(response);
    provenance = "deterministic";
    limitation = "The feedback provider was unavailable, so this estimate uses local writing heuristics.";
  }
  const stored: StoredWritingFeedback = { status: "completed", provenance, feedback, ...(limitation ? { limitation } : {}) };
  await repository.attachFeedback({ userId: input.userId, attemptId: input.attemptId, feedbackJson: JSON.stringify(stored) });
  return { ok: true, replayed: Boolean(existing), provenance, feedback, ...(limitation ? { limitation } : {}) };
}

export function createPrismaWritingRepository(prisma: PrismaClient): WritingAttemptRepository {
  return {
    async findOwnedCard(input) {
      return Boolean(await prisma.reviewCard.findFirst({ where: { id: input.cardId, userId: input.userId }, select: { id: true } }));
    },
    async findAttempt(input) {
      const attempt = await prisma.practiceAttempt.findFirst({ where: { id: input.attemptId, userId: input.userId }, select: { answerJson: true, feedbackJson: true } });
      if (!attempt) return null;
      try {
        const answer = JSON.parse(attempt.answerJson) as { text?: unknown };
        return { response: typeof answer.text === "string" ? answer.text : "", feedbackJson: attempt.feedbackJson };
      } catch {
        return { response: "", feedbackJson: attempt.feedbackJson };
      }
    },
    createPending(input) {
      return prisma.$transaction(async (transaction) => {
        await transaction.practiceAttempt.create({
          data: {
            id: input.attemptId,
            reviewCardId: input.cardId,
            userId: input.userId,
            mode: "writing",
            promptJson: JSON.stringify({ prompt: input.prompt }),
            answerJson: JSON.stringify({ text: input.response }),
            rating: "good",
            correct: true,
            feedbackJson: JSON.stringify({ status: "pending" }),
            createdAt: input.createdAt,
          },
        });
        await transaction.learningEvent.create({ data: { userId: input.userId, kind: "writing_completed", sourceType: "practice_attempt", sourceId: input.attemptId, occurredAt: input.createdAt } });
      });
    },
    async attachFeedback(input) {
      const result = await prisma.practiceAttempt.updateMany({ where: { id: input.attemptId, userId: input.userId }, data: { feedbackJson: input.feedbackJson } });
      if (result.count !== 1) throw new Error("writing_attempt_not_found");
    },
  };
}
