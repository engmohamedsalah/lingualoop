import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge, SkillBadge } from "@lingualoop/ui";
import { requireUser } from "@/lib/auth";

export default async function LessonDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const lesson = await prisma.lesson.findFirst({
    where: { id, status: "published", classGroupId: user.classGroupId ?? "__none__" },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      resources: true,
      assignments: true,
    },
  });
  if (!lesson) notFound();

  const skills = JSON.parse(lesson.skills) as string[];
  const grouped = new Map<string, typeof lesson.items>();
  for (const item of lesson.items) {
    const list = grouped.get(item.aspect) ?? [];
    list.push(item);
    grouped.set(item.aspect, list);
  }

  const testAssignment = await prisma.testAssignment.findFirst({
    where: {
      classGroupId: user.classGroupId ?? "__none__",
      status: "assigned",
      OR: [{ lessonId: lesson.id }, { lessonId: null }],
    },
    include: { test: true },
  });

  return (
    <div className="flex flex-col gap-6">
      <Link href="/app/lessons" className="w-fit text-body-sm font-semibold text-on-surface-variant hover:text-primary">
        ← My Lessons
      </Link>

      <header className="rounded-2xl border border-white/40 bg-white/70 p-6 shadow-glass backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-headline-md">{lesson.title}</h1>
          <LevelBadge level={lesson.cefrLevel} />
          <span className="inline-flex items-center gap-1 rounded-full bg-tertiary/10 px-2.5 py-0.5 text-[11px] font-bold text-tertiary">
            <span className="material-symbols-outlined text-[13px]">school</span>Shared by your teacher
          </span>
        </div>
        <p className="text-body-sm text-on-surface-variant">{lesson.description}</p>
        <div className="flex flex-wrap gap-2">
          {skills.map((s) => (
            <SkillBadge key={s} skill={s as never} />
          ))}
        </div>
        {testAssignment && (
          <Link
            href={`/app/tests/${testAssignment.test.id}`}
            className="mt-1 w-fit rounded-xl bg-primary px-5 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop"
          >
            Take the attached test → {testAssignment.test.title}
          </Link>
        )}
      </header>

      {lesson.objective && (
        <GlassCard className="border-l-4 border-l-tertiary p-5">
          <p className="text-body-sm text-on-surface-variant">
            <span className="font-semibold text-on-surface">Objective:</span> {lesson.objective}
          </p>
        </GlassCard>
      )}

      {[...grouped.entries()].map(([aspect, items]) => (
        <GlassCard key={aspect} className="p-6">
          <h2 className="mb-3 text-title-sm">{aspect}</h2>
          <ul className="flex flex-col divide-y divide-outline-variant/20">
            {items.map((item) => {
              const fields = JSON.parse(item.fields) as Record<string, string>;
              return (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{fields.f1 ?? item.aspect}</p>
                    {(fields.f2 || fields.f3) && (
                      <p className="truncate text-body-sm text-on-surface-variant">{fields.f2 ? `${fields.f2} · ` : ""}{fields.f3}</p>
                    )}
                  </div>
                  <SkillBadge skill={item.skill as never} />
                </li>
              );
            })}
          </ul>
        </GlassCard>
      ))}

      {lesson.resources.length > 0 && (
        <GlassCard className="p-6">
          <h2 className="mb-3 text-title-sm">Resources</h2>
          <ul className="flex flex-col gap-2">
            {lesson.resources.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-xl bg-surface-container-lowest/60 px-4 py-2.5 text-body-sm">
                <span className="material-symbols-outlined text-tertiary">link</span>
                <span className="truncate">{r.title}</span>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}
    </div>
  );
}
