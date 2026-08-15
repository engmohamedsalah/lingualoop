import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge, SkillBadge } from "@lingualoop/ui";
import type { ScopedSessionUser, Skill } from "@lingualoop/types";
import { CEFR_LEVELS, SKILL_COLORS } from "@lingualoop/types";
import { learnerAssignmentWhere, preferAccessibleAssignments } from "./assessment-policy";
import { decodeSkills } from "@/features/content/decoders";
import { NextActionCard } from "@/components/next-action-card";

export async function StudentHome({ user }: { user: ScopedSessionUser }) {
  const now = new Date();
  const [dbUser, classGroup, overrides, lessonDeliveries, testAssignments, reviewCards] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { targetExam: true, targetScore: true, targetDate: true } }),
    prisma.classGroup.findFirst({
      where: { id: user.classGroupId },
      select: { name: true, org: { select: { name: true } }, primaryInstructor: { select: { name: true } } },
    }),
    prisma.cefrOverride.findMany({ where: { userId: user.id } }),
    prisma.lessonDelivery.findMany({
      where: {
        learnerId: user.id,
        status: { not: "cancelled" },
        assignment: {
          classGroupId: user.classGroupId,
          status: "assigned",
          lessonVersion: { status: "published" },
          AND: [
            { OR: [{ availableAt: null }, { availableAt: { lte: now } }] },
            { OR: [{ dueDate: null }, { dueDate: { gte: now } }] },
          ],
        },
      },
      orderBy: { assignment: { assignedAt: "desc" } },
      take: 3,
      include: {
        assignment: {
          include: {
            lesson: { select: { id: true } },
            lessonVersion: { include: { _count: { select: { items: true } } } },
          },
        },
      },
    }),
    prisma.testAssignment.findMany({
      where: learnerAssignmentWhere({ userId: user.id, classGroupId: user.classGroupId, now }),
      include: { test: { include: { _count: { select: { questions: true } } } } },
      orderBy: { assignedAt: "desc" },
    }),
    prisma.reviewCard.findMany({
      where: { userId: user.id, dueAt: { lte: now }, learningItem: { status: { in: ["new", "learning"] } } },
      include: { learningItem: true },
      orderBy: { dueAt: "asc" },
      take: 4,
    }),
  ]);
  const tests = preferAccessibleAssignments(testAssignments, {
    userId: user.id,
    classGroupId: user.classGroupId,
    now,
  }).slice(0, 3);
  const lessons = lessonDeliveries.flatMap((delivery) => {
    const version = delivery.assignment.lessonVersion;
    return version ? [{ ...version, id: delivery.assignment.lesson.id }] : [];
  });
  const nextAction = lessons[0]
    ? {
        title: `Continue ${lessons[0].title}`,
        description: "Pick up with the newest lesson from your teacher.",
        href: `/app/lessons/${lessons[0].id}`,
        actionLabel: "Open lesson",
      }
    : tests[0]
      ? {
          title: `Take ${tests[0].test.title}`,
          description: "This assigned test is ready when you are.",
          href: `/app/tests/${tests[0].test.id}`,
          actionLabel: "Take test",
        }
      : reviewCards[0]
        ? {
            title: "Review what you learned",
            description: `${reviewCards.length} review ${reviewCards.length === 1 ? "card is" : "cards are"} due now.`,
            href: `/app/practice/${reviewCards[0].id}`,
            actionLabel: "Start review",
          }
        : {
            title: "Start a study session",
            description: "Capture something you want to remember and turn it into practice.",
            href: "/app/capture",
            actionLabel: "Capture learning",
          };

  const overrideBySkill = new Map(overrides.map((o) => [o.skill, o.level]));
  const skills = ["Reading", "Listening", "Writing", "Speaking"] as const;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-headline-md font-bold text-primary">Hi, {user.name.split(" ")[0]}!</h1>
        <p className="text-body-sm text-on-surface-variant">
          {classGroup ? (
            <>
              Learning in{" "}
              <Link href="/app/class" className="font-semibold text-primary hover:underline">
                {classGroup.name}
              </Link>
              {classGroup.org.name ? ` at ${classGroup.org.name}` : ""}.
            </>
          ) : (
            "Ready to level up?"
          )}
        </p>
      </header>

      <NextActionCard
        eyebrow="Your next step"
        title={nextAction.title}
        description={nextAction.description}
        href={nextAction.href}
        actionLabel={nextAction.actionLabel}
      />

      {/* Level strip */}
      <GlassCard className="p-6">
        <div className="mb-4 flex items-center justify-between border-b border-outline-variant/30 pb-4">
          <div>
            <h2 className="text-title-sm">Your Level</h2>
            <p className="text-body-sm text-on-surface-variant">Teacher-set levels override assessments.</p>
          </div>
          {dbUser.targetExam || dbUser.targetScore ? (
            <span className="rounded-md bg-tertiary-container/20 px-3 py-1 text-title-sm font-bold text-on-tertiary-container">
              Target: {[dbUser.targetExam, dbUser.targetScore].filter(Boolean).join(" ")}
              {dbUser.targetDate ? <span className="ml-1 text-[11px] font-normal">by {dbUser.targetDate.toLocaleDateString()}</span> : null}
            </span>
          ) : (
            <Link href="/app/settings" className="text-body-sm font-semibold text-primary hover:underline">Set a learning target →</Link>
          )}
        </div>
        <div className="grid grid-cols-2 gap-6 xl:grid-cols-4">
          {skills.map((skill) => {
            const level = overrideBySkill.get(skill);
            const idx = level ? CEFR_LEVELS.indexOf(level as (typeof CEFR_LEVELS)[number]) : -1;
            const pct = idx >= 0 ? ((idx + 1) / CEFR_LEVELS.length) * 100 : null;
            return (
              <div key={skill}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-label-caps font-semibold text-on-surface-variant">{skill}</span>
                  <span className="text-body-sm font-bold">
                    {level ?? "Not assessed yet"}
                    {level && overrideBySkill.has(skill) && (
                      <span className="ml-1 rounded-full bg-primary-container/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary">
                        Teacher-set
                      </span>
                    )}
                  </span>
                </div>
                {pct === null ? (
                  <p className="text-[11px] text-on-surface-variant">
                    Complete an assessment or ask your teacher to set this level.
                  </p>
                ) : (
                  <div className="h-3 w-full overflow-hidden rounded-full" style={{ background: `${SKILL_COLORS[skill]}1a` }}>
                    <div className="h-full rounded-full" style={{ background: SKILL_COLORS[skill], width: `${pct}%` }} />
                  </div>
                )}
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
            No lessons yet{classGroup?.primaryInstructor?.name ? ` — ${classGroup.primaryInstructor.name} has not assigned one to ${classGroup.name}.` : ". Your teacher’s assignments will appear here."}
          </GlassCard>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {lessons.map((lesson) => {
              const skills = decodeSkills(lesson.skills).value;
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
            <div>
              <h2 className="text-title-sm">Review queue</h2>
              <p className="text-body-sm text-on-surface-variant">{reviewCards.length} due now</p>
            </div>
            <Link href="/app/review" className="text-label-caps font-semibold text-primary hover:underline">
              Review all →
            </Link>
          </div>
          {reviewCards.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">
              You are caught up. <Link href="/app/capture" className="font-semibold text-primary hover:underline">Add a study session</Link> to create more cards.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant/20">
              {reviewCards.map((card) => {
                const item = card.learningItem;
                const fields = JSON.parse(item.fields) as Record<string, string>;
                const color = SKILL_COLORS[item.skill as Skill] ?? "#ab3500";
                return (
                  <li key={card.id}>
                    <Link href={`/app/practice/${card.id}`} className="flex items-center gap-3 py-3 hover:text-primary">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body-md font-semibold">{fields.f1 ?? item.aspect}</p>
                        <p className="text-body-sm text-on-surface-variant">{item.aspect}</p>
                      </div>
                      <SkillBadge skill={item.skill as never} />
                      <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </GlassCard>
      </div>

    </div>
  );
}
