import { Prisma, type PrismaClient } from "@lingualoop/db";
import type { ScopedSessionUser } from "@lingualoop/types";

export type ChallengeStatus = "draft" | "published" | "active" | "completed" | "cancelled";
export type ChallengeKind = "practice_sessions" | "writing_sessions" | "speaking_sessions";

export const challengeTransitions: Record<ChallengeStatus, readonly ChallengeStatus[]> = {
  draft: ["published", "cancelled"],
  published: ["active", "cancelled"],
  active: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export interface ChallengeDraftInput {
  title: string;
  description?: string;
  kind: ChallengeKind;
  targetValue: number;
  rewardText?: string;
  startsAt: Date;
  endsAt: Date;
}

export interface ChallengeProgressRow {
  learnerId: string;
  displayName: string;
  progress: number;
  targetValue: number;
  rank: number;
  isWinner: boolean;
  isCurrentUser: boolean;
}

export interface ChallengeRepository {
  createDraft(input: ChallengeDraftInput & { classGroupId: string; createdById: string }): Promise<{ id: string }>;
  transitionOwned(input: {
    challengeId: string;
    classGroupId: string;
    orgId: string;
    createdById: string;
    from: ChallengeStatus[];
    to: ChallengeStatus;
  }): Promise<boolean>;
  findJoinable(input: {
    challengeId: string;
    classGroupId: string;
    orgId: string;
    learnerId: string;
  }): Promise<{ id: string; status: string; startsAt: Date; endsAt: Date } | null>;
  findParticipation(input: { challengeId: string; learnerId: string }): Promise<boolean>;
  createParticipation(input: { challengeId: string; learnerId: string; joinedAt: Date }): Promise<void>;
}

export function transitionChallengeStatus(current: ChallengeStatus, next: ChallengeStatus): boolean {
  return challengeTransitions[current].includes(next);
}

export function validateChallengeDraft(
  input: ChallengeDraftInput,
): { ok: true } | { ok: false; code: "invalid_title" | "invalid_target" | "invalid_window" } {
  const title = input.title.trim();
  if (title.length < 3 || title.length > 120) return { ok: false, code: "invalid_title" };
  if (!Number.isInteger(input.targetValue) || input.targetValue < 1 || input.targetValue > 10_000) {
    return { ok: false, code: "invalid_target" };
  }
  if (
    Number.isNaN(input.startsAt.getTime()) ||
    Number.isNaN(input.endsAt.getTime()) ||
    input.startsAt >= input.endsAt
  ) {
    return { ok: false, code: "invalid_window" };
  }
  return { ok: true };
}

export async function createChallenge(
  repository: Pick<ChallengeRepository, "createDraft">,
  input: { actor: ScopedSessionUser; draft: ChallengeDraftInput },
): Promise<{ ok: true; challengeId: string } | { ok: false; code: "forbidden" | "invalid_title" | "invalid_target" | "invalid_window" }> {
  if (input.actor.role !== "teacher") return { ok: false, code: "forbidden" };
  const validation = validateChallengeDraft(input.draft);
  if (!validation.ok) return validation;
  const created = await repository.createDraft({
    ...input.draft,
    title: input.draft.title.trim(),
    description: input.draft.description?.trim().slice(0, 2_000) ?? "",
    rewardText: input.draft.rewardText?.trim().slice(0, 200) ?? "",
    classGroupId: input.actor.classGroupId,
    createdById: input.actor.id,
  });
  return { ok: true, challengeId: created.id };
}

export async function publishChallenge(
  repository: Pick<ChallengeRepository, "transitionOwned">,
  input: { actor: ScopedSessionUser; challengeId: string; now: Date },
): Promise<{ ok: true } | { ok: false; code: "not_found" }> {
  const changed = await repository.transitionOwned({
    challengeId: input.challengeId,
    classGroupId: input.actor.classGroupId,
    orgId: input.actor.orgId,
    createdById: input.actor.id,
    from: ["draft"],
    to: "published",
  });
  return changed ? { ok: true } : { ok: false, code: "not_found" };
}

export async function cancelChallenge(
  repository: Pick<ChallengeRepository, "transitionOwned">,
  input: { actor: ScopedSessionUser; challengeId: string },
): Promise<{ ok: true } | { ok: false; code: "not_found" }> {
  const changed = await repository.transitionOwned({
    challengeId: input.challengeId,
    classGroupId: input.actor.classGroupId,
    orgId: input.actor.orgId,
    createdById: input.actor.id,
    from: ["draft", "published", "active"],
    to: "cancelled",
  });
  return changed ? { ok: true } : { ok: false, code: "not_found" };
}

export async function joinChallenge(
  repository: Pick<ChallengeRepository, "findJoinable" | "findParticipation" | "createParticipation">,
  input: { actor: ScopedSessionUser; challengeId: string; now: Date },
): Promise<{ ok: true; replayed: boolean } | { ok: false; code: "not_available" }> {
  if (input.actor.role !== "learner") return { ok: false, code: "not_available" };
  const challenge = await repository.findJoinable({
    challengeId: input.challengeId,
    classGroupId: input.actor.classGroupId,
    orgId: input.actor.orgId,
    learnerId: input.actor.id,
  });
  if (!challenge || !["published", "active"].includes(challenge.status) || input.now > challenge.endsAt) {
    return { ok: false, code: "not_available" };
  }
  if (await repository.findParticipation({ challengeId: challenge.id, learnerId: input.actor.id })) {
    return { ok: true, replayed: true };
  }
  try {
    await repository.createParticipation({ challengeId: challenge.id, learnerId: input.actor.id, joinedAt: input.now });
    return { ok: true, replayed: false };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: true, replayed: true };
    }
    throw error;
  }
}

