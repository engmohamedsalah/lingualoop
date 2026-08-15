import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";

export interface AccountClassMembership {
  id: string;
  className: string;
  schoolName: string;
  role: "learner" | "teacher" | "admin";
}

export function ClassMemberships({
  activeMembershipId,
  memberships,
}: {
  activeMembershipId: string | null;
  memberships: AccountClassMembership[];
}) {
  return (
    <GlassCard className="p-6">
      <h2 className="text-title-sm">My classes and roles</h2>
      <p className="mt-1 text-body-sm text-on-surface-variant">
        Each class has its own role and information. The current class controls what you see in the app.
      </p>
      {memberships.length === 0 ? (
        <div className="mt-5 rounded-xl bg-surface-container-low p-5">
          <p className="text-body-sm text-on-surface-variant">You do not have class access yet.</p>
          <Link href="/join" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
            Join a class
          </Link>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {memberships.map((membership) => {
            const isCurrent = membership.id === activeMembershipId;
            return (
              <li key={membership.id} className="rounded-xl border border-outline-variant/30 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <strong>{membership.className}</strong>
                    <p className="mt-1 text-body-sm text-on-surface-variant">{membership.schoolName}</p>
                  </div>
                  {isCurrent ? (
                    <span className="rounded-full bg-primary-container/20 px-2.5 py-1 text-[11px] font-semibold text-primary">Current class</span>
                  ) : null}
                </div>
                <p className="mt-3 text-label-caps font-semibold text-on-surface">{roleLabel(membership.role)}</p>
              </li>
            );
          })}
        </ul>
      )}
      {memberships.length > 0 ? (
        <Link
          href="/choose-class"
          className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-surface-container px-4 py-2.5 text-label-caps font-semibold text-primary hover:bg-surface-container-high"
        >
          Change class or role
        </Link>
      ) : null}
    </GlassCard>
  );
}

function roleLabel(role: AccountClassMembership["role"]): string {
  return role === "admin" ? "Administrator" : role === "teacher" ? "Teacher" : "Learner";
}
