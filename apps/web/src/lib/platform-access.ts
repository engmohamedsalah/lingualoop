import type { PlatformRole, Role } from "@lingualoop/types";

export function isPlatformRole(value: unknown): value is PlatformRole {
  return value === "system_admin";
}

export function sessionDestination(user: {
  platformRole: PlatformRole | null;
  role: Role | null;
  membershipCount: number;
}): "/admin" | "/app" | "/teach" | "/choose-class" | "/join" {
  if (user.platformRole === "system_admin") return "/admin";
  if (user.role === "teacher") return "/teach";
  if (user.role === "learner") return "/app";
  return user.membershipCount > 0 ? "/choose-class" : "/join";
}
