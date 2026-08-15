import { notFound } from "next/navigation";
import { Button, GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { cancelChallengeAction, publishChallengeAction } from "@/features/teacher/challenges/actions";
import { buildChallengeProgress, isChallengeKind, isChallengeStatus, syncChallengeWindow } from "@/features/teacher/challenges/service";

export default async function TeacherChallengeDetailPage({ params }: { params: Promise<{ challengeId: string }> }) {
  const actor = await requireTeachingContext();
  const { challengeId } = await params;
  const challenge = await prisma.challenge.findFirst({
    where: { id: challengeId, classGroupId: actor.classGroupId, classGroup: { orgId: actor.orgId } },
    include: { participants: { include: { learner: { select: { name: true, leaderboardVisible: true } } } } },
  });
  if (!challenge || !isChallengeStatus(challenge.status) || !isChallengeKind(challenge.kind)) notFound();
  const status = await syncChallengeWindow(prisma, { challengeId, status: challenge.status, startsAt: challenge.startsAt, endsAt: challenge.endsAt, now: new Date() });
  const learnerIds = challenge.participants.map((participant) => participant.learnerId);
  const events = learnerIds.length ? await prisma.learningEvent.findMany({
    where: { userId: { in: learnerIds }, occurredAt: { gte: challenge.startsAt, lte: challenge.endsAt } },
    select: { userId: true, kind: true, occurredAt: true },
  }) : [];
  const rows = buildChallengeProgress({
    challenge: { kind: challenge.kind, targetValue: challenge.targetValue, startsAt: challenge.startsAt, endsAt: challenge.endsAt, status },
    participants: challenge.participants.map((participant) => ({ learnerId: participant.learnerId, name: participant.learner.name, leaderboardVisible: participant.learner.leaderboardVisible, joinedAt: participant.joinedAt })),
    events,
    currentUserId: null,
  });
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-label-caps font-semibold uppercase text-primary">{status}</p><h1 className="text-headline-md">{challenge.title}</h1><p className="mt-1 text-body-sm text-on-surface-variant">{challenge.description || "No additional description."}</p></div>
        <div className="flex gap-2">
          {status === "draft" ? <form action={publishChallengeAction}><input type="hidden" name="challengeId" value={challenge.id} /><Button type="submit">Publish</Button></form> : null}
          {["draft", "published", "active"].includes(status) ? <form action={cancelChallengeAction}><input type="hidden" name="challengeId" value={challenge.id} /><Button type="submit" variant="soft">Cancel</Button></form> : null}
        </div>
      </header>
      <div className="grid gap-3 sm:grid-cols-3">
        <GlassCard className="p-5"><p className="text-body-sm text-on-surface-variant">Goal</p><strong>{challenge.targetValue} {kindLabel(challenge.kind)}</strong></GlassCard>
        <GlassCard className="p-5"><p className="text-body-sm text-on-surface-variant">Window</p><strong className="text-body-sm">{formatDate(challenge.startsAt)} – {formatDate(challenge.endsAt)}</strong></GlassCard>
        <GlassCard className="p-5"><p className="text-body-sm text-on-surface-variant">Recognition</p><strong>{challenge.rewardText || "Participation and progress"}</strong></GlassCard>
      </div>
      <GlassCard className="overflow-hidden">
        <div className="border-b border-outline-variant/30 p-5"><h2 className="text-title-sm">Participant evidence</h2><p className="text-body-sm text-on-surface-variant">Privacy choices are respected in this competitive view.</p></div>
        {rows.length === 0 ? <p className="p-6 text-body-sm text-on-surface-variant">No students have joined yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-body-sm"><thead className="bg-surface-container"><tr><th className="p-3">Rank</th><th className="p-3">Participant</th><th className="p-3">Progress</th><th className="p-3">Result</th></tr></thead><tbody>{rows.map((row) => <tr key={row.learnerId} className="border-t border-outline-variant/20"><td className="p-3">#{row.rank}</td><td className="p-3 font-semibold">{row.displayName}</td><td className="p-3">{row.progress} / {row.targetValue}</td><td className="p-3">{row.isWinner ? "Winner" : row.progress >= row.targetValue ? "Goal reached" : "In progress"}</td></tr>)}</tbody></table></div>}
      </GlassCard>
    </div>
  );
}

function formatDate(value: Date): string { return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value); }
function kindLabel(kind: string): string { return kind === "writing_sessions" ? "writing sessions" : kind === "speaking_sessions" ? "speaking sessions" : "practice sessions"; }
