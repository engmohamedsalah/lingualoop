import type { Role } from "@lingualoop/types";

export interface MembershipCandidate {
  id: string;
  role: string;
  status: string;
  classGroupId: string;
  orgId: string;
}

export interface MembershipAccess extends Omit<MembershipCandidate, "role"> {
  role: Role;
}

export type TeachingScopeResult =
  | { ok: false; code: "forbidden" }
  | {
      ok: true;
      membershipId: string;
      classGroupId: string;
      orgId: string;
      role: "teacher";
    };

const ROLE_PRIORITY: Record<Role, number> = {
  teacher: 0,
  learner: 1,
};

function isRole(value: string): value is Role {
  return value === "teacher" || value === "learner";
}

export function selectMembership(
  memberships: readonly MembershipCandidate[],
  allowedRoles: readonly Role[],
): MembershipAccess | null {
  const allowed = new Set(allowedRoles);
  const eligible = memberships.filter(
    (membership): membership is MembershipAccess =>
      membership.status === "active" && isRole(membership.role) && allowed.has(membership.role),
  );

  eligible.sort(
    (left, right) => ROLE_PRIORITY[left.role] - ROLE_PRIORITY[right.role] || left.id.localeCompare(right.id),
  );
  return eligible[0] ?? null;
}

export function resolveTeachingScope(memberships: readonly MembershipCandidate[]): TeachingScopeResult {
  const membership = selectMembership(memberships, ["teacher"]);
  if (!membership || membership.role !== "teacher") return { ok: false, code: "forbidden" };

  return {
    ok: true,
    membershipId: membership.id,
    classGroupId: membership.classGroupId,
    orgId: membership.orgId,
    role: membership.role,
  };
}
