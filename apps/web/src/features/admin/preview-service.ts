import type { PrismaClient } from "@lingualoop/db";

interface PreviewMembershipRecord {
  membershipId: string;
  role: string;
  status: string;
  userId?: string;
  userName?: string;
  schoolId?: string;
  schoolName?: string;
  classId?: string;
  className?: string;
  studentCount?: number;
  teacherCount?: number;
  lessonCount?: number;
  assignmentCount?: number;
}

export interface AdminPreviewRepository {
  findMembership(input: { membershipId: string }): Promise<PreviewMembershipRecord | null>;
  appendAudit(input: { orgId: string; actorId: string; action: string; entityType: string; entityId: string; metadataJson: string; createdAt: Date }): Promise<void>;
}

export interface AdminPreviewView {
  kind: "teacher" | "student";
  membershipId: string;
  userId: string;
  userName: string;
  schoolId: string;
  schoolName: string;
  classId: string;
  className: string;
  metrics: Array<{ label: string; value: number | string }>;
}

export async function getAdminPreview(
  repository: AdminPreviewRepository,
  input: { membershipId: string; actorId: string; now: Date },
): Promise<{ ok: true; preview: AdminPreviewView } | { ok: false; code: "not_found" | "unsupported_role" }> {
  const membership = await repository.findMembership({ membershipId: input.membershipId });
  if (!membership || membership.status !== "active") return { ok: false, code: "not_found" };
  if (membership.role !== "teacher" && membership.role !== "learner") return { ok: false, code: "unsupported_role" };
  if (!membership.userId || !membership.userName || !membership.schoolId || !membership.schoolName || !membership.classId || !membership.className) {
    return { ok: false, code: "not_found" };
  }

  const kind = membership.role === "teacher" ? "teacher" : "student";
  const preview: AdminPreviewView = {
    kind,
    membershipId: membership.membershipId,
    userId: membership.userId,
    userName: membership.userName,
    schoolId: membership.schoolId,
    schoolName: membership.schoolName,
    classId: membership.classId,
    className: membership.className,
    metrics: kind === "teacher"
      ? [
          { label: "Students", value: membership.studentCount ?? 0 },
          { label: "Teaching team", value: membership.teacherCount ?? 0 },
          { label: "Lessons", value: membership.lessonCount ?? 0 },
          { label: "Assignments", value: membership.assignmentCount ?? 0 },
        ]
      : [
          { label: "Teachers", value: membership.teacherCount ?? 0 },
          { label: "Classmates", value: Math.max(0, (membership.studentCount ?? 1) - 1) },
          { label: "Available lessons", value: membership.lessonCount ?? 0 },
          { label: "Assigned learning", value: membership.assignmentCount ?? 0 },
        ],
  };
  await repository.appendAudit({
    orgId: membership.schoolId,
    actorId: input.actorId,
    action: "admin.preview_opened",
    entityType: "membership",
    entityId: membership.membershipId,
    metadataJson: JSON.stringify({ role: membership.role, userId: membership.userId, classId: membership.classId }),
    createdAt: input.now,
  });
  return { ok: true, preview };
}

export function createPrismaAdminPreviewRepository(prisma: PrismaClient): AdminPreviewRepository {
  return {
    async findMembership(input) {
      const membership = await prisma.membership.findUnique({
        where: { id: input.membershipId },
        include: {
          user: { select: { id: true, name: true } },
          classGroup: {
            include: {
              org: { select: { id: true, name: true } },
              memberships: { where: { status: "active", role: { in: ["teacher", "learner"] } }, select: { role: true } },
              _count: { select: { lessons: true, assignments: true, testAssignments: true } },
            },
          },
        },
      });
      if (!membership) return null;
      return {
        membershipId: membership.id,
        role: membership.role,
        status: membership.status,
        userId: membership.user.id,
        userName: membership.user.name,
        schoolId: membership.classGroup.org.id,
        schoolName: membership.classGroup.org.name,
        classId: membership.classGroup.id,
        className: membership.classGroup.name,
        studentCount: membership.classGroup.memberships.filter((item) => item.role === "learner").length,
        teacherCount: membership.classGroup.memberships.filter((item) => item.role === "teacher").length,
        lessonCount: membership.classGroup._count.lessons,
        assignmentCount: membership.classGroup._count.assignments + membership.classGroup._count.testAssignments,
      };
    },
    async appendAudit(input) {
      await prisma.auditEvent.create({ data: input });
    },
  };
}