export function completeChallengeWindow(
  status: ChallengeStatus,
  startsAt: Date,
  endsAt: Date,
  now: Date,
): ChallengeStatus[] {
  if (status === "published" && now >= endsAt) return ["active", "completed"];
  if (status === "published" && now >= startsAt) return ["active"];
  if (status === "active" && now >= endsAt) return ["completed"];
  return [];
}

export async function syncChallengeWindow(
  prisma: PrismaClient,
  input: { challengeId: string; status: string; startsAt: Date; endsAt: Date; now: Date },
): Promise<ChallengeStatus> {
  if (!isChallengeStatus(input.status)) return "cancelled";
  const transitions = completeChallengeWindow(input.status, input.startsAt, input.endsAt, input.now);
  let current = input.status;
  for (const next of transitions) {
    const changed = await prisma.challenge.updateMany({
      where: { id: input.challengeId, status: current },
      data: { status: next },
    });
    if (changed.count !== 1) break;
    current = next;
  }
  return current;
}

export function buildChallengeProgress(input: {
  challenge: {
    kind: ChallengeKind;
    targetValue: number;
    startsAt: Date;
    endsAt: Date;
    status: ChallengeStatus;
  };
  participants: Array<{ learnerId: string; name: string; leaderboardVisible: boolean; joinedAt?: Date }>;
  events: Array<{ userId: string; kind: string; occurredAt: Date }>;
  currentUserId: string | null;
}): ChallengeProgressRow[] {
  const participantsById = new Map(input.participants.map((participant) => [participant.learnerId, participant]));
  const totals = new Map<string, number>();
  for (const event of input.events) {
    if (
      !participantsById.has(event.userId) ||
      event.occurredAt < input.challenge.startsAt ||
      event.occurredAt > input.challenge.endsAt ||
      event.occurredAt < (participantsById.get(event.userId)?.joinedAt ?? input.challenge.startsAt) ||
      !eventMatchesKind(event.kind, input.challenge.kind)
    ) continue;
    totals.set(event.userId, (totals.get(event.userId) ?? 0) + 1);
  }
  const sorted = input.participants
    .map((participant) => ({ participant, progress: totals.get(participant.learnerId) ?? 0 }))
    .sort((left, right) => right.progress - left.progress || left.participant.name.localeCompare(right.participant.name) || left.participant.learnerId.localeCompare(right.participant.learnerId));
  const winningProgress = input.challenge.status === "completed" ? sorted[0]?.progress ?? -1 : -1;
  let previousProgress: number | null = null;
  let rank = 0;
  return sorted.map((entry, index) => {
    if (entry.progress !== previousProgress) rank = index + 1;
    previousProgress = entry.progress;
    const isCurrentUser = entry.participant.learnerId === input.currentUserId;
    return {
      learnerId: entry.participant.learnerId,
      displayName: entry.participant.leaderboardVisible
        ? entry.participant.name
        : isCurrentUser ? "You (private)" : "Private participant",
      progress: entry.progress,
      targetValue: input.challenge.targetValue,
      rank,
      isWinner: input.challenge.status === "completed" && entry.progress === winningProgress && winningProgress >= input.challenge.targetValue,
      isCurrentUser,
    };
  });
}

export function createPrismaChallengeRepository(prisma: PrismaClient): ChallengeRepository {
  return {
    createDraft(input) {
      return prisma.challenge.create({ data: { ...input, status: "draft" }, select: { id: true } });
    },
    async transitionOwned(input) {
      const changed = await prisma.challenge.updateMany({
        where: {
          id: input.challengeId,
          classGroupId: input.classGroupId,
          createdById: input.createdById,
          status: { in: input.from },
          classGroup: { orgId: input.orgId },
        },
        data: { status: input.to },
      });
      return changed.count === 1;
    },
    findJoinable(input) {
      return prisma.challenge.findFirst({
        where: {
          id: input.challengeId,
          classGroupId: input.classGroupId,
          classGroup: {
            orgId: input.orgId,
            memberships: { some: { userId: input.learnerId, role: "learner", status: "active" } },
          },
        },
        select: { id: true, status: true, startsAt: true, endsAt: true },
      });
    },
    async findParticipation(input) {
      return Boolean(await prisma.challengeParticipant.findUnique({
        where: { challengeId_learnerId: input },
        select: { challengeId: true },
      }));
    },
    async createParticipation(input) {
      await prisma.challengeParticipant.create({ data: input, select: { challengeId: true } });
    },
  };
}

function eventMatchesKind(eventKind: string, challengeKind: ChallengeKind): boolean {
  if (challengeKind === "practice_sessions") {
    return ["practice_completed", "writing_completed", "speaking_completed"].includes(eventKind);
  }
  if (challengeKind === "writing_sessions") return eventKind === "writing_completed";
  return eventKind === "speaking_completed";
}

export function isChallengeStatus(value: string): value is ChallengeStatus {
  return ["draft", "published", "active", "completed", "cancelled"].includes(value);
}

export function isChallengeKind(value: string): value is ChallengeKind {
  return ["practice_sessions", "writing_sessions", "speaking_sessions"].includes(value);
}
