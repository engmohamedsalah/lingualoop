import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge, SkillBadge } from "@lingualoop/ui";
import { requireUser } from "@/lib/auth";

export default async function LessonsPage() {
  const user = await requireUser();
  const lessons = await prisma.lesson.findMany({
    where: { status: "published", OR: [{ classGroupId: user.classGroupId ?? undefined }, { classGroupId: null }] },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { items: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-headline-md">My Lessons</h1>
          <p className="text-body-sm text-on-surface-variant">Everything you've captured — your personal English corpus.</p>
        </div>
        <Link href="/app/capture" className="rounded-xl bg-primary-container px-4 py-2.5 text-label-caps font-semibold text-on-primary-container shadow-pop">
          + Add lesson
        </Link>
      </header>

      {lessons.length === 0 ? (
        <GlassCard className="p-10 text-center text-body-sm text-on-surface-variant">No lessons yet.</GlassCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lessons.map((lesson) => {
            const skills = JSON.parse(lesson.skills) as string[];
            return (
              <Link key={lesson.id} href={`/app/lessons/${lesson.id}`} className="group">
                <GlassCard className="flex h-full flex-col gap-3 p-5 transition-transform group-hover:-translate-y-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-title-sm leading-tight group-hover:text-primary">{lesson.title}</h3>
                    <LevelBadge level={lesson.cefrLevel} />
                  </div>
                  <p className="line-clamp-2 text-body-sm text-on-surface-variant">{lesson.description}</p>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                    {skills.map((s) => (
                      <SkillBadge key={s} skill={s as never} />
                    ))}
                    <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-[11px] font-bold text-on-surface-variant">
                      {lesson._count.items} items
                    </span>
                  </div>
                </GlassCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
