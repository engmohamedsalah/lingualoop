import type { PrismaClient } from "@lingualoop/db";
import type { ClassRole } from "@lingualoop/types";

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 50;

interface PageInput {
  query?: string;
  cursor?: string;
  limit?: number;
}

export interface AdminRelationshipRow {
  membershipId: string;
  schoolId: string;
  schoolName: string;
  classId: string;
  className: string;
  teacherId: string | null;
  teacherName: string | null;
  studentId: string;
  studentName: string;
  status: string;
}

export interface AdminPersonRow {
  userId: string;
  name: string;
  email: string;
  platformRole: string | null;
  membershipId: string | null;
  role: ClassRole | null;
  status: string | null;
  schoolId: string | null;
  schoolName: string | null;
  classId: string | null;
  className: string | null;
}

export interface AdminRelationshipQuery extends PageInput {
  schoolId?: string;
  classId?: string;
}

export interface AdminPeopleQuery extends AdminRelationshipQuery {
  role?: ClassRole;
  status?: string;
}

interface RepositoryPageInput {
  query: string | undefined;
  schoolId: string | undefined;
  classId: string | undefined;
  cursor: string | undefined;
  take: number;
}

export interface AdminCatalogRepository {
  listRelationships(input: RepositoryPageInput): Promise<AdminRelationshipRow[]>;
  listPeople(input: RepositoryPageInput & { role: ClassRole | undefined; status: string | undefined }): Promise<AdminPersonRow[]>;
}

export interface AdminPage<T> {
  items: T[];
  nextCursor: string | null;
}

function normalizeQuery(query: string | undefined): string | undefined {
  const normalized = query?.trim();
  return normalized ? normalized : undefined;
}

function pageSize(limit: number | undefined): number {
  if (!Number.isFinite(limit)) return DEFAULT_PAGE_SIZE;
  return Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(limit ?? DEFAULT_PAGE_SIZE)));
}

function toPage<T>(rows: T[], limit: number, cursorFor: (row: T) => string): AdminPage<T> {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return {
    items,
    nextCursor: hasMore && items.length > 0 ? cursorFor(items[items.length - 1]!) : null,
  };
}

export async function listAdminRelationships(
  repository: Pick<AdminCatalogRepository, "listRelationships">,
  input: AdminRelationshipQuery = {},
): Promise<AdminPage<AdminRelationshipRow>> {
  const limit = pageSize(input.limit);
  const rows = await repository.listRelationships({
    query: normalizeQuery(input.query),
    schoolId: input.schoolId,
    classId: input.classId,
    cursor: input.cursor,
    take: limit + 1,
  });
  return toPage(rows, limit, (row) => row.membershipId);
}

export async function listAdminPeople(
  repository: Pick<AdminCatalogRepository, "listPeople">,
  input: AdminPeopleQuery = {},
): Promise<AdminPage<AdminPersonRow>> {
  const limit = pageSize(input.limit);
  const rows = await repository.listPeople({
    query: normalizeQuery(input.query),
    role: input.role,
    status: input.status,
    schoolId: input.schoolId,
    classId: input.classId,
    cursor: input.cursor,
    take: limit + 1,
  });
  return toPage(rows, limit, (row) => row.membershipId ?? row.userId);
}

export function createPrismaAdminCatalogRepository(prisma: PrismaClient): AdminCatalogRepository {
  return {
    async listRelationships(input) {
      const memberships = await prisma.membership.findMany({
        where: {
          role: "learner",
          ...(input.schoolId ? { classGroup: { orgId: input.schoolId } } : {}),
          ...(input.classId ? { classGroupId: input.classId } : {}),
          ...(input.query
            ? {
                OR: [
                  { user: { name: { contains: input.query } } },
                  { user: { email: { contains: input.query } } },
                  { classGroup: { name: { contains: input.query } } },
                  { classGroup: { org: { name: { contains: input.query } } } },
                ],
              }
            : {}),
        },
        ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
        orderBy: { id: "asc" },
        take: input.take,
        include: {
          user: { select: { id: true, name: true } },
          classGroup: {
            include: {
              org: { select: { id: true, name: true } },
              primaryInstructor: { select: { id: true, name: true } },
            },
          },
        },
      });

      return memberships.map((membership) => ({
        membershipId: membership.id,
        schoolId: membership.classGroup.org.id,
        schoolName: membership.classGroup.org.name,
        classId: membership.classGroup.id,
        className: membership.classGroup.name,
        teacherId: membership.classGroup.primaryInstructor?.id ?? null,
        teacherName: membership.classGroup.primaryInstructor?.name ?? null,
        studentId: membership.user.id,
        studentName: membership.user.name,
        status: membership.status,
      }));
    },

    async listPeople(input) {
      const memberships = await prisma.membership.findMany({
        where: {
          role: input.role ? input.role : { in: ["teacher", "learner"] },
          ...(input.status ? { status: input.status } : {}),
          ...(input.schoolId ? { classGroup: { orgId: input.schoolId } } : {}),
          ...(input.classId ? { classGroupId: input.classId } : {}),
          ...(input.query
            ? {
                OR: [
                  { user: { name: { contains: input.query } } },
                  { user: { email: { contains: input.query } } },
                  { classGroup: { name: { contains: input.query } } },
                  { classGroup: { org: { name: { contains: input.query } } } },
                ],
              }
            : {}),
        },
        ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
        orderBy: { id: "asc" },
        take: input.take,
        include: {
          user: { select: { id: true, name: true, email: true, platformRole: true } },
          classGroup: { include: { org: { select: { id: true, name: true } } } },
        },
      });

      return memberships.map((membership) => ({
        userId: membership.user.id,
        name: membership.user.name,
        email: membership.user.email,
        platformRole: membership.user.platformRole,
        membershipId: membership.id,
        role: membership.role as ClassRole,
        status: membership.status,
        schoolId: membership.classGroup.org.id,
        schoolName: membership.classGroup.org.name,
        classId: membership.classGroup.id,
        className: membership.classGroup.name,
      }));
    },
  };
}
