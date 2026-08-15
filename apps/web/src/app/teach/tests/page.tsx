import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard, LevelBadge } from "@lingualoop/ui";
import { requireTeachingContext } from "@/lib/auth";

export default async function TeachTestsPage() {
  const user = await requireTeachingContext();
  const tests = await prisma.test.findMany({
    where: { authorId: user.id, orgId: user.orgId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { questions: true, attempts: true, versions: true, assignments: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-headline-md">Tests</h1>
          <p className="text-body-sm text-on-surface-variant">Your tests and how students performed.</p>
        </div>
        <Link href="/teach/tests/new" className="rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop">
          + New test
        </Link>
      </header>

      {tests.length === 0 ? (
        <GlassCard className="p-10 text-center">
          <p className="text-body-sm text-on-surface-variant">No tests yet.</p>
          <Link href="/teach/tests/new" className="mt-3 inline-block rounded-xl bg-primary px-4 py-2 text-label-caps font-semibold text-on-primary shadow-pop">
            Build your first test
          </Link>
        </GlassCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tests.map((test) => (
            <GlassCard key={test.id} className="flex h-full flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-title-sm leading-tight">{test.title}</h3>
                <LevelBadge level={test.cefrLevel} />
              </div>
              <p className="line-clamp-2 text-body-sm text-on-surface-variant">
                {test._count.questions} questions · {test.timeLimitMin ?? "—"} min
              </p>
              <div className="mt-auto flex items-center justify-between pt-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    test.status === "published" ? "bg-tertiary/10 text-tertiary" : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {test.status}
                </span>
                <span className="text-body-sm text-on-surface-variant">{test._count.attempts} attempts</span>
              </div>
              <p className="text-xs text-on-surface-variant">v{test._count.versions} · {test._count.assignments} assignments</p>
              <Link
                href={`/teach/tests/${test.id}`}
                className="rounded-xl border border-outline-variant/40 px-3 py-2 text-center text-body-sm font-semibold text-primary hover:bg-primary-container/10"
              >
                Open test
              </Link>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
