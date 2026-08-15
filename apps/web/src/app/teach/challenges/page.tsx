import Link from "next/link";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { createChallengeAction } from "@/features/teacher/challenges/actions";
import { isChallengeStatus, syncChallengeWindow } from "@/features/teacher/challenges/service";

export default async function TeacherChallengesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const actor = await requireTeachingContext();
  const params = await searchParams;
  const challenges = await prisma.challenge.findMany({
    where: { classGroupId: actor.classGroupId, classGroup: { orgId: actor.orgId } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { _count: { select: { participants: true } } },
  });
  const now = new Date();
  const rows = await Promise.all(challenges.map(async (challenge) => ({
    ...challenge,
    status: isChallengeStatus(challenge.status)
      ? await syncChallengeWindow(prisma, { challengeId: challenge.id, status: challenge.status, startsAt: challenge.startsAt, endsAt: challenge.endsAt, now })
      : "cancelled" as const,
  })));
  const startsAt = toLocalDateTime(new Date(now.getTime() + 3_600_000));
  const endsAt = toLocalDateTime(new Date(now.getTime() + 7 * 86_400_000));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Class challenges</h1>
        <p className="text-body-sm text-on-surface-variant">Create an optional goal. Progress comes from saved practice evidence, never a learner-entered total.</p>
      </header>
      {params.error ? <p role="alert" className="rounded-xl bg-error-container p-3 text-body-sm text-error">Check the title, target, and date window, then try again.</p> : null}
      <GlassCard className="p-6">
        <h2 className="text-title-sm">Create a draft</h2>
        <p className="mt-1 text-body-sm text-on-surface-variant">Review the detail page before publishing it to students.</p>
        <form action={createChallengeAction} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label htmlFor="challenge-title">Title</Label><Input id="challenge-title" name="title" required minLength={3} maxLength={120} placeholder="Five practice sessions" /></div>
          <div className="sm:col-span-2"><Label htmlFor="challenge-description">Description</Label><textarea id="challenge-description" name="description" maxLength={2000} rows={3} className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3" placeholder="Build a steady practice habit this week." /></div>
          <div><Label htmlFor="challenge-kind">Evidence counted</Label><select id="challenge-kind" name="kind" className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-2.5"><option value="practice_sessions">Any practice session</option><option value="writing_sessions">Writing sessions</option><option value="speaking_sessions">Speaking sessions</option></select></div>
          <div><Label htmlFor="challenge-target">Target sessions</Label><Input id="challenge-target" name="targetValue" type="number" min={1} max={10000} defaultValue={5} required /></div>
          <div><Label htmlFor="challenge-start">Starts</Label><Input id="challenge-start" name="startsAt" type="datetime-local" defaultValue={startsAt} required /></div>
          <div><Label htmlFor="challenge-end">Ends</Label><Input id="challenge-end" name="endsAt" type="datetime-local" defaultValue={endsAt} required /></div>
          <div className="sm:col-span-2"><Label htmlFor="challenge-reward">Recognition (optional)</Label><Input id="challenge-reward" name="rewardText" maxLength={200} placeholder="Class practice champion" /></div>
          <div className="sm:col-span-2"><Button type="submit">Save draft</Button></div>
        </form>
      </GlassCard>
      <section>
        <h2 className="text-title-sm">All challenges</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {rows.length === 0 ? <GlassCard className="p-6 text-body-sm text-on-surface-variant">No challenges yet. Create a draft above.</GlassCard> : rows.map((challenge) => (
            <Link key={challenge.id} href={`/teach/challenges/${challenge.id}`}>
              <GlassCard className="h-full p-5 transition-colors hover:border-primary/30">
                <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{challenge.title}</h3><span className="rounded-full bg-surface-container px-2 py-1 text-[11px] font-semibold capitalize">{challenge.status}</span></div>
                <p className="mt-2 text-body-sm text-on-surface-variant">{challenge.targetValue} {kindLabel(challenge.kind)} · {challenge._count.participants} joined</p>
                <p className="mt-3 text-body-sm font-semibold text-primary">Review details →</p>
              </GlassCard>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function toLocalDateTime(value: Date): string {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function kindLabel(kind: string): string {
  if (kind === "writing_sessions") return "writing sessions";
  if (kind === "speaking_sessions") return "speaking sessions";
  return "practice sessions";
}
