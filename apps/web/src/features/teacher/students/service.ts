import { z } from "zod";
import type { PrismaClient } from "@lingualoop/db";
import {
  CEFR_LEVELS,
  type MembershipStatus,
  type RosterPage,
  type RosterQuery,
  type ScopedSessionUser,
  type Skill,
  type StudentDetailView,
} from "@lingualoop/types";

const membershipStatuses = ["invited", "active", "suspended", "removed"] as const;
const skills = ["Reading", "Listening", "Writing", "Speaking"] as const;
const rosterStatusSchema = z.enum(["all", ...membershipStatuses]).catch("all");
const visibilitySchema = z.enum(["all", "visible", "hidden"]).catch("all");
const sortSchema = z.enum(["name", "recent"]).catch("name");
const cursorSchema = z.string().trim().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);

interface RosterMembershipRecord {
  membershipId: string;
  learnerId: string;
  name: string;
  email: string;
  status: string;
  joinedAt: Date | null;
  teacherVisibility: boolean;
  level: string | null;
  lastActiveAt: Date | null;
}

interface StudentRecord extends Omit<RosterMembershipRecord, "level" | "lastActiveAt"> {
  overrides: Array<{ skill: string; level: string; source: string }>;
  snapshots: Array<{ skill: string; level: string; capturedAt: Date }>;
  assignments: Array<{ id: string; title: string; status: string; dueDate: Date | null }>;
  attempts: Array<{
    id: string;
    title: string;
    status: string;
    score: number;
    maxScore: number;
    completedAt: Date | null;
  }>;
  learningItems: Array<{ id: string; label: string; aspect: string; status: string; updatedAt: Date }>;
  notes: Array<{ id: string; body: string; authorName: string; createdAt: Date }>;
  history: Array<{ id: string; kind: string; reason: string; actorName: string; createdAt: Date }>;
}

interface ScopedRosterQuery extends RosterQuery {
  orgId: string;
  classGroupId: string;
}

export function buildRosterMembershipWhere(input: ScopedRosterQuery) {
  return {
    classGroupId: input.classGroupId,
    role: "learner",
    status: input.status === "all" ? { in: ["invited", "active", "suspended"] } : input.status,
    classGroup: { orgId: input.orgId },
    user: {
      ...(input.visibility === "visible" ? { teacherVisibility: true } : {}),
      ...(input.visibility === "hidden" ? { teacherVisibility: false } : {}),
      ...(input.search
        ? { OR: [{ name: { contains: input.search } }, { email: { contains: input.search } }] }
        : {}),
    },
  } as const;
}

export interface TeacherStudentsRepository {
  listMemberships(input: ScopedRosterQuery): Promise<{ records: RosterMembershipRecord[]; nextCursor: string | null }>;
  findStudent(input: { orgId: string; classGroupId: string; learnerId: string }): Promise<StudentRecord | null>;
  createNote(input: {
    orgId: string;
    classGroupId: string;
    learnerId: string;
    authorId: string;
    body: string;
    createdAt: Date;
  }): Promise<{ id: string }>;
  upsertLevel(input: { learnerId: string; setById: string; skill: Skill; level: string; createdAt: Date }): Promise<void>;
  deleteLevel(input: { learnerId: string; skill: Skill }): Promise<boolean>;
  transitionMembership(input: {
    membershipId: string;
    expectedStatus: MembershipStatus;
    nextStatus: MembershipStatus;
    actorId: string;
    reason: string;
    createdAt: Date;
  }): Promise<boolean>;
}

export function normalizeRosterQuery(input: Record<string, unknown>): RosterQuery {
  const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
  const pageSizeNumber = typeof input.pageSize === "string" || typeof input.pageSize === "number"
    ? Number(input.pageSize)
    : 25;
  const pageSize = Number.isFinite(pageSizeNumber) ? Math.min(50, Math.max(10, Math.trunc(pageSizeNumber))) : 25;
  const cursorResult = cursorSchema.safeParse(input.cursor);
  return {
    search,
    status: rosterStatusSchema.parse(input.status),
    visibility: visibilitySchema.parse(input.visibility),
    sort: sortSchema.parse(input.sort),
    cursor: cursorResult.success ? cursorResult.data : null,
    pageSize,
  };
}

