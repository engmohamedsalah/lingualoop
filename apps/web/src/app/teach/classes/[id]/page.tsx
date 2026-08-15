import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { GlassCard } from "@lingualoop/ui";
import { ClassManagement } from "@/features/classes/class-management";
import { requireTeachingContext } from "@/lib/auth";

function displayDate(value: Date): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(value);
}

export default async function TeacherClassDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireTeachingContext();
  const { id } = await params;
  if (id !== user.classGroupId) notFound();

  const classGroup = await prisma.classGroup.findFirst({
    where: {
      id,
      orgId: user.orgId,
      memberships: {
        some: { id: user.membershipId, userId: user.id, status: "active", role: "teacher" },
      },
    },
    include: {
      org: { select: { name: true } },
      primaryInstructor: { select: { name: true } },
      joinRequests: {
        where: { status: "pending" },
        orderBy: { requestedAt: "asc" },
        include: { learner: { select: { name: true, email: true } } },
      },
      _count: {
        select: { memberships: { where: { role: "learner", status: "active" } } },
      },
      classInvites: { orderBy: { createdAt: "desc" }, take: 25 },
      joinCodes: { where: { revokedAt: null }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!classGroup) notFound();
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <header>
          <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">{classGroup.org.name}</p>
          <h1 className="mt-2 text-headline-md">{classGroup.name}</h1>
          <p className="mt-2 text-body-sm text-on-surface-variant">
            {classGroup.termLabel ?? "Current term"} · Primary teacher: {classGroup.primaryInstructor?.name ?? "Teaching team"}
          </p>
        </header>
        <div className="flex flex-wrap gap-3">
          <Link href="/teach/students" className="rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary">Search students</Link>
          <Link href="/teach/classes" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">All classes</Link>
        </div>
      </div>

      <GlassCard className="grid gap-4 p-6 sm:grid-cols-3">
        <div><p className="text-label-caps text-on-surface-variant">Active students</p><p className="text-headline-md">{classGroup._count.memberships}</p></div>
        <div><p className="text-label-caps text-on-surface-variant">Pending requests</p><p className="text-headline-md">{classGroup.joinRequests.length}</p></div>
        <div><p className="text-label-caps text-on-surface-variant">Active code</p><p className="mt-2 font-mono font-semibold">{classGroup.joinCodes[0]?.codeHint ?? "None"}</p></div>
      </GlassCard>

      <ClassManagement
        classGroupId={classGroup.id}
        currentCodeHint={classGroup.joinCodes[0]?.codeHint ?? null}
        requests={classGroup.joinRequests.map((request) => ({
          id: request.id,
          learnerName: request.learner.name,
          learnerEmail: request.learner.email,
          message: request.message,
          requestedAt: displayDate(request.requestedAt),
        }))}
        invites={classGroup.classInvites.map((invite) => ({
          id: invite.id,
          email: invite.email,
          createdAt: displayDate(invite.createdAt),
          expiresAt: displayDate(invite.expiresAt),
          status: invite.revokedAt
            ? "revoked"
            : invite.acceptedById || invite.useCount >= invite.maxUses
              ? "accepted"
              : invite.expiresAt <= now
                ? "expired"
                : "active",
        }))}
      />
    </div>
  );
}
