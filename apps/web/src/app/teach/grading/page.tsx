import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireTeachingContext } from "@/lib/auth";

export default async function GradingQueuePage() {
  const actor = await requireTeachingContext();
  const attempts = await prisma.testAttempt.findMany({
    where: {
      status: "completed",
      gradingStatus: { in: ["pending_manual", "graded"] },
      assignment: { classGroupId: actor.classGroupId, classGroup: { orgId: actor.orgId } },
    },
    orderBy: [{ gradingStatus: "desc" }, { completedAt: "asc" }],
    include: {
      user: { select: { name: true, email: true } },
      test: { select: { title: true } },
      _count: { select: { manualGrades: true } },
    },
  });
  const pendingCount = attempts.filter((attempt) => attempt.gradingStatus === "pending_manual").length;

  return (
    <div className="flex flex-col gap-6">
      <header><h1 className="text-headline-md">Grading</h1><p className="text-body-sm text-on-surface-variant">{pendingCount} submission{pendingCount === 1 ? "" : "s"} need manual review in {actor.classGroupId ? "the active class" : "this class"}.</p></header>
      {attempts.length === 0 ? (
        <GlassCard className="p-10 text-center"><h2 className="text-title-sm">Nothing to grade</h2><p className="mt-2 text-body-sm text-on-surface-variant">Writing and speaking submissions will appear here.</p></GlassCard>
      ) : (
        <div className="grid gap-3">
          {attempts.map((attempt) => (
            <Link key={attempt.id} href={`/teach/grading/${attempt.id}`} className="group">
              <GlassCard className="flex flex-wrap items-center justify-between gap-3 p-5 group-hover:border-primary/30">
                <div><p className="font-semibold group-hover:text-primary">{attempt.user.name} · {attempt.test.title}</p><p className="text-body-sm text-on-surface-variant">{attempt.user.email} · submitted {attempt.completedAt?.toLocaleString() ?? "recently"}</p></div>
                <div className="text-right"><span className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase ${attempt.gradingStatus === "graded" ? "bg-tertiary/10 text-tertiary" : "bg-amber-100 text-amber-800"}`}>{attempt.gradingStatus === "graded" ? "Graded" : "Needs review"}</span><p className="mt-1 text-body-sm text-on-surface-variant">{attempt._count.manualGrades} grades saved</p></div>
              </GlassCard>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
