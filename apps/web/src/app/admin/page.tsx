import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { requireSystemAdmin } from "@/lib/auth";
import { createPrismaSystemOverviewRepository, getSystemOverview } from "@/features/admin/overview-service";

export default async function AdminPage() {
  await requireSystemAdmin();
  const overview = await getSystemOverview(createPrismaSystemOverviewRepository(prisma));
  const totals = [
    { label: "Schools", value: overview.schoolCount, href: "/admin/schools" },
    { label: "Classes", value: overview.classCount, href: "/admin/classes" },
    { label: "Teachers", value: overview.teacherCount, href: "/admin/users?role=teacher" },
    { label: "Students", value: overview.studentCount, href: "/admin/users?role=learner" },
  ];
  const attention = [
    { label: "Pending join requests", value: overview.pendingJoinRequestCount, href: "/admin/access" },
    { label: "Account requests", value: overview.pendingAccountRequestCount, href: "/admin/account-requests" },
    { label: "Suspended memberships", value: overview.suspendedMembershipCount, href: "/admin/users?status=suspended" },
    { label: "Classes without a teacher", value: overview.classWithoutTeacherCount, href: "/admin/classes?status=unassigned" },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">System administration</p>
        <h1 className="mt-2 text-headline-md">System overview</h1>
        <p className="mt-2 max-w-2xl text-body-sm text-on-surface-variant">See every school, class, teacher, student, and access issue across LinguaLoop.</p>
      </header>

      <section aria-labelledby="system-totals">
        <h2 id="system-totals" className="mb-3 text-title-sm">Across LinguaLoop</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {totals.map((item) => <Link key={item.label} href={item.href}><GlassCard className="h-full p-5 transition-transform hover:-translate-y-0.5"><p className="text-3xl font-bold text-primary">{item.value}</p><p className="mt-1 text-sm font-semibold">{item.label}</p></GlassCard></Link>)}
        </div>
      </section>

      <section aria-labelledby="attention-heading">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 id="attention-heading" className="text-title-sm">Needs attention</h2><Link href="/admin/access" className="text-sm font-semibold text-primary">Review access</Link></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {attention.map((item) => <Link key={item.label} href={item.href}><GlassCard className="flex items-center justify-between gap-4 p-5"><span className="font-semibold">{item.label}</span><span className="rounded-full bg-primary-container px-3 py-1 text-sm font-bold text-on-primary-container">{item.value}</span></GlassCard></Link>)}
        </div>
      </section>

      <section aria-labelledby="recent-activity">
        <h2 id="recent-activity" className="mb-3 text-title-sm">Recent safe audit activity</h2>
        <GlassCard className="overflow-hidden">
          {overview.recentAuditEvents.length === 0 ? <p className="p-6 text-sm text-on-surface-variant">No audit events yet.</p> : <ul className="divide-y divide-outline-variant/20">{overview.recentAuditEvents.map((event) => <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4"><div><p className="text-sm font-semibold">{event.action.replaceAll("_", " ")}</p><p className="text-xs text-on-surface-variant">{event.entityType} · {event.entityId}</p></div><time className="text-xs text-on-surface-variant">{event.createdAt.toLocaleString()}</time></li>)}</ul>}
        </GlassCard>
      </section>
    </div>
  );
}
