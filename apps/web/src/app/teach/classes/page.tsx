import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { Button, GlassCard } from "@lingualoop/ui";
import { CreateClassForm } from "@/features/classes/class-management";
import { switchTeachingClassAction } from "@/features/classes/actions";
import { requireTeachingContext } from "@/lib/auth";

export default async function TeacherClassesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireTeachingContext();
  const { error } = await searchParams;
  const memberships = await prisma.membership.findMany({
    where: {
      userId: user.id,
      status: "active",
      role: "teacher",
      classGroup: { orgId: user.orgId },
    },
    include: {
      classGroup: {
        include: {
          org: { select: { name: true } },
          _count: {
            select: {
              memberships: { where: { role: "learner", status: "active" } },
              joinRequests: { where: { status: "pending" } },
            },
          },
        },
      },
    },
    orderBy: { classGroup: { name: "asc" } },
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Class</p>
        <h1 className="mt-2 text-headline-md">Your teaching classes</h1>
        <p className="mt-2 max-w-2xl text-body-sm text-on-surface-variant">
          Your current class is marked below and also appears in the header. Choose Manage class to review requests and access, or use Change class or role from the account menu.
        </p>
      </header>

      {error ? <p role="alert" className="text-body-sm text-error">That class is no longer available.</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {memberships.map((membership) => {
          const active = membership.id === user.membershipId;
          return (
            <GlassCard key={membership.id} className="flex flex-col gap-4 p-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-label-caps font-semibold uppercase tracking-wider text-tertiary">{membership.classGroup.org.name}</p>
                  {active ? <span className="rounded-full bg-primary-container/20 px-2.5 py-1 text-[11px] font-semibold text-primary">Current class</span> : null}
                </div>
                <h2 className="mt-1 text-title-sm">{membership.classGroup.name}</h2>
                <p className="mt-2 text-body-sm text-on-surface-variant">
                  {membership.classGroup.termLabel ?? "Current term"} · {membership.classGroup._count.memberships} learners · {membership.classGroup._count.joinRequests} pending requests
                </p>
              </div>
              {active ? (
                <Link href={`/teach/classes/${membership.classGroupId}`} className="rounded-xl bg-primary px-4 py-2.5 text-center text-label-caps font-semibold text-on-primary">
                  Manage class
                </Link>
              ) : (
                <form action={switchTeachingClassAction}>
                  <input type="hidden" name="membershipId" value={membership.id} />
                  <input type="hidden" name="classGroupId" value={membership.classGroupId} />
                  <Button type="submit" variant="soft" className="w-full">Switch to this class</Button>
                </form>
              )}
            </GlassCard>
          );
        })}
      </div>
      <CreateClassForm />
    </div>
  );
}
