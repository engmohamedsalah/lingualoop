"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@lingualoop/db";
import { requireRole, requireTeachingContext } from "@/lib/auth";
import { createNotification, createPrismaNotificationRepository } from "@/features/notifications/service";
import {
  cancelChallenge,
  createChallenge,
  createPrismaChallengeRepository,
  joinChallenge,
  publishChallenge,
} from "./service";

const challengeSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2_000),
  kind: z.enum(["practice_sessions", "writing_sessions", "speaking_sessions"]),
  targetValue: z.coerce.number().int().min(1).max(10_000),
  rewardText: z.string().trim().max(200),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
});

export async function createChallengeAction(formData: FormData): Promise<void> {
  const actor = await requireTeachingContext();
  const parsed = challengeSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    kind: formData.get("kind"),
    targetValue: formData.get("targetValue"),
    rewardText: formData.get("rewardText") ?? "",
    startsAt: formData.get("startsAt"),
    endsAt: formData.get("endsAt"),
  });
  if (!parsed.success) redirect("/teach/challenges?error=invalid");
  const result = await createChallenge(createPrismaChallengeRepository(prisma), { actor, draft: parsed.data });
  if (!result.ok) redirect(`/teach/challenges?error=${result.code}`);
  revalidatePath("/teach/challenges");
  redirect(`/teach/challenges/${result.challengeId}?created=1`);
}

export async function publishChallengeAction(formData: FormData): Promise<void> {
  const actor = await requireTeachingContext();
  const challengeId = readId(formData);
  const now = new Date();
  const challenge = await prisma.challenge.findFirst({
    where: { id: challengeId, classGroupId: actor.classGroupId, createdById: actor.id, classGroup: { orgId: actor.orgId } },
    select: { id: true, title: true, endsAt: true },
  });
  if (!challenge || challenge.endsAt <= now) redirect("/teach/challenges?error=not-found");
  const result = await publishChallenge(createPrismaChallengeRepository(prisma), { actor, challengeId, now });
  if (!result.ok) redirect(`/teach/challenges/${challengeId}?error=not-found`);

  const recipients = await prisma.membership.findMany({
    where: { classGroupId: actor.classGroupId, role: "learner", status: "active" },
    select: { userId: true },
  });
  const notifications = createPrismaNotificationRepository(prisma);
  await Promise.all(recipients.map(({ userId }) => createNotification(notifications, {
    kind: "challenge_published",
    recipientId: userId,
    challengeId,
    title: challenge.title,
  })));
  revalidateChallengePaths(challengeId);
  redirect(`/teach/challenges/${challengeId}?published=1`);
}

export async function cancelChallengeAction(formData: FormData): Promise<void> {
  const actor = await requireTeachingContext();
  const challengeId = readId(formData);
  const result = await cancelChallenge(createPrismaChallengeRepository(prisma), { actor, challengeId });
  if (!result.ok) redirect(`/teach/challenges/${challengeId}?error=not-found`);
  revalidateChallengePaths(challengeId);
  redirect(`/teach/challenges/${challengeId}?cancelled=1`);
}

export async function joinChallengeAction(formData: FormData): Promise<void> {
  const actor = await requireRole("learner");
  const challengeId = readId(formData);
  const result = await joinChallenge(createPrismaChallengeRepository(prisma), { actor, challengeId, now: new Date() });
  if (!result.ok) redirect("/app/challenges?error=not-available");
  revalidateChallengePaths(challengeId);
  redirect(`/app/challenges/${challengeId}?joined=1`);
}

function readId(formData: FormData): string {
  const id = formData.get("challengeId");
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) redirect("/teach/challenges?error=not-found");
  return id;
}

function revalidateChallengePaths(challengeId: string): void {
  revalidatePath("/teach/challenges");
  revalidatePath(`/teach/challenges/${challengeId}`);
  revalidatePath("/app/challenges");
  revalidatePath(`/app/challenges/${challengeId}`);
}
