import Link from "next/link";
import { Button, GlassCard, Input, Label, Select } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";
import { createAdminClassAction } from "@/features/admin/actions";

export default async function AdminClassesPage({ searchParams }: { searchParams: Promise<{ q?: string; school?: string; status?: string }> }) {
  await requireSystemAdmin();
  const params = await searchParams;
  const query = params.q?.trim().slice(0, 100);
  const [classes, schools, teachers] = await Promise.all([
    prisma.classGroup.findMany({
      where: {
        ...(params.school ? { orgId: params.school } : {}),
        ...(params.status === "unassigned" ? { memberships: { none: { role: "teacher", status: "active" } } } : {}),
        ...(query ? { OR: [{ name: { contains: query } }, { org: { name: { contains: query } } }, { primaryInstructor: { name: { contains: query } } }] } : {}),
      },
      orderBy: [{ org: { name: "asc" } }, { name: "asc" }],
      include: { org: { select: { id: true, name: true } }, primaryInstructor: { select: { id: true, name: true } }, _count: { select: { memberships: true } } },
    }),
    prisma.organization.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.user.findMany({ where: { memberships: { some: { role: "teacher", status: "active" } } }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true } }),
  ]);

  return <div className="flex flex-col gap-6"><header><p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Directory</p><h1 className="mt-2 text-headline-md">Classes</h1><p className="mt-2 text-sm text-on-surface-variant">Search and manage classes across every school.</p></header>{params.status && !["unassigned"].includes(params.status) ? <p role="status" className="rounded-xl bg-primary-container/30 p-3 text-sm font-semibold">Class {params.status}.</p> : null}
    <GlassCard className="p-6"><h2 className="text-title-sm">Create a class</h2><form action={createAdminClassAction} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><div><Label htmlFor="school-id">School</Label><Select id="school-id" name="schoolId" required><option value="">Select school</option>{schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}</Select></div><div><Label htmlFor="class-name">Class name</Label><Input id="class-name" name="name" required /></div><div><Label htmlFor="teacher-id">Primary teacher (optional)</Label><Select id="teacher-id" name="teacherId"><option value="">Unassigned</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name} · {teacher.email}</option>)}</Select></div><div><Label htmlFor="term-label">Term</Label><Input id="term-label" name="termLabel" placeholder="Fall 2026" /></div><div><Label htmlFor="default-level">Default level</Label><Select id="default-level" name="defaultLevel" defaultValue="B1">{["A1", "A2", "B1", "B2", "C1", "C2"].map((level) => <option key={level} value={level}>{level}</option>)}</Select></div><Button type="submit" className="self-end">Create class</Button></form></GlassCard>
    <form className="grid gap-3 sm:grid-cols-[1fr_14rem_auto]"><Input name="q" defaultValue={params.q} placeholder="Search class, school, or teacher" aria-label="Search classes" /><Select name="school" defaultValue={params.school ?? ""} aria-label="Filter by school"><option value="">All schools</option>{schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}</Select><Button type="submit" variant="soft">Filter</Button></form>
    {classes.length === 0 ? <GlassCard className="p-8 text-center">No classes match these filters.</GlassCard> : <div className="grid gap-4 sm:grid-cols-2">{classes.map((item) => <Link key={item.id} href={`/admin/classes/${item.id}`}><GlassCard className="h-full p-5 transition-transform hover:-translate-y-0.5"><div className="flex items-start justify-between gap-3"><div><h2 className="text-title-sm">{item.name}</h2><p className="text-sm text-on-surface-variant">{item.org.name}</p></div><span className="rounded-full bg-surface-container px-3 py-1 text-xs font-semibold">{item.defaultLevel ?? "—"}</span></div><p className="mt-4 text-sm">Teacher: <strong>{item.primaryInstructor?.name ?? "Unassigned"}</strong></p><p className="mt-1 text-xs text-on-surface-variant">{item._count.memberships} memberships · {item.termLabel ?? "No term"}</p></GlassCard></Link>)}</div>}
  </div>;
}
