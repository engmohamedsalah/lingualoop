import type { PrismaClient } from "@lingualoop/db";
import type { PracticeMode, PracticePrompt, PracticeRating, ScheduleState, Skill } from "@lingualoop/types";
import { decodeItemFields } from "@/features/content/decoders";
import { scheduleNext } from "./scheduler";

interface PracticeCardRecord {
  id: string;
  userId: string;
  dueAt: Date;
  intervalDays: number;
  easeFactor: number;
  repetition: number;
  lapseCount: number;
  learningItem: {
    aspect: string;
    fields: string;
    cefrLevel: string;
    skill: string;
  };
}

interface PersistAttemptInput {
  attemptId: string;
  cardId: string;
  userId: string;
  mode: PracticeMode;
  rating: PracticeRating;
  correct: boolean;
  promptJson: string;
  answerJson: string;
  schedule: ScheduleState;
  createdAt: Date;
}

export interface PracticeRepository {
  listDueCards(input: { userId: string; dueBefore: Date; limit: number }): Promise<PracticeCardRecord[]>;
  findOwnedCard(input: { cardId: string; userId: string }): Promise<PracticeCardRecord | null>;
  findOwnedAttempt(input: { attemptId: string; userId: string }): Promise<{ rating: string; scheduleJson: string } | null>;
  persistAttempt(input: PersistAttemptInput): Promise<{ replayed: boolean }>;
}

export async function getDueCards(
  repository: PracticeRepository,
  input: { userId: string; now: Date; limit?: number },
): Promise<Array<{ card: PracticeCardRecord; prompt: PracticePrompt }>> {
  const limit = Math.min(100, Math.max(1, input.limit ?? 20));
  const cards = await repository.listDueCards({ userId: input.userId, dueBefore: input.now, limit });
  return cards.map((card) => ({ card, prompt: buildPrompt(card) }));
}

export async function getPracticePrompt(
  repository: PracticeRepository,
  input: { userId: string; cardId: string },
): Promise<PracticePrompt | null> {
  const card = await repository.findOwnedCard(input);
  return card ? buildPrompt(card) : null;
}

export async function recordPracticeAttempt(
  repository: PracticeRepository,
  input: {
    userId: string;
    attemptId: string;
    cardId: string;
    mode: PracticeMode;
    rating: PracticeRating;
    answer: unknown;
    now: Date;
  },
): Promise<
  | { ok: true; replayed: boolean; schedule?: ScheduleState }
  | { ok: false; code: "invalid" | "not_found" }
> {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(input.attemptId)) return { ok: false, code: "invalid" };
  const replay = await repository.findOwnedAttempt({ attemptId: input.attemptId, userId: input.userId });
  if (replay) {
    return { ok: true, replayed: true, schedule: parseSchedule(replay.scheduleJson) ?? undefined };
  }
  const card = await repository.findOwnedCard({ cardId: input.cardId, userId: input.userId });
  if (!card) return { ok: false, code: "not_found" };
  const prompt = buildPrompt(card);
  const schedule = scheduleNext({
    dueAt: card.dueAt.toISOString(),
    intervalDays: card.intervalDays,
    easeFactor: card.easeFactor,
    repetition: card.repetition,
    lapseCount: card.lapseCount,
  }, input.rating, input.now);
  await repository.persistAttempt({
    attemptId: input.attemptId,
    cardId: card.id,
    userId: input.userId,
    mode: input.mode,
    rating: input.rating,
    correct: input.rating !== "again",
    promptJson: JSON.stringify(prompt),
    answerJson: JSON.stringify(input.answer),
    schedule,
    createdAt: input.now,
  });
  return { ok: true, replayed: false, schedule };
}

function buildPrompt(card: PracticeCardRecord): PracticePrompt {
  const fields = decodeItemFields(card.learningItem.fields).value;
  return {
    cardId: card.id,
    mode: modeForAspect(card.learningItem.aspect),
    aspect: card.learningItem.aspect as PracticePrompt["aspect"],
    skill: card.learningItem.skill as Skill,
    cefrLevel: card.learningItem.cefrLevel,
    front: fields.f1 ?? card.learningItem.aspect,
    back: fields.f2 ?? fields.f3 ?? "Review the source item.",
    context: fields.f3,
  };
}

function modeForAspect(aspect: string): PracticeMode {
  if (["Grammar", "Preposition", "Collocation", "Phrasal verb"].includes(aspect)) return "gap_fill";
  if (["Listening", "Pronunciation"].includes(aspect)) return "listening";
  if (["Function", "Idiom"].includes(aspect)) return "sentence_build";
  return "flashcard";
}

function parseSchedule(raw: string): ScheduleState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isSchedule(parsed)) return parsed;
    if (parsed && typeof parsed === "object" && "schedule" in parsed && isSchedule((parsed as { schedule?: unknown }).schedule)) {
      return (parsed as { schedule: ScheduleState }).schedule;
    }
    return null;
  } catch {
    return null;
  }
}

function isSchedule(value: unknown): value is ScheduleState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.dueAt === "string" &&
    typeof candidate.intervalDays === "number" &&
    typeof candidate.easeFactor === "number" &&
    typeof candidate.repetition === "number" &&
    typeof candidate.lapseCount === "number";
}

export function createPrismaPracticeRepository(prisma: PrismaClient): PracticeRepository {
  const include = { learningItem: { select: { aspect: true, fields: true, cefrLevel: true, skill: true } } } as const;
  return {
    listDueCards(input) {
      return prisma.reviewCard.findMany({
        where: { userId: input.userId, dueAt: { lte: input.dueBefore } },
        orderBy: [{ dueAt: "asc" }, { id: "asc" }],
        take: input.limit,
        include,
      });
    },
    findOwnedCard(input) {
      return prisma.reviewCard.findFirst({ where: { id: input.cardId, userId: input.userId }, include });
    },
    async findOwnedAttempt(input) {
      const attempt = await prisma.practiceAttempt.findFirst({
        where: { id: input.attemptId, userId: input.userId },
        select: { rating: true, feedbackJson: true },
      });
      return attempt ? { rating: attempt.rating, scheduleJson: attempt.feedbackJson } : null;
    },
    persistAttempt(input) {
      return prisma.$transaction(async (transaction) => {
        const existing = await transaction.practiceAttempt.findUnique({ where: { id: input.attemptId }, select: { userId: true } });
        if (existing) return { replayed: existing.userId === input.userId };
        const card = await transaction.reviewCard.updateMany({
          where: { id: input.cardId, userId: input.userId },
          data: {
            dueAt: new Date(input.schedule.dueAt),
            intervalDays: input.schedule.intervalDays,
            easeFactor: input.schedule.easeFactor,
            repetition: input.schedule.repetition,
            lapseCount: input.schedule.lapseCount,
          },
        });
        if (card.count !== 1) throw new Error("practice_card_not_found");
        await transaction.practiceAttempt.create({
          data: {
            id: input.attemptId,
            reviewCardId: input.cardId,
            userId: input.userId,
            mode: input.mode,
            promptJson: input.promptJson,
            answerJson: input.answerJson,
            rating: input.rating,
            correct: input.correct,
            feedbackJson: JSON.stringify({ schedule: input.schedule }),
            createdAt: input.createdAt,
          },
        });
        await transaction.learningEvent.create({
          data: {
            userId: input.userId,
            kind: "practice_completed",
            sourceType: "practice_attempt",
            sourceId: input.attemptId,
            dataJson: JSON.stringify({ rating: input.rating, correct: input.correct }),
            occurredAt: input.createdAt,
          },
        });
        return { replayed: false };
      });
    },
  };
}
