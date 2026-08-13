import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge, SkillBadge } from "@lingualoop/ui";
import type { SessionUser, Skill } from "@lingualoop/types";
import { CEFR_LEVELS, SKILL_COLORS } from "@lingualoop/types";

export async function StudentHome({ user }: { user: SessionUser }) {
  const [overrides, lessons, tests, notifications, items] = await Promise.all([
    prisma.cefrOverride.findMany({ where: { userId: user.id } }),
    prisma.lesson.findMany({
      where: {
        status: "published",
        classGroupId: user.classGroupId ?? "__none__",
      },
      orderBy: { updatedAt: "desc" },
      include: { items: true, _count: { select: { items: true } } },
    }),
    prisma.testAssignment.findMany({
      where: { classGroupId: user.classGroupId ?? "__none__", status: "assigned" },
      include: { test: { include: { _count: { select: { questions: true } } } } },
      take: 3,
    }),
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 4 }),
    prisma.learningItem.findMany({
      where: { userId: user.id, status: { in: ["new", "learning"] } },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
  ]);

  const overrideBySkill = new Map(overrides.map((o) => [o.skill, o.level]));
  const skills = ["Reading", "Listening", "Writing", "Speaking"] as const;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-headline-md font-bold text-primary">Hi, {user.name.split(" ")[0]}!</h1>
        <p className="text-body-sm text-on-surface-variant">Ready to level up?</p>
      </header>

      {/* Level strip */}
      <GlassCard className="p-6">
        <div className="mb-4 flex items-center justify-between border-b border-outline-variant/30 pb-4">
          <div>
            <h2 className="text-title-sm">Your Level</h2>
            <p className="text-body-sm text-on-surface-variant">Teacher-set levels override assessments.</p>
          </div>
          <span className="rounded-md bg-tertiary-container/20 px-3 py-1 text-title-sm font-bold text-on-tertiary-container">
            Target: IELTS 6.5
          </span>
        </div>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
          {skills.map((skill) => {
            const level = overrideBySkill.get(skill);
            const idx = level ? CEFR_LEVELS.indexOf(level as (typeof CEFR_LEVELS)[number]) : -1;
            const pct = idx >= 0 ? ((idx + 1) / CEFR_LEVELS.length) * 100 : 0;
            return (
              <div key={skill}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-label-caps font-semibold text-on-surface-variant">{skill}</span>
                  <span className="text-body-sm font-bold">
                    {level ?? "Not set"}
                    {level && overrideBySkill.has(skill) && (
                      <span className="ml-1 rounded-full bg-primary-container/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary">
                        Teacher-set
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full" style={{ background: `${SKILL_COLORS[skill]}1a` }}>
                  <div className="h-full rounded-full" style={{ background: SKILL_COLORS[skill], width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </GlassCard>

      {/* Teacher lessons */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-title-sm">From your teacher</h2>
          <Link href="/app/lessons" className="text-label-caps font-semibold text-primary hover:underline">
            All lessons →
          </Link>
        </div>
        {lessons.length === 0 ? (
          <GlassCard className="p-6 text-body-sm text-on-surface-variant">
            No lessons yet — Nancy hasn&apos;t published anything to this class.
          </GlassCard>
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
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Upcoming tests */}
        <GlassCard className="p-6">
          <h2 className="mb-3 text-title-sm">Assigned tests</h2>
          {tests.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">Nothing due right now.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant/20">
              {tests.map((ta) => (
                <li key={ta.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-body-md font-semibold">{ta.test.title}</p>
                    <p className="text-body-sm text-on-surface-variant">
                      {ta.test._count.questions} questions · due {ta.dueDate ? ta.dueDate.toLocaleDateString() : "soon"}
                    </p>
                  </div>
                  <Link
                    href={`/app/tests/${ta.test.id}`}
                    className="rounded-xl bg-primary px-4 py-2 text-label-caps font-semibold text-on-primary shadow-pop"
                  >
                    Take test
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>

        {/* Review queue */}
        <GlassCard className="p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-title-sm">Review queue</h2>
            <Link href="/app/capture" className="text-label-caps font-semibold text-primary hover:underline">
              + Add session
            </Link>
          </div>
          {items.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">
              Nothing to review. Capture a session and the AI will build items for you.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant/20">
              {items.map((item) => {
                const fields = JSON.parse(item.fields) as Record<string, string>;
                const color = SKILL_COLORS[item.skill as Skill] ?? "#ab3500";
                return (
                  <li key={item.id} className="flex items-center gap-3 py-3">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body-md font-semibold">{fields.f1 ?? item.aspect}</p>
                      <p className="text-body-sm text-on-surface-variant">{item.aspect}</p>
                    </div>
                    <SkillBadge skill={item.skill as never} />
                  </li>
                );
              })}
            </ul>
          )}
        </GlassCard>
      </div>

      {/* Notifications */}
      <GlassCard className="p-6">
        <h2 className="mb-3 text-title-sm">Notifications</h2>
        {notifications.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">You're all caught up.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-outline-variant/20">
            {notifications.map((n) => {
              const payload = JSON.parse(n.payload) as { text?: string };
              return (
                <li key={n.id} className="flex items-center gap-3 py-2.5">
                  <span className="material-symbols-outlined text-primary">notifications</span>
                  <span className="text-body-sm">{payload.text ?? n.kind}</span>
                  <span className="ml-auto text-[11px] text-on-surface-variant">{n.createdAt.toLocaleDateString()}</span>
                </li>
              );
            })}
          </ul>
        )}
      </GlassCard>
    </div>
  );
}
