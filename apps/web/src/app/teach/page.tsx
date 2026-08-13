import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge } from "@lingualoop/ui";
import { requireRole } from "@/lib/auth";

export default async function TeacherDashboard() {
  const user = await requireRole("teacher", "admin");

  const [memberships, lessons, tests, aiLogs, klass] = await Promise.all([
    prisma.membership.findMany({
      where: { classGroupId: user.classGroupId ?? undefined, role: "learner" },
      include: { user: { include: { cefrOverrides: true } } },
    }),
    prisma.lesson.findMany({
      where: { authorId: user.id },
      orderBy: { updatedAt: "desc" },
      take: 5,
      include: { _count: { select: { items: true } } },
    }),
    prisma.test.findMany({
      where: { authorId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { _count: { select: { questions: true } } },
    }),
    prisma.aiJobLog.groupBy({ by: ["status"], _count: { _all: true } }),
    user.classGroupId ? prisma.classGroup.findUnique({ where: { id: user.classGroupId } }) : Promise.resolve(null),
  ]);

  const students = memberships.map((m) => m.user);
  const aiStats = Object.fromEntries(aiLogs.map((l) => [l.status, l._count._all]));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-headline-md">Teacher Dashboard</h1>
          <p className="text-body-sm text-on-surface-variant">{klass?.name ?? "Your class"} · {students.length} students</p>
        </div>
        <div className="flex gap-2">
          <Link href="/teach/lessons/new" className="rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop">
            + New lesson
          </Link>
          <Link href="/teach/tests/new" className="rounded-xl bg-surface-container px-4 py-2.5 text-label-caps font-semibold text-on-surface shadow-pop">
            + New test
          </Link>
        </div>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <GlassCard className="p-4">
          <p className="text-[11px] font-bold text-tertiary">STUDENTS</p>
          <p className="text-headline-md">{students.length}</p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-[11px] font-bold text-tertiary">LESSONS</p>
          <p className="text-headline-md">{lessons.length}</p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-[11px] font-bold text-tertiary">TESTS</p>
          <p className="text-headline-md">{tests.length}</p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-[11px] font-bold text-tertiary">AI JOBS</p>
          <p className="text-headline-md">
            {(aiStats.ok ?? 0) + (aiStats.fallback ?? 0) + (aiStats.error ?? 0)}
          </p>
          <p className="text-[11px] text-on-surface-variant">
            {aiStats.ok ?? 0} llm · {aiStats.fallback ?? 0} fallback
          </p>
        </GlassCard>
      </div>

      {/* Roster */}
      <GlassCard className="overflow-hidden">
        <div className="border-b border-outline-variant/30 p-5">
          <h2 className="text-title-sm">Student roster</h2>
        </div>
        {students.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            <p className="text-body-sm text-on-surface-variant">No students yet.</p>
            <p className="flex items-center gap-2 text-body-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-tertiary">groups</span>
              Share this class code so students can join:
              <span className="rounded-md bg-surface-container-high px-2 py-0.5 font-mono font-bold">{klass?.inviteCode ?? "—"}</span>
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-left text-body-sm">
            <thead className="bg-surface-container-lowest/50 text-label-caps font-semibold text-on-surface-variant">
              <tr>
                <th className="px-6 py-3">Student</th>
                <th className="px-6 py-3">Level</th>
                <th className="px-6 py-3">Teacher-set</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {students.map((s) => {
                const overrides = s.cefrOverrides;
                return (
                  <tr key={s.id}>
                    <td className="px-6 py-3">
                      <p className="font-semibold">{s.name}</p>
                      <p className="text-[12px] text-on-surface-variant">{s.email}</p>
                    </td>
                    <td className="px-6 py-3">
                      <LevelBadge level={overrides[0]?.level ?? "B1"} />
                    </td>
                    <td className="px-6 py-3">
                      {overrides.length > 0 ? (
                        <span className="rounded-full bg-primary-container/20 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                          {overrides.map((o) => `${o.skill}: ${o.level}`).join(", ")}
                        </span>
                      ) : (
                        <span className="text-on-surface-variant/50">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </GlassCard>

      {/* Recent content */}
      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard className="p-6">
          <h2 className="mb-3 text-title-sm">Recent lessons</h2>
          {lessons.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">No lessons yet — use the Lesson Builder.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant/20">
              {lessons.map((l) => (
                <li key={l.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-semibold">{l.title}</p>
                    <p className="text-body-sm text-on-surface-variant">{l._count.items} items · {l.status}</p>
                  </div>
                  <LevelBadge level={l.cefrLevel} />
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
        <GlassCard className="p-6">
          <h2 className="mb-3 text-title-sm">Recent tests</h2>
          {tests.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">No tests yet — use the Test Builder.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant/20">
              {tests.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-3">
                  <p className="font-semibold">{t.title}</p>
                  <span className="text-body-sm text-on-surface-variant">{t._count.questions} questions</span>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
