import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge } from "@lingualoop/ui";
import { ContentActions } from "@/features/teacher/content/content-actions";
import { requireTeachingContext } from "@/lib/auth";
import { TestPreview } from "@/features/content/test-preview";
import { decodeQuestionOptions } from "@/features/content/decoders";

const dateFormatter = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

export default async function TestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireTeachingContext();
  const { id } = await params;
  const [test, latestVersion] = await Promise.all([
    prisma.test.findFirst({
      where: { id, authorId: actor.id, orgId: actor.orgId },
      include: {
        versions: {
          orderBy: { versionNumber: "desc" },
          include: { _count: { select: { questions: true, assignments: true, attempts: true } } },
        },
        assignments: {
          orderBy: { assignedAt: "desc" },
          take: 5,
          include: { learner: { select: { name: true } }, _count: { select: { deliveries: true, attempts: true } } },
        },
      },
    }),
    prisma.testVersion.findFirst({
      where: { test: { id, authorId: actor.id, orgId: actor.orgId } },
      orderBy: { versionNumber: "desc" },
      include: {
        questions: { orderBy: { sortOrder: "asc" } },
      },
    }),
  ]);
  if (!test || !latestVersion) notFound();
  const hasDraft = test.versions.some((version) => version.status === "draft");

  return (
    <div className="flex flex-col gap-6">
      <Link href="/teach/tests" className="text-body-sm font-semibold text-primary hover:underline">← Tests</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <LevelBadge level={test.cefrLevel} />
            <StatusBadge status={test.status} />
          </div>
          <h1 className="text-headline-md">{test.title}</h1>
          <p className="mt-1 max-w-3xl text-body-sm text-on-surface-variant">{test.instructions || "No learner instructions."}</p>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            {test.timeLimitMin ?? "No"} minute limit · {test.shuffle ? "shuffled" : "fixed order"}
          </p>
        </div>
        <ContentActions kind="test" rootId={test.id} hasDraft={hasDraft || test.status === "draft"} archived={test.status === "archived"} />
      </header>

      <p className="rounded-xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
        Editing creates a new version. Existing attempts and assignments remain connected to the version students received.
      </p>

      <TestPreview
        title={latestVersion.title}
        instructions={latestVersion.instructions}
        cefrLevel={latestVersion.cefrLevel}
        timeLimitMin={latestVersion.timeLimitMin}
        shuffle={latestVersion.shuffle}
        questions={latestVersion.questions.map((question) => ({
          id: question.id,
          type: question.type,
          prompt: question.prompt,
          passage: question.passage,
          options: decodeQuestionOptions(question.options).value,
          points: question.points,
        }))}
      />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <GlassCard className="p-6">
          <h2 className="text-title-sm">Version history</h2>
          <div className="mt-4 flex flex-col gap-3">
            {test.versions.map((version) => (
              <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-lowest/70 px-4 py-3">
                <div>
                  <p className="font-semibold">Version {version.versionNumber}: {version.title}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {version._count.questions} questions · {version._count.assignments} assignments · {version._count.attempts} attempts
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
          {test.assignments.length === 0 ? (
            <p className="mt-3 text-body-sm text-on-surface-variant">This test has not been assigned yet.</p>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {test.assignments.map((assignment) => (
                <div key={assignment.id} className="rounded-xl bg-surface-container-lowest/70 px-4 py-3">
                  <p className="font-semibold">{assignment.learner?.name ?? "Whole class"}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {assignment._count.deliveries} deliveries · {assignment._count.attempts} attempts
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
