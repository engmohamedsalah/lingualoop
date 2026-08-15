import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { Roster } from "@/features/teacher/students/roster";
import {
  createPrismaTeacherStudentsRepository,
  listRoster,
  normalizeRosterQuery,
} from "@/features/teacher/students/service";

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireTeachingContext();
  const rawQuery = await searchParams;
  const query = normalizeRosterQuery(rawQuery);
  const [classGroup, page] = await Promise.all([
    prisma.classGroup.findFirst({ where: { id: actor.classGroupId, orgId: actor.orgId }, select: { id: true, name: true } }),
    listRoster(createPrismaTeacherStudentsRepository(prisma), actor, rawQuery),
  ]);
  if (!classGroup) notFound();

  return <Roster classGroupId={classGroup.id} className={classGroup.name} page={page} query={query} />;
}
