import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireTeachingContext } from "@/lib/auth";
import { AssignmentForm, type AssignmentContentOption } from "@/features/teacher/assignments/assignment-form";
import { AssignmentRow } from "@/features/teacher/assignments/assignment-row";

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ kind?: string; contentId?: string }> }) {
  const actor = await requireTeachingContext();
  const query = await searchParams;
  const [lessonVersions, testVersions, memberships, lessonAssignments, testAssignments] = await Promise.all([
    prisma.lessonVersion.findMany({
      where: { status: "published", lesson: { orgId: actor.orgId, authorId: actor.id, status: { not: "archived" } } },
      orderBy: [{ updatedAt: "desc" }],
      include: { lesson: { select: { title: true } } },
    }),
    prisma.testVersion.findMany({
      where: { status: "published", test: { orgId: actor.orgId, authorId: actor.id, status: { not: "archived" } } },
      orderBy: [{ updatedAt: "desc" }],
      include: { test: { select: { title: true } } },
    }),
    prisma.membership.findMany({
      where: { classGroupId: actor.classGroupId, role: "learner", status: "active" },
      orderBy: { user: { name: "asc" } },
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
    prisma.lessonAssignment.findMany({
      where: { classGroupId: actor.classGroupId },
      orderBy: { assignedAt: "desc" },
      take: 20,
      include: { lesson: { select: { title: true } }, lessonVersion: { select: { versionNumber: true } }, _count: { select: { deliveries: true } } },
    }),
    prisma.testAssignment.findMany({
      where: { classGroupId: actor.classGroupId },
      orderBy: { assignedAt: "desc" },
      take: 20,
      include: { test: { select: { title: true } }, testVersion: { select: { versionNumber: true } }, _count: { select: { deliveries: true } } },
    }),
  ]);
  const content: AssignmentContentOption[] = [
    ...lessonVersions.map((version) => ({ kind: "lesson" as const, rootId: version.lessonId, versionId: version.id, label: `Lesson · ${version.lesson.title} · v${version.versionNumber}` })),
    ...testVersions.map((version) => ({ kind: "test" as const, rootId: version.testId, versionId: version.id, label: `Test · ${version.test.title} · v${version.versionNumber}` })),
  ];
  const recent = [
    ...lessonAssignments.map((assignment) => ({
      id: assignment.id,
      kind: "Lesson",
      title: assignment.lesson.title,
      version: assignment.lessonVersion?.versionNumber ?? 1,
      status: assignment.status,
      recipients: assignment._count.deliveries,
      assignedAt: assignment.assignedAt,
      availableAt: assignment.availableAt,
      dueAt: assignment.dueDate,
    })),
    ...testAssignments.map((assignment) => ({
      id: assignment.id,
      kind: "Test",
      title: assignment.test.title,
      version: assignment.testVersion?.versionNumber ?? 1,
      status: assignment.status,
      recipients: assignment._count.deliveries,
      assignedAt: assignment.assignedAt,
      availableAt: assignment.availableAt,
      dueAt: assignment.dueDate,
    })),
  ].sort((left, right) => right.assignedAt.getTime() - left.assignedAt.getTime());

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Assignments</h1>
        <p className="text-body-sm text-on-surface-variant">Send one sealed content version to the class or selected active students.</p>
      </header>
      <AssignmentForm
        content={content}
        learners={memberships.map(({ user }) => user)}
        preferred={query.contentId && (query.kind === "lesson" || query.kind === "test") ? { kind: query.kind, rootId: query.contentId } : undefined}
      />
      <section>
        <h2 className="mb-3 text-title-sm">Recent assignments</h2>
        {recent.length === 0 ? (
          <GlassCard className="p-8 text-center text-body-sm text-on-surface-variant">No assignments yet.</GlassCard>
        ) : (
          <div className="grid gap-3">
            {recent.map((assignment) => (
              <AssignmentRow
                key={`${assignment.kind}:${assignment.id}`}
                assignment={{
                  ...assignment,
                  kind: assignment.kind.toLowerCase() as "lesson" | "test",
                  availableAt: assignment.availableAt?.toISOString() ?? null,
                  dueAt: assignment.dueAt?.toISOString() ?? null,
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
