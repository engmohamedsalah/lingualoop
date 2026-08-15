import Link from "next/link";
import { notFound } from "next/navigation";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";

export default async function AdminSchoolDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSystemAdmin();
  const { id } = await params;
  const school = await prisma.organization.findUnique({
    where: { id },
    include: { classGroups: { orderBy: { name: "asc" }, include: { primaryInstructor: { select: { id: true, name: true } }, memberships: { where: { role: { in: ["teacher", "learner"] } }, include: { user: { select: { id: true, name: true, email: true } } } }, _count: { select: { lessons: true, assignments: true, testAssignments: true } } } } },
  });
  if (!school) notFound();
  return <div className="flex flex-col gap-6"><header><Link href="/admin/schools" className="text-sm font-semibold text-primary">← Schools</Link><h1 className="mt-2 text-headline-md">{school.name}</h1><p className="text-sm text-on-surface-variant">{school.domain ?? "No school domain"} · {school.classGroups.length} classes</p></header>{school.classGroups.length === 0 ? <GlassCard className="p-8 text-center">This school has no classes yet.</GlassCard> : <div className="grid gap-4">{school.classGroups.map((classGroup) => {
    const teachers = classGroup.memberships.filter((item) => item.role === "teacher");
    const students = classGroup.memberships.filter((item) => item.role === "learner");
    return <GlassCard key={classGroup.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><Link href={`/admin/classes/${classGroup.id}`} className="text-title-sm text-primary hover:underline">{classGroup.name}</Link><p className="text-sm text-on-surface-variant">{classGroup.termLabel ?? "No term"} · {classGroup.defaultLevel ?? "No level"}</p></div><span className="rounded-full bg-surface-container px-3 py-1 text-xs font-semibold">{students.length} students</span></div><p className="mt-3 text-sm"><strong>Primary teacher:</strong> {classGroup.primaryInstructor?.name ?? "Unassigned"}</p><p className="mt-1 text-xs text-on-surface-variant">{teachers.length} teacher memberships · {classGroup._count.lessons} lessons · {classGroup._count.assignments + classGroup._count.testAssignments} assignments</p></GlassCard>;
  })}</div>}</div>;
}
