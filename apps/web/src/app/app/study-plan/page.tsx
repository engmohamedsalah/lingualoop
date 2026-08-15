import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { learnerAssignmentWhere } from "@/features/student/assessment-policy";
import { buildStudyPlan } from "@/features/student/study-plan/service";

export default async function StudyPlanPage() {
  const user = await requireRole("learner");
  const now = new Date();
  const [cards, lessonCount, testCount] = await Promise.all([
    prisma.reviewCard.findMany({ where: { userId: user.id }, select: { id: true, dueAt: true }, orderBy: { dueAt: "asc" }, take: 100 }),
    prisma.lessonDelivery.count({ where: { learnerId: user.id, status: { in: ["assigned", "opened"] } } }),
    prisma.testAssignment.count({ where: learnerAssignmentWhere({ userId: user.id, classGroupId: user.classGroupId, now }) }),
  ]);
  const plan = buildStudyPlan({ now, cards, lessonCount, testCount });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Study plan</h1>
        <p className="text-body-sm text-on-surface-variant">A live plan based on due reviews and teacher-assigned work.</p>
      </header>
      <div className="grid grid-cols-3 gap-3">
        {[
          ["Due now", plan.dueCount],
          ["Overdue", plan.overdueCount],
          ["Upcoming", plan.upcomingCount],
        ].map(([label, value]) => <GlassCard key={label} className="p-5 text-center"><p className="text-headline-md font-bold text-primary">{value}</p><p className="text-body-sm text-on-surface-variant">{label}</p></GlassCard>)}
      </div>
      {plan.actions.length === 0 ? (
        <GlassCard className="p-10 text-center"><h2 className="text-title-sm">Nothing urgent today</h2><p className="mt-2 text-body-sm text-on-surface-variant">Add learning items or wait for your next scheduled review.</p><Link href="/app/capture" className="mt-4 inline-block font-semibold text-primary hover:underline">Add a study session →</Link></GlassCard>
      ) : (
        <div className="grid gap-3">
          {plan.actions.map((action) => <Link key={action.href} href={action.href}><GlassCard className="flex items-center justify-between gap-4 p-5"><div><h2 className="text-title-sm">{action.label}</h2><p className="text-body-sm text-on-surface-variant">{action.detail}</p></div><span className="font-semibold text-primary">Start →</span></GlassCard></Link>)}
        </div>
      )}
    </div>
  );
}
