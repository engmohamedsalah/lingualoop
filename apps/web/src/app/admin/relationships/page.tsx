import Link from "next/link";
import { Button, Input, Select } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";
import { createPrismaAdminCatalogRepository, listAdminRelationships } from "@/features/admin/catalog-service";
import { RelationshipList } from "@/features/admin/catalog-view";

export default async function AdminRelationshipsPage({ searchParams }: { searchParams: Promise<{ q?: string; school?: string; class?: string; cursor?: string }> }) {
  await requireSystemAdmin();
  const params = await searchParams;
  const [result, schools, classes] = await Promise.all([
    listAdminRelationships(createPrismaAdminCatalogRepository(prisma), { query: params.q, schoolId: params.school || undefined, classId: params.class || undefined, cursor: params.cursor, limit: 25 }),
    prisma.organization.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.classGroup.findMany({ where: params.school ? { orgId: params.school } : undefined, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const queryString = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => value && key !== "cursor" ? [[key, value]] : [])).toString();
  return <div className="flex flex-col gap-6"><header><p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Support view</p><h1 className="mt-2 text-headline-md">Relationships</h1><p className="mt-2 max-w-2xl text-sm text-on-surface-variant">A student belongs to a class, and that class connects them to their teacher. LinguaLoop does not create hidden direct teacher–student ownership.</p></header><form className="grid gap-3 sm:grid-cols-[1fr_14rem_14rem_auto]"><Input name="q" defaultValue={params.q} placeholder="Teacher, student, class, or school" aria-label="Search relationships" /><Select name="school" defaultValue={params.school ?? ""} aria-label="Filter school"><option value="">All schools</option>{schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}</Select><Select name="class" defaultValue={params.class ?? ""} aria-label="Filter class"><option value="">All classes</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select><Button type="submit" variant="soft">Filter</Button></form><RelationshipList items={result.items} />{result.nextCursor ? <Link className="self-center font-semibold text-primary" href={`/admin/relationships?${queryString}${queryString ? "&" : ""}cursor=${encodeURIComponent(result.nextCursor)}`}>Next page →</Link> : null}</div>;
}