export async function listRoster(
  repository: TeacherStudentsRepository,
  actor: ScopedSessionUser,
  rawQuery: Record<string, unknown>,
): Promise<RosterPage> {
  const query = normalizeRosterQuery(rawQuery);
  const result = await repository.listMemberships({
    ...query,
    orgId: actor.orgId,
    classGroupId: actor.classGroupId,
  });

  const rows = result.records.flatMap((record) => {
    if (!isMembershipStatus(record.status)) return [];
    return [{
      membershipId: record.membershipId,
      learnerId: record.learnerId,
      name: record.name,
      email: record.email,
      membershipStatus: record.status,
      joinedAt: record.joinedAt?.toISOString() ?? null,
      progressVisible: record.teacherVisibility,
      summary: record.teacherVisibility
        ? {
            level: record.level,
            lastActiveAt: record.lastActiveAt?.toISOString() ?? null,
          }
        : null,
    }];
  });
  return { rows, nextCursor: result.nextCursor };
}

export type StudentDetailResult =
  | { ok: true; student: StudentDetailView }
  | { ok: false; code: "student_not_found" };

export async function getStudentDetail(
  repository: TeacherStudentsRepository,
  actor: ScopedSessionUser,
  learnerId: string,
): Promise<StudentDetailResult> {
  const record = await repository.findStudent({
    orgId: actor.orgId,
    classGroupId: actor.classGroupId,
    learnerId,
  });
  if (!record || !isMembershipStatus(record.status)) return { ok: false, code: "student_not_found" };

  return {
    ok: true,
    student: {
      membershipId: record.membershipId,
      learnerId: record.learnerId,
      name: record.name,
      email: record.email,
      membershipStatus: record.status,
      joinedAt: record.joinedAt?.toISOString() ?? null,
      progressVisible: record.teacherVisibility,
      evidence: record.teacherVisibility
        ? {
            overrides: record.overrides,
            snapshots: record.snapshots.map((snapshot) => ({ ...snapshot, capturedAt: snapshot.capturedAt.toISOString() })),
            assignments: record.assignments.map((assignment) => ({ ...assignment, dueDate: assignment.dueDate?.toISOString() ?? null })),
            attempts: record.attempts.map((attempt) => ({ ...attempt, completedAt: attempt.completedAt?.toISOString() ?? null })),
            learningItems: record.learningItems.map((item) => ({ ...item, updatedAt: item.updatedAt.toISOString() })),
          }
        : null,
      notes: record.notes.map((note) => ({ ...note, createdAt: note.createdAt.toISOString() })),
      history: record.history.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
    },
  };
}

type MutationResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | "student_not_found"
        | "invalid_note"
        | "invalid_level"
        | "progress_hidden"
        | "invalid_transition"
        | "reason_required"
        | "state_changed";
    };

export async function addTeacherNote(
  repository: TeacherStudentsRepository,
  actor: ScopedSessionUser,
  learnerId: string,
  body: string,
  now = new Date(),
): Promise<MutationResult> {
  const cleanBody = body.trim();
  if (!cleanBody || cleanBody.length > 2_000) return { ok: false, code: "invalid_note" };
  const student = await scopedCurrentStudent(repository, actor, learnerId);
  if (!student) return { ok: false, code: "student_not_found" };
  await repository.createNote({
    orgId: actor.orgId,
    classGroupId: actor.classGroupId,
    learnerId,
    authorId: actor.id,
    body: cleanBody,
    createdAt: now,
  });
  return { ok: true };
}

export async function setLearnerLevel(
  repository: TeacherStudentsRepository,
  actor: ScopedSessionUser,
  learnerId: string,
  skill: string,
  level: string,
  now = new Date(),
): Promise<MutationResult> {
  if (!isSkill(skill) || !(CEFR_LEVELS as readonly string[]).includes(level)) return { ok: false, code: "invalid_level" };
  const student = await scopedCurrentStudent(repository, actor, learnerId);
  if (!student) return { ok: false, code: "student_not_found" };
  if (!student.teacherVisibility) return { ok: false, code: "progress_hidden" };
  await repository.upsertLevel({ learnerId, setById: actor.id, skill, level, createdAt: now });
  return { ok: true };
}

