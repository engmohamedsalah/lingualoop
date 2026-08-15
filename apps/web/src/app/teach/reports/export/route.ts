import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { buildClassReport, exportClassReportCsv } from "@/features/teacher/reports/service";

export async function GET(request: Request) {
  const user = await requireTeachingContext();
  const daysParam = Number(new URL(request.url).searchParams.get("days"));
  const days = [7, 30, 90].includes(daysParam) ? daysParam : 30;
  const now = new Date();
  const start = new Date(now.getTime() - days * 86_400_000);
  const memberships = await prisma.membership.findMany({ where: { classGroupId: user.classGroupId, status: "active", role: "learner" }, include: { user: { select: { id: true, name: true } } } });
  const learnerIds = memberships.map((membership) => membership.userId);
  const [deliveries, attempts, events] = await Promise.all([
    prisma.lessonDelivery.findMany({ where: { learnerId: { in: learnerIds }, assignment: { classGroupId: user.classGroupId } }, select: { learnerId: true, status: true, assignment: { select: { dueDate: true } } } }),
    prisma.testAttempt.findMany({ where: { userId: { in: learnerIds }, startedAt: { gte: start }, assignment: { classGroupId: user.classGroupId } }, select: { userId: true, status: true, score: true, maxScore: true, completedAt: true } }),
    prisma.learningEvent.findMany({ where: { userId: { in: learnerIds }, occurredAt: { gte: start } }, select: { userId: true, occurredAt: true } }),
  ]);
  const report = buildClassReport({ learners: memberships.map((membership) => membership.user), lessonDeliveries: deliveries.map((delivery) => ({ learnerId: delivery.learnerId, status: delivery.status, dueDate: delivery.assignment.dueDate })), testAttempts: attempts, practiceEvents: events, now });
  return new Response(exportClassReportCsv(report.learners), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=lingualoop-class-report.csv", "Cache-Control": "no-store" } });
}
