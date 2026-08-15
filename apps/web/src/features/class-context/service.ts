import type { ClassMembershipSummary, Role } from "@lingualoop/types";

interface ClassMembershipRecord {
  id: string;
  userId: string;
  role: string;
  status: string;
  classGroupId: string;
  classGroup: {
    id: string;
    name: string;
    org: { id: string; name: string };
  };
}

export interface ClassMembershipDb {
  membership: {
    findMany(args: {
      where: { userId: string; status: "active" };
      include: { classGroup: { include: { org: true } } };
      orderBy: Array<{ classGroup: { org: { name: "asc" } } } | { classGroup: { name: "asc" } }>;
    }): Promise<ClassMembershipRecord[]>;
    findFirst(args: {
      where: { id: string; userId: string; status: "active" };
      include: { classGroup: { include: { org: true } } };
    }): Promise<ClassMembershipRecord | null>;
  };
}

export type SelectClassMembershipResult =
  | { ok: true; membership: ClassMembershipSummary }
  | { ok: false; code: "membership_unavailable" };

function isRole(value: string): value is Role {
  return value === "learner" || value === "teacher";
}

function toClassMembershipSummary(record: ClassMembershipRecord): ClassMembershipSummary | null {
  if (record.status !== "active" || !isRole(record.role)) return null;
  return {
    membershipId: record.id,
    organizationId: record.classGroup.org.id,
    organizationName: record.classGroup.org.name,
    classGroupId: record.classGroupId,
    className: record.classGroup.name,
    role: record.role,
    status: "active",
  };
}

export async function listClassMemberships(
  db: ClassMembershipDb,
  userId: string,
): Promise<ClassMembershipSummary[]> {
  const records = await db.membership.findMany({
    where: { userId, status: "active" },
    include: { classGroup: { include: { org: true } } },
    orderBy: [{ classGroup: { org: { name: "asc" } } }, { classGroup: { name: "asc" } }],
  });

  return records.flatMap((record) => {
    if (record.userId !== userId) return [];
    const membership = toClassMembershipSummary(record);
    return membership ? [membership] : [];
  });
}

export async function selectClassMembership(
  db: ClassMembershipDb,
  input: { userId: string; membershipId: string },
): Promise<SelectClassMembershipResult> {
  const record = await db.membership.findFirst({
    where: { id: input.membershipId, userId: input.userId, status: "active" },
    include: { classGroup: { include: { org: true } } },
  });
  if (!record || record.userId !== input.userId) return { ok: false, code: "membership_unavailable" };

  const membership = toClassMembershipSummary(record);
  return membership ? { ok: true, membership } : { ok: false, code: "membership_unavailable" };
}

export function roleDestination(role: Role): "/app" | "/teach" {
  return role === "teacher" ? "/teach" : "/app";
}

export { sessionDestination } from "@/lib/platform-access";