export async function resetLearnerLevel(
  repository: TeacherStudentsRepository,
  actor: ScopedSessionUser,
  learnerId: string,
  skill: string,
): Promise<MutationResult> {
  if (!isSkill(skill)) return { ok: false, code: "invalid_level" };
  const student = await scopedCurrentStudent(repository, actor, learnerId);
  if (!student) return { ok: false, code: "student_not_found" };
  if (!student.teacherVisibility) return { ok: false, code: "progress_hidden" };
  await repository.deleteLevel({ learnerId, skill });
  return { ok: true };
}

const allowedTransitions: Record<MembershipStatus, readonly MembershipStatus[]> = {
  invited: ["active", "removed"],
  active: ["suspended", "removed"],
  suspended: ["active", "removed"],
  removed: [],
};

export async function changeMembershipStatus(
  repository: TeacherStudentsRepository,
  actor: ScopedSessionUser,
  learnerId: string,
  nextStatus: string,
  reason: string,
  now = new Date(),
): Promise<MutationResult> {
  if (!isMembershipStatus(nextStatus)) return { ok: false, code: "invalid_transition" };
  const cleanReason = reason.trim();
  if (nextStatus === "removed" && !cleanReason) return { ok: false, code: "reason_required" };
  const student = await scopedStudent(repository, actor, learnerId);
  if (!student || !isMembershipStatus(student.status)) return { ok: false, code: "student_not_found" };
  if (!allowedTransitions[student.status].includes(nextStatus)) return { ok: false, code: "invalid_transition" };
  const changed = await repository.transitionMembership({
    membershipId: student.membershipId,
    expectedStatus: student.status,
    nextStatus,
    actorId: actor.id,
    reason: cleanReason,
    createdAt: now,
  });
  return changed ? { ok: true } : { ok: false, code: "state_changed" };
}

async function scopedStudent(
  repository: TeacherStudentsRepository,
  actor: ScopedSessionUser,
  learnerId: string,
): Promise<StudentRecord | null> {
  return repository.findStudent({ orgId: actor.orgId, classGroupId: actor.classGroupId, learnerId });
}

async function scopedCurrentStudent(
  repository: TeacherStudentsRepository,
  actor: ScopedSessionUser,
  learnerId: string,
): Promise<StudentRecord | null> {
  const student = await scopedStudent(repository, actor, learnerId);
  return student?.status === "removed" ? null : student;
}

function isMembershipStatus(value: string): value is MembershipStatus {
  return (membershipStatuses as readonly string[]).includes(value);
}

function isSkill(value: string): value is Skill {
  return (skills as readonly string[]).includes(value);
}

function learningItemLabel(fields: string, aspect: string): string {
  try {
    const parsed: unknown = JSON.parse(fields);
    const label = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>).f1 : null;
    if (typeof label === "string") {
      return label;
    }
  } catch {
    // Invalid legacy item fields fall back to their aspect label.
  }
  return aspect;
}

