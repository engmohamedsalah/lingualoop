import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge } from "@lingualoop/ui";
import { ContentActions } from "@/features/teacher/content/content-actions";
import { requireTeachingContext } from "@/lib/auth";
import { LessonPreview } from "@/features/content/lesson-preview";
import { decodeItemFields } from "@/features/content/decoders";

const dateFormatter = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

export default async function LessonDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireTeachingContext();
  const { id } = await params;
  const [lesson, latestVersion] = await Promise.all([
    prisma.lesson.findFirst({
      where: { id, authorId: actor.id, orgId: actor.orgId },
      include: {
        versions: {
          orderBy: { versionNumber: "desc" },
          include: { _count: { select: { items: true, resources: true, assignments: true } } },
        },
        assignments: {
          orderBy: { assignedAt: "desc" },
          take: 5,
          include: { learner: { select: { name: true } }, _count: { select: { deliveries: true } } },
        },
      },
    }),
    prisma.lessonVersion.findFirst({
      where: { lesson: { id, authorId: actor.id, orgId: actor.orgId } },
      orderBy: { versionNumber: "desc" },
      include: {
        items: { orderBy: { sortOrder: "asc" } },
        resources: { orderBy: { sortOrder: "asc" } },
      },
    }),
  ]);
  if (!lesson || !latestVersion) notFound();
  const hasDraft = lesson.versions.some((version) => version.status === "draft");

  return (
    <div className="flex flex-col gap-6">
      <Link href="/teach/lessons" className="text-body-sm font-semibold text-primary hover:underline">← Lessons</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <LevelBadge level={lesson.cefrLevel} />
            <StatusBadge status={lesson.status} />
          </div>
          <h1 className="text-headline-md">{lesson.title}</h1>
          <p className="mt-1 max-w-3xl text-body-sm text-on-surface-variant">{lesson.description || "No description yet."}</p>
        </div>
        <ContentActions kind="lesson" rootId={lesson.id} hasDraft={hasDraft || lesson.status === "draft"} archived={lesson.status === "archived"} />
      </header>

      <p className="rounded-xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
        Editing creates a new version so students already assigned an older version keep the content they received.
      </p>

      <LessonPreview
        title={latestVersion.title}
        description={latestVersion.description}
        objective={latestVersion.objective}
        cefrLevel={latestVersion.cefrLevel}
        items={latestVersion.items.map((item) => {
          const fields = decodeItemFields(item.fields).value;
          return {
            id: item.id,
            aspect: item.aspect,
            label: fields.f1 ?? item.aspect,
            detail: [fields.f2, fields.f3].filter(Boolean).join(" · ") || null,
            skill: item.skill,
          };
        })}
        resources={latestVersion.resources.map((resource) => ({ id: resource.id, title: resource.title, url: resource.url }))}
      />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <GlassCard className="p-6">
          <h2 className="text-title-sm">Version history</h2>
          <div className="mt-4 flex flex-col gap-3">
            {lesson.versions.map((version) => (
              <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-lowest/70 px-4 py-3">
                <div>
                  <p className="font-semibold">Version {version.versionNumber}: {version.title}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {version._count.items} items · {version._count.resources} resources · {version._count.assignments} assignments
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge status={version.status} />
                  <p className="mt-1 text-xs text-on-surface-variant">{dateFormatter.format(version.updatedAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="p-6">
          <h2 className="text-title-sm">Recent assignments</h2>
          {lesson.assignments.length === 0 ? (
            <p className="mt-3 text-body-sm text-on-surface-variant">This lesson has not been assigned yet.</p>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {lesson.assignments.map((assignment) => (
                <div key={assignment.id} className="rounded-xl bg-surface-container-lowest/70 px-4 py-3">
                  <p className="font-semibold">{assignment.learner?.name ?? "Whole class"}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {assignment._count.deliveries} deliveries · due {assignment.dueDate ? dateFormatter.format(assignment.dueDate) : "any time"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return <span className="rounded-full bg-primary-container/15 px-2.5 py-1 text-[10px] font-bold uppercase text-primary">{status}</span>;
}
