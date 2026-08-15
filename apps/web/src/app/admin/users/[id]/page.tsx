import Link from "next/link";
import { notFound } from "next/navigation";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";

export default async function AdminPersonDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSystemAdmin();
  const { id } = await params;
  const person = await prisma.user.findUnique({ where: { id }, select: {
    id: true, name: true, email: true, platformRole: true, createdAt: true,
    memberships: { where: { role: { in: ["teacher", "learner"] } }, orderBy: { classGroup: { name: "asc" } }, include: { classGroup: { include: { org: { select: { id: true, name: true } }, primaryInstructor: { select: { id: true, name: true } }, memberships: { where: { role: "teacher", status: "active" }, include: { user: { select: { id: true, name: true } } } } } } } },
  } });
  if (!person) notFound();
  return <div className="flex flex-col gap-6"><header><Link href="/admin/users" className="text-sm font-semibold text-primary">← People</Link><div className="mt-2 flex flex-wrap items-center gap-3"><h1 className="text-headline-md">{person.name}</h1>{person.platformRole === "system_admin" ? <span className="rounded-full bg-tertiary-container px-3 py-1 text-xs font-bold text-on-surface">System Admin</span> : null}</div><p className="text-sm text-on-surface-variant">{person.email} · joined {person.createdAt.toLocaleDateString()}</p></header>
    <section><h2 className="mb-3 text-title-sm">Class relationships</h2>{person.memberships.length === 0 ? <GlassCard className="p-8 text-center">This identity has no Teacher or Student class membership.</GlassCard> : <div className="grid gap-4">{person.memberships.map((membership) => <GlassCard key={membership.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">{membership.role === "learner" ? "Student" : "Teacher"}</p><Link href={`/admin/classes/${membership.classGroup.id}`} className="mt-1 block text-title-sm text-primary hover:underline">{membership.classGroup.name}</Link><p className="text-sm text-on-surface-variant">{membership.classGroup.org.name} · <span className="capitalize">{membership.status}</span></p>{membership.role === "learner" ? <p className="mt-2 text-sm">Teacher: {membership.classGroup.memberships.map((item) => item.user.name).join(", ") || membership.classGroup.primaryInstructor?.name || "Unassigned"}</p> : <p className="mt-2 text-sm">Responsible for students in this class.</p>}</div>{membership.status === "active" ? <Link href={`/admin/preview/${membership.id}?returnTo=${encodeURIComponent(`/admin/users/${person.id}`)}`} className="inline-flex min-h-11 items-center rounded-xl border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-primary-container/20">View as {membership.role === "learner" ? "Student" : "Teacher"}</Link> : null}</div></GlassCard>)}</div>}</section>
  </div>;
}