export function createPrismaTeacherStudentsRepository(prisma: PrismaClient): TeacherStudentsRepository {
  return {
    async listMemberships(input) {
      const where = buildRosterMembershipWhere(input);
      const memberships = await prisma.membership.findMany({
        where,
        cursor: input.cursor ? { id: input.cursor } : undefined,
        skip: input.cursor ? 1 : undefined,
        take: input.pageSize + 1,
        orderBy: input.sort === "recent"
          ? [{ joinedAt: "desc" }, { id: "asc" }]
          : [{ user: { name: "asc" } }, { id: "asc" }],
        include: {
          user: {
            include: {
              cefrOverrides: { orderBy: { createdAt: "desc" }, take: 1 },
              testAttempts: { orderBy: { startedAt: "desc" }, take: 1, select: { completedAt: true, startedAt: true } },
              learningItems: { orderBy: { updatedAt: "desc" }, take: 1, select: { updatedAt: true } },
            },
          },
        },
      });
      const page = memberships.slice(0, input.pageSize);
      return {
        records: page.map((membership) => {
          const attempt = membership.user.testAttempts[0];
          const item = membership.user.learningItems[0];
          const lastActiveAt = [attempt?.completedAt, attempt?.startedAt, item?.updatedAt]
            .filter((value): value is Date => Boolean(value))
            .sort((left, right) => right.getTime() - left.getTime())[0] ?? null;
          return {
            membershipId: membership.id,
            learnerId: membership.userId,
            name: membership.user.name,
            email: membership.user.email,
            status: membership.status,
            joinedAt: membership.joinedAt,
            teacherVisibility: membership.user.teacherVisibility,
            level: membership.user.cefrOverrides[0]?.level ?? null,
            lastActiveAt,
          };
        }),
        nextCursor: memberships.length > input.pageSize ? page.at(-1)?.id ?? null : null,
      };
    },
    async findStudent(input) {
      const membership = await prisma.membership.findFirst({
        where: {
          classGroupId: input.classGroupId,
          userId: input.learnerId,
          role: "learner",
          classGroup: { orgId: input.orgId },
        },
        include: {
          user: {
            include: {
              cefrOverrides: { orderBy: { createdAt: "desc" } },
              progressSnapshots: { orderBy: { capturedAt: "desc" }, take: 12 },
              assignments: {
                where: { classGroupId: input.classGroupId },
                orderBy: { assignedAt: "desc" },
                take: 10,
                include: { lesson: { select: { title: true } } },
              },
              testAttempts: {
                where: { assignment: { classGroupId: input.classGroupId } },
                orderBy: { startedAt: "desc" },
                take: 10,
                include: { test: { select: { title: true } } },
              },
              learningItems: { orderBy: { updatedAt: "desc" }, take: 10 },
              teacherNotesReceived: {
                where: { orgId: input.orgId, classGroupId: input.classGroupId },
                orderBy: { createdAt: "desc" },
                include: { author: { select: { name: true } } },
              },
            },
          },
          events: { orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } },
        },
      });
      if (!membership) return null;
      return {
        membershipId: membership.id,
        learnerId: membership.userId,
        name: membership.user.name,
        email: membership.user.email,
        status: membership.status,
        joinedAt: membership.joinedAt,
        teacherVisibility: membership.user.teacherVisibility,
        overrides: membership.user.cefrOverrides.map(({ skill, level, source }) => ({ skill, level, source })),
        snapshots: membership.user.progressSnapshots.map(({ skill, level, capturedAt }) => ({ skill, level, capturedAt })),
        assignments: membership.user.assignments.map((assignment) => ({
          id: assignment.id,
          title: assignment.lesson.title,
          status: assignment.status,
          dueDate: assignment.dueDate,
        })),
        attempts: membership.user.testAttempts.map((attempt) => ({
          id: attempt.id,
          title: attempt.test.title,
          status: attempt.status,
          score: attempt.score,
          maxScore: attempt.maxScore,
          completedAt: attempt.completedAt,
        })),
        learningItems: membership.user.learningItems.map((item) => ({
          id: item.id,
          label: learningItemLabel(item.fields, item.aspect),
          aspect: item.aspect,
          status: item.status,
          updatedAt: item.updatedAt,
        })),
        notes: membership.user.teacherNotesReceived.map((note) => ({
          id: note.id,
          body: note.body,
          authorName: note.author.name,
          createdAt: note.createdAt,
        })),
        history: membership.events.map((event) => ({
          id: event.id,
          kind: event.kind,
          reason: event.reason,
          actorName: event.actor.name,
          createdAt: event.createdAt,
        })),
      };
    },
    createNote(input) {
      return prisma.teacherNote.create({ data: input, select: { id: true } });
    },
    async upsertLevel(input) {
      await prisma.cefrOverride.upsert({
        where: { userId_skill: { userId: input.learnerId, skill: input.skill } },
        create: {
          userId: input.learnerId,
          skill: input.skill,
          level: input.level,
          source: "teacher",
          setById: input.setById,
          createdAt: input.createdAt,
        },
        update: { level: input.level, source: "teacher", setById: input.setById, createdAt: input.createdAt },
      });
    },
    async deleteLevel(input) {
      const result = await prisma.cefrOverride.deleteMany({
        where: { userId: input.learnerId, skill: input.skill, source: "teacher" },
      });
      return result.count > 0;
    },
    transitionMembership(input) {
      return prisma.$transaction(async (transaction) => {
        const updated = await transaction.membership.updateMany({
          where: { id: input.membershipId, role: "learner", status: input.expectedStatus },
          data: { status: input.nextStatus },
        });
        if (updated.count !== 1) return false;
        await transaction.membershipEvent.create({
          data: {
            membershipId: input.membershipId,
            actorId: input.actorId,
            kind: `membership_${input.nextStatus}`,
            reason: input.reason,
            createdAt: input.createdAt,
          },
        });
        return true;
      });
    },
  };
}
