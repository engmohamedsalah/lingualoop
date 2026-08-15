import type { PrismaClient } from "@lingualoop/db";

export interface SystemAdminOverview {
  schoolCount: number;
  classCount: number;
  teacherCount: number;
  studentCount: number;
  pendingJoinRequestCount: number;
  pendingAccountRequestCount: number;
  suspendedMembershipCount: number;
  classWithoutTeacherCount: number;
  recentAuditEvents: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: Date;
  }>;
}

export interface SystemOverviewRepository {
  countSchools(): Promise<number>;
  countClasses(): Promise<number>;
  countTeachers(): Promise<number>;
  countStudents(): Promise<number>;
  countPendingJoinRequests(): Promise<number>;
  countPendingAccountRequests(): Promise<number>;
  countSuspendedMemberships(): Promise<number>;
  countClassesWithoutTeacher(): Promise<number>;
  listRecentAuditEvents(): Promise<SystemAdminOverview["recentAuditEvents"]>;
}

export async function getSystemOverview(repository: SystemOverviewRepository): Promise<SystemAdminOverview> {
  const [
    schoolCount,
    classCount,
    teacherCount,
    studentCount,
    pendingJoinRequestCount,
    pendingAccountRequestCount,
    suspendedMembershipCount,
    classWithoutTeacherCount,
    recentAuditEvents,
  ] = await Promise.all([
    repository.countSchools(),
    repository.countClasses(),
    repository.countTeachers(),
    repository.countStudents(),
    repository.countPendingJoinRequests(),
    repository.countPendingAccountRequests(),
    repository.countSuspendedMemberships(),
    repository.countClassesWithoutTeacher(),
    repository.listRecentAuditEvents(),
  ]);

  return {
    schoolCount,
    classCount,
    teacherCount,
    studentCount,
    pendingJoinRequestCount,
    pendingAccountRequestCount,
    suspendedMembershipCount,
    classWithoutTeacherCount,
    recentAuditEvents,
  };
}

export function createPrismaSystemOverviewRepository(prisma: PrismaClient): SystemOverviewRepository {
  return {
    countSchools: () => prisma.organization.count(),
    countClasses: () => prisma.classGroup.count(),
    countTeachers: () => prisma.user.count({ where: { memberships: { some: { role: "teacher", status: "active" } } } }),
    countStudents: () => prisma.user.count({ where: { memberships: { some: { role: "learner", status: "active" } } } }),
    countPendingJoinRequests: () => prisma.classJoinRequest.count({ where: { status: "pending" } }),
    countPendingAccountRequests: () => prisma.accountDeletionRequest.count({ where: { status: { in: ["requested", "approved"] } } }),
    countSuspendedMemberships: () => prisma.membership.count({ where: { status: "suspended" } }),
    countClassesWithoutTeacher: () => prisma.classGroup.count({ where: { memberships: { none: { role: "teacher", status: "active" } } } }),
    listRecentAuditEvents: () => prisma.auditEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, action: true, entityType: true, entityId: true, createdAt: true },
    }),
  };
}
