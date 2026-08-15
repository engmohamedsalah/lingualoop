import Link from "next/link";
import { Button, GlassCard } from "@lingualoop/ui";
import type { ClassMembershipSummary, PlatformRole } from "@lingualoop/types";

function actionLabel(role: ClassMembershipSummary["role"]): string {
  return role === "learner" ? "Continue learning" : "Manage class";
}

export function ClassChooser({
  userName,
  platformRole = null,
  memberships,
  error = false,
  action,
}: {
  userName: string;
  platformRole?: PlatformRole | null;
  memberships: ClassMembershipSummary[];
  error?: boolean;
  action?: (formData: FormData) => void | Promise<void>;
}) {
  const schools = memberships.reduce((groups, membership) => {
    const current = groups.get(membership.organizationId) ?? [];
    groups.set(membership.organizationId, [...current, membership]);
    return groups;
  }, new Map<string, ClassMembershipSummary[]>());

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-center gap-6 p-6">
      <header>
        <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Signed in as {userName}</p>
        <h1 className="mt-2 text-headline-md">Choose a class</h1>
        <p className="mt-2 text-body-sm text-on-surface-variant">
          Choose where you want to learn or teach. You can change classes later from your account menu.
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-xl bg-error-container p-3 text-body-sm text-on-error-container">
          That class is no longer available. Choose another class.
        </p>
      ) : null}

      <div className="flex flex-col gap-7">
        {platformRole === "system_admin" ? (
          <GlassCard className="flex flex-col gap-3 border-primary/20 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">System Admin</p>
              <h2 className="mt-1 text-title-sm">System administration</h2>
              <p className="mt-1 text-body-sm text-on-surface-variant">Manage schools, classes, people, access, and system operations.</p>
            </div>
            <Link href="/admin" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop">
              Open System administration
            </Link>
          </GlassCard>
        ) : null}
        {[...schools.values()].map((schoolMemberships) => {
          const school = schoolMemberships[0];
          if (!school) return null;
          return (
            <section key={school.organizationId} aria-labelledby={`school-${school.organizationId}`}>
              <h2 id={`school-${school.organizationId}`} className="mb-3 text-title-sm text-on-surface">
                {school.organizationName}
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {schoolMemberships.map((membership) => (
                  <article key={membership.membershipId}>
                    <GlassCard className="flex h-full flex-col gap-4 p-6">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-tertiary capitalize">
                          {membership.role}
                        </p>
                        <h3 className="mt-1 text-title-sm">{membership.className}</h3>
                      </div>
                      <form action={action} className="mt-auto">
                        <input type="hidden" name="membershipId" value={membership.membershipId} />
                        <Button type="submit" className="w-full whitespace-nowrap">
                          {actionLabel(membership.role)}
                        </Button>
                      </form>
                    </GlassCard>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
