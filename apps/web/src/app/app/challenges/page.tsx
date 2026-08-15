import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { isChallengeStatus, syncChallengeWindow } from "@/features/teacher/challenges/service";

export default async function LearnerChallengesPage() {
  const actor = await requireRole("learner");
  const challenges = await prisma.challenge.findMany({
    where: { classGroupId: actor.classGroupId, classGroup: { orgId: actor.orgId }, status: { in: ["published", "active", "completed"] } },
    orderBy: [{ endsAt: "asc" }, { id: "asc" }],
    include: { participants: { where: { learnerId: actor.id }, select: { joinedAt: true } } },
  });
  const now = new Date();
  const rows = await Promise.all(challenges.map(async (challenge) => ({ ...challenge, status: isChallengeStatus(challenge.status) ? await syncChallengeWindow(prisma, { challengeId: challenge.id, status: challenge.status, startsAt: challenge.startsAt, endsAt: challenge.endsAt, now }) : "cancelled" as const })));
  return <div className="flex flex-col gap-6"><header><h1 className="text-headline-md">Class challenges</h1><p className="text-body-sm text-on-surface-variant">Optional goals based on practice saved in LinguaLoop.</p></header><div className="grid gap-3 sm:grid-cols-2">{rows.filter((challenge) => challenge.status !== "cancelled").length === 0 ? <GlassCard className="p-8 text-center text-body-sm text-on-surface-variant">No class challenges are available right now.</GlassCard> : rows.filter((challenge) => challenge.status !== "cancelled").map((challenge) => <Link key={challenge.id} href={`/app/challenges/${challenge.id}`}><GlassCard className="h-full p-5"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{challenge.title}</h2><span className="rounded-full bg-surface-container px-2 py-1 text-[11px] font-semibold capitalize">{challenge.status}</span></div><p className="mt-2 text-body-sm text-on-surface-variant">Goal: {challenge.targetValue} {kindLabel(challenge.kind)}</p><p className="mt-3 text-body-sm font-semibold text-primary">{challenge.participants.length ? "View my progress" : challenge.status === "completed" ? "View result" : "Review and join"} →</p></GlassCard></Link>)}</div></div>;
}

function kindLabel(kind: string): string { return kind === "writing_sessions" ? "writing sessions" : kind === "speaking_sessions" ? "speaking sessions" : "practice sessions"; }
