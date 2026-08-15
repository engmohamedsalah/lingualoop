import { prisma } from "@lingualoop/db";
import { Button, GlassCard, Select } from "@lingualoop/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { changeAdminMembershipAction } from "@/features/admin/actions";
import { requireSystemAdmin } from "@/lib/auth";

export default async function AdminClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSystemAdmin();
  const { id } = await params;
  const classGroup = await prisma.classGroup.findUnique({
    where: { id },
    include: {
      org: { select: { id: true, name: true } },
      primaryInstructor: { select: { id: true, name: true } },
      memberships: {
        where: { role: { in: ["teacher", "learner"] } },
        orderBy: [{ role: "desc" }, { user: { name: "asc" } }],
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
      },
      joinRequests: {
        where: { status: "pending" },
        include: { learner: { select: { id: true, name: true } } },
        orderBy: { requestedAt: "desc" },
      },
      classInvites: {
        where: { revokedAt: null },
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      _count: {
        select: { lessons: true, assignments: true, testAssignments: true },
      },
    },
  });

  if (!classGroup) notFound();

  const teachers = classGroup.memberships.filter(
    (item) => item.role === "teacher",
  );
  const students = classGroup.memberships.filter(
    (item) => item.role === "learner",
  );
  const summary = [
    ["Primary teacher", classGroup.primaryInstructor?.name ?? "Unassigned"],
    ["Teachers", teachers.length],
    ["Students", students.length],
    [
      "Learning content",
      classGroup._count.lessons +
        classGroup._count.assignments +
        classGroup._count.testAssignments,
    ],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link
          href="/admin/classes"
          className="text-sm font-semibold text-primary"
        >
          Back to classes
        </Link>
        <h1 className="mt-2 text-headline-md">{classGroup.name}</h1>
        <p className="text-sm text-on-surface-variant">
          <Link
            href={`/admin/schools/${classGroup.org.id}`}
            className="text-primary hover:underline"
          >
            {classGroup.org.name}
          </Link>{" "}
          / {classGroup.termLabel ?? "No term"} /{" "}
          {classGroup.defaultLevel ?? "No level"}
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summary.map(([label, value]) => (
          <GlassCard key={label} className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              {label}
            </p>
            <p className="mt-1 text-xl font-bold">{value}</p>
          </GlassCard>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-title-sm">Teachers</h2>
        {teachers.length === 0 ? (
          <GlassCard className="p-6 text-error">
            No active teacher is assigned.
          </GlassCard>
        ) : (
          <div className="grid gap-3">
            {teachers.map((membership) => (
              <MembershipCard key={membership.id} membership={membership} />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-title-sm">Student roster</h2>
        <p className="mb-3 text-sm text-on-surface-variant">
          Students are connected to teachers through this class.
        </p>
        {students.length === 0 ? (
          <GlassCard className="p-6">No students in this class.</GlassCard>
        ) : (
          <div className="grid gap-3">
            {students.map((membership) => (
              <MembershipCard key={membership.id} membership={membership} />
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <GlassCard className="p-5">
          <h2 className="text-title-sm">Pending join requests</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {classGroup.joinRequests.length ? (
              classGroup.joinRequests.map((request) => (
                <li key={request.id}>
                  {request.learner.name} /{" "}
                  {request.requestedAt.toLocaleDateString()}
                </li>
              ))
            ) : (
              <li className="text-on-surface-variant">None pending.</li>
            )}
          </ul>
        </GlassCard>
        <GlassCard className="p-5">
          <h2 className="text-title-sm">Active invitations</h2>
          <p className="mt-3 text-sm text-on-surface-variant">
            {classGroup.classInvites.length} invitations available.{" "}
            <Link
              href="/admin/invitations"
              className="font-semibold text-primary"
            >
              Review invitations
            </Link>
          </p>
        </GlassCard>
      </section>
    </div>
  );
}

function MembershipCard({
  membership,
}: {
  membership: {
    id: string;
    role: string;
    status: string;
    user: { id: string; name: string; email: string };
  };
}) {
  return (
    <GlassCard className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div>
        <Link
          href={`/admin/users/${membership.user.id}`}
          className="font-semibold text-primary hover:underline"
        >
          {membership.user.name}
        </Link>
        <p className="text-sm text-on-surface-variant">
          {membership.user.email} /{" "}
          <span className="capitalize">{membership.status}</span>
        </p>
      </div>
      <form
        action={changeAdminMembershipAction}
        className="flex flex-wrap gap-2"
      >
        <input type="hidden" name="membershipId" value={membership.id} />
        <Select
          aria-label={`Class role for ${membership.user.name}`}
          name="role"
          defaultValue={membership.role}
        >
          <option value="teacher">Teacher</option>
          <option value="learner">Student</option>
        </Select>
        <Select
          aria-label={`Access status for ${membership.user.name}`}
          name="status"
          defaultValue={membership.status}
        >
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="removed">Removed</option>
        </Select>
        <Button type="submit" variant="soft">
          Save
        </Button>
      </form>
    </GlassCard>
  );
}
