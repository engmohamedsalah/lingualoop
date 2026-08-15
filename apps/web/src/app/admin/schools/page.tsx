import Link from "next/link";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";
import { createAdminSchoolAction } from "@/features/admin/actions";

export default async function AdminSchoolsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireSystemAdmin();
  const params = await searchParams;
  const query = params.q?.trim().slice(0, 100);
  const schools = await prisma.organization.findMany({
    where: query ? { OR: [{ name: { contains: query } }, { domain: { contains: query } }] } : undefined,
    orderBy: { name: "asc" },
    include: { classGroups: { select: { id: true, memberships: { where: { status: "active", role: { in: ["teacher", "learner"] } }, select: { userId: true, role: true } } } } },
  });

  return <div className="flex flex-col gap-6">
    <header><p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Directory</p><h1 className="mt-2 text-headline-md">Schools</h1><p className="mt-2 text-body-sm text-on-surface-variant">Every school operating in LinguaLoop.</p></header>
    {params.status ? <p role="status" className="rounded-xl bg-primary-container/30 p-3 text-sm font-semibold">School {params.status}.</p> : null}
    <GlassCard className="p-6"><h2 className="text-title-sm">Create a school</h2><form action={createAdminSchoolAction} className="mt-4 grid gap-4 sm:grid-cols-2"><div><Label htmlFor="school-name">School name</Label><Input id="school-name" name="name" required /></div><div><Label htmlFor="school-domain">Domain (optional)</Label><Input id="school-domain" name="domain" placeholder="school.example" /></div><Button type="submit" className="sm:col-span-2 sm:justify-self-start">Create school</Button></form></GlassCard>
    <form className="flex flex-col gap-2 sm:flex-row"><Input name="q" defaultValue={params.q} placeholder="Search school or domain" aria-label="Search schools" /><Button type="submit" variant="soft">Search</Button></form>
    {schools.length === 0 ? <GlassCard className="p-8 text-center">No schools found.</GlassCard> : <div className="grid gap-4 sm:grid-cols-2">{schools.map((school) => {
      const memberships = school.classGroups.flatMap((classGroup) => classGroup.memberships);
      const teacherCount = new Set(memberships.filter((item) => item.role === "teacher").map((item) => item.userId)).size;
      const studentCount = new Set(memberships.filter((item) => item.role === "learner").map((item) => item.userId)).size;
      return <Link key={school.id} href={`/admin/schools/${school.id}`}><GlassCard className="h-full p-5 transition-transform hover:-translate-y-0.5"><h2 className="text-title-sm">{school.name}</h2><p className="mt-1 text-sm text-on-surface-variant">{school.domain ?? "No domain"}</p><dl className="mt-4 grid grid-cols-3 gap-2 text-center"><div><dt className="text-xs text-on-surface-variant">Classes</dt><dd className="font-bold">{school.classGroups.length}</dd></div><div><dt className="text-xs text-on-surface-variant">Teachers</dt><dd className="font-bold">{teacherCount}</dd></div><div><dt className="text-xs text-on-surface-variant">Students</dt><dd className="font-bold">{studentCount}</dd></div></dl></GlassCard></Link>;
    })}</div>}
  </div>;
}
