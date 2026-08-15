import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireRole } from "@/lib/auth";

export default async function TestHistoryPage() {
  const user = await requireRole("learner");
  const attempts = await prisma.testAttempt.findMany({
    where: { userId: user.id, status: { in: ["completed", "expired"] }, assignment: { classGroupId: user.classGroupId } },
    orderBy: { completedAt: "desc" },
    include: { test: { select: { title: true } } },
  });
  return <div className="flex flex-col gap-6"><header><h1 className="text-headline-md">Test history</h1><p className="text-body-sm text-on-surface-variant">Your submissions, grading state, and released feedback.</p></header>{attempts.length === 0 ? <GlassCard className="p-10 text-center text-body-sm text-on-surface-variant">No completed tests yet.</GlassCard> : <div className="grid gap-3">{attempts.map((attempt) => <Link key={attempt.id} href={`/app/tests/history/${attempt.id}`}><GlassCard className="flex items-center justify-between gap-3 p-5"><div><p className="font-semibold">{attempt.test.title}</p><p className="text-body-sm text-on-surface-variant">Attempt {attempt.attemptNumber} · {attempt.completedAt?.toLocaleString() ?? "saved"}</p></div><div className="text-right"><p className="font-semibold">{attempt.gradingStatus === "pending_manual" ? "Pending teacher review" : attempt.status === "expired" ? "Expired" : `${attempt.score}/${attempt.maxScore}`}</p><p className="text-body-sm capitalize text-on-surface-variant">{attempt.gradingStatus.replaceAll("_", " ")}</p></div></GlassCard></Link>)}</div>}</div>;
}
