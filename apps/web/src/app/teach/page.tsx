import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireTeachingContext } from "@/lib/auth";
import { NextActionCard } from "@/components/next-action-card";

export default async function TeacherDashboard() {
  const user = await requireTeachingContext();

  const now = new Date();
  const [studentCount, pendingRequests, gradingCount, lessonAssignments, testAssignments, lessonCount, testCount, klass] = await Promise.all([
    prisma.membership.count({ where: { classGroupId: user.classGroupId, role: "learner", status: "active" } }),
    prisma.classJoinRequest.count({ where: { classGroupId: user.classGroupId, status: "pending", classGroup: { orgId: user.orgId } } }),
    prisma.testAttempt.count({ where: { status: "submitted", assignment: { classGroupId: user.classGroupId } } }),
    prisma.lessonAssignment.count({ where: { classGroupId: user.classGroupId, status: "assigned", OR: [{ dueDate: null }, { dueDate: { gte: now } }] } }),
    prisma.testAssignment.count({ where: { classGroupId: user.classGroupId, status: "assigned", OR: [{ dueDate: null }, { dueDate: { gte: now } }] } }),
    prisma.lesson.count({ where: { authorId: user.id, orgId: user.orgId, status: { not: "archived" } } }),
    prisma.test.count({ where: { authorId: user.id, orgId: user.orgId, status: { not: "archived" } } }),
    prisma.classGroup.findUnique({ where: { id: user.classGroupId } }),
  ]);
  const upcomingAssignments = lessonAssignments + testAssignments;
  const nextAction = pendingRequests > 0
    ? { title: `Review ${pendingRequests} class ${pendingRequests === 1 ? "request" : "requests"}`, description: "Approve or reject students waiting to join this class.", href: `/teach/classes/${user.classGroupId}#requests`, label: "Review requests" }
    : gradingCount > 0
      ? { title: `Grade ${gradingCount} submitted ${gradingCount === 1 ? "test" : "tests"}`, description: "Students are waiting for feedback and results.", href: "/teach/grading", label: "Open grading" }
      : studentCount === 0
        ? { title: "Add your first student", description: "Prepare a class access link or share the class code.", href: `/teach/classes/${user.classGroupId}#students-access`, label: "Add student" }
        : { title: "Create the next lesson", description: "Build a lesson, preview it, then assign it when ready.", href: "/teach/lessons/new", label: "Create lesson" };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-headline-md">Teacher home</h1>
          <p className="text-body-sm text-on-surface-variant">
            {klass?.name ?? "Your class"} · {studentCount} {studentCount === 1 ? "student" : "students"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/teach/lessons/new" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop">
            + New lesson
          </Link>
          <Link href="/teach/tests/new" className="inline-flex min-h-11 items-center rounded-xl bg-surface-container px-4 py-2.5 text-label-caps font-semibold text-on-surface shadow-pop">
            + New test
          </Link>
        </div>
      </header>

      <NextActionCard eyebrow="Next action" title={nextAction.title} description={nextAction.description} href={nextAction.href} actionLabel={nextAction.label} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AttentionCard label="Class requests" count={pendingRequests} href={`/teach/classes/${user.classGroupId}#requests`} />
        <AttentionCard label="Needs grading" count={gradingCount} href="/teach/grading" />
        <AttentionCard label="Upcoming assignments" count={upcomingAssignments} href="/teach/assignments" />
        <AttentionCard label="Active students" count={studentCount} href="/teach/students" />
      </div>

      <GlassCard className="p-6">
        <h2 className="text-title-sm">Content library</h2>
        <p className="mt-1 text-body-sm text-on-surface-variant">{lessonCount} lessons · {testCount} tests available in this school.</p>
        <div className="mt-4 flex flex-wrap gap-4 text-body-sm font-semibold text-primary">
          <Link href="/teach/lessons">Open lessons</Link>
          <Link href="/teach/tests">Open tests</Link>
        </div>
      </GlassCard>
    </div>
  );
}

function AttentionCard({ label, count, href }: { label: string; count: number; href: string }) {
  return (
    <Link href={href} className="group">
      <GlassCard className="h-full p-5 transition-transform group-hover:-translate-y-0.5">
        <p className="text-headline-md font-bold text-primary">{count}</p>
        <p className="text-body-sm font-semibold text-on-surface-variant">{label}</p>
      </GlassCard>
    </Link>
  );
}
