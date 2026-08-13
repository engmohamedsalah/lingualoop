import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireRole } from "@/lib/auth";

export default async function AdminPage() {
  const user = await requireRole("admin");

  const [userCount, classCount, lessonCount, testCount, aiStats] = await Promise.all([
    prisma.user.count(),
    prisma.classGroup.count(),
    prisma.lesson.count(),
    prisma.test.count(),
    prisma.aiJobLog.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const aiByStatus = Object.fromEntries(aiStats.map((s) => [s.status, s._count._all]));

  const available = [
    { title: "Organizations & classes", desc: `${classCount} classes · invite codes, terms, capacity`, available: true },
    { title: "Users & roles", desc: `${userCount} users · memberships, suspension, role changes`, available: true },
    { title: "Content oversight", desc: `${lessonCount} lessons · ${testCount} tests`, available: true },
    { title: "AI job health", desc: `${aiByStatus.ok ?? 0} llm · ${aiByStatus.fallback ?? 0} fallback · ${aiByStatus.error ?? 0} errors`, available: true },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Platform Admin</h1>
        <p className="text-body-sm text-on-surface-variant">
          <span className="font-semibold">Overview only</span> — signed in as {user.name}. Organization-scoped admin controls land here.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        {available.map((card) => (
          <GlassCard key={card.title} className="p-6">
            <h2 className="text-title-sm">{card.title}</h2>
            <p className="mt-1 text-body-sm text-on-surface-variant">{card.desc}</p>
          </GlassCard>
        ))}
      </div>

      <GlassCard className="border-l-4 border-l-outline-variant p-6 opacity-70">
        <h2 className="text-title-sm">Coming soon <span className="ml-1 rounded-full bg-surface-container-high px-2 py-0.5 text-[10px] font-bold uppercase text-on-surface-variant">planned</span></h2>
        <ul className="mt-2 flex flex-col gap-1.5 text-body-sm text-on-surface-variant">
          <li>• Billing & seats (Stripe integration)</li>
          <li>• AI token budgets and cost reports per class</li>
          <li>• Audit logs (auth, roles, content, exports)</li>
          <li>• Data export / deletion approval workflow</li>
          <li>• Content moderation & quarantine</li>
        </ul>
        <p className="mt-3 text-body-sm text-on-surface-variant">
          These are planned per <code className="rounded bg-surface-container-high px-1">docs/superpowers/specs/2026-08-07-product-shell-gaps.md</code>.
        </p>
      </GlassCard>
    </div>
  );
}
