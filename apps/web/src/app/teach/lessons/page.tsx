import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge } from "@lingualoop/ui";
import { requireTeachingContext } from "@/lib/auth";

export default async function TeachLessonsPage() {
  const user = await requireTeachingContext();
  const lessons = await prisma.lesson.findMany({
    where: { authorId: user.id, orgId: user.orgId },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { items: true, versions: true, assignments: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-headline-md">Lessons</h1>
          <p className="text-body-sm text-on-surface-variant">Everything you&apos;ve built — drafts and published.</p>
        </div>
        <Link href="/teach/lessons/new" className="rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop">
          + New lesson
        </Link>
      </header>

      {lessons.length === 0 ? (
        <GlassCard className="p-10 text-center">
          <p className="text-body-sm text-on-surface-variant">No lessons yet.</p>
          <Link href="/teach/lessons/new" className="mt-3 inline-block rounded-xl bg-primary px-4 py-2 text-label-caps font-semibold text-on-primary shadow-pop">
            Create your first lesson
          </Link>
        </GlassCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lessons.map((lesson) => (
            <GlassCard key={lesson.id} className="flex h-full flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-title-sm leading-tight">{lesson.title}</h3>
                <LevelBadge level={lesson.cefrLevel} />
              </div>
              <p className="line-clamp-2 text-body-sm text-on-surface-variant">{lesson.description || "No description"}</p>
              <div className="mt-auto flex items-center justify-between pt-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    lesson.status === "published" ? "bg-tertiary/10 text-tertiary" : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {lesson.status}
                </span>
                <span className="text-body-sm text-on-surface-variant">v{lesson._count.versions} · {lesson._count.assignments} assigned</span>
              </div>
              <Link
                href={`/teach/lessons/${lesson.id}`}
                className="rounded-xl border border-outline-variant/40 px-3 py-2 text-center text-body-sm font-semibold text-primary hover:bg-primary-container/10"
              >
                Open lesson
              </Link>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
