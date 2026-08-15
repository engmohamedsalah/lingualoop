import { prisma } from "@lingualoop/db";
import { requireUser } from "@/lib/auth";
import { buildOwnDataExport } from "@/features/account/service";

export async function GET() {
  const user = await requireUser();
  const [profile, memberships, learningItems, practiceAttempts, testAttempts] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { id: true, email: true, name: true, nativeLanguage: true, createdAt: true } }),
    prisma.membership.findMany({ where: { userId: user.id }, include: { classGroup: { include: { org: { select: { name: true } } } } } }),
    prisma.learningItem.findMany({ where: { userId: user.id }, select: { id: true, aspect: true, fields: true, cefrLevel: true, skill: true, status: true, createdAt: true } }),
    prisma.practiceAttempt.findMany({ where: { userId: user.id }, select: { id: true, mode: true, answerJson: true, feedbackJson: true, createdAt: true } }),
    prisma.testAttempt.findMany({ where: { userId: user.id }, select: { id: true, testId: true, status: true, score: true, maxScore: true, completedAt: true } }),
  ]);
  const body = buildOwnDataExport({ generatedAt: new Date(), profile, memberships: memberships.map((membership) => ({ id: membership.id, role: membership.role, status: membership.status, className: membership.classGroup.name, organizationName: membership.classGroup.org.name })), learningItems, practiceAttempts, testAttempts });
  return Response.json(body, { headers: { "Content-Disposition": "attachment; filename=lingualoop-data.json", "Cache-Control": "no-store" } });
}
