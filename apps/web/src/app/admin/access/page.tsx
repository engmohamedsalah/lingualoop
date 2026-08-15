import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";

export default async function AdminAccessPage() {
  await requireSystemAdmin();
  const now = new Date();
  const [joinRequests, invitations, suspended, accountRequests, pending] = await Promise.all([
    prisma.classJoinRequest.count({ where: { status: "pending" } }),
    prisma.classInvite.count({ where: { revokedAt: null, expiresAt: { gt: now } } }),
    prisma.membership.count({ where: { status: "suspended" } }),
    prisma.accountDeletionRequest.count({ where: { status: { in: ["requested", "approved"] } } }),
    prisma.classJoinRequest.findMany({ where: { status: "pending" }, orderBy: { requestedAt: "desc" }, take: 50, include: { learner: { select: { id: true, name: true, email: true } }, classGroup: { select: { id: true, name: true, org: { select: { name: true } } } } } }),
  ]);
  const entries = [
    { label: "Pending join requests", count: joinRequests, description: "Students waiting for a teacher to approve class access.", href: "/admin/access#join-requests" },
    { label: "Invitations", count: invitations, description: "Active invitations issued across all classes.", href: "/admin/invitations" },
    { label: "Suspended memberships", count: suspended, description: "Teacher and student access currently suspended.", href: "/admin/users?status=suspended" },
    { label: "Account requests", count: accountRequests, description: "Deletion requests requiring controlled review.", href: "/admin/account-requests" },
  ];
  return <div className="flex flex-col gap-8"><header><p className="text-label-caps font-semibold uppercase tracking-wider text-primary">System administration</p><h1 className="mt-2 text-headline-md">Access</h1><p className="mt-2 text-sm text-on-surface-variant">Review how people enter, leave, and temporarily lose access to classes.</p></header><div className="grid gap-4 sm:grid-cols-2">{entries.map((entry) => <Link key={entry.label} href={entry.href}><GlassCard className="h-full p-5"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{entry.label}</h2><span className="rounded-full bg-primary-container px-3 py-1 text-sm font-bold">{entry.count}</span></div><p className="mt-2 text-sm text-on-surface-variant">{entry.description}</p></GlassCard></Link>)}</div><section id="join-requests" className="scroll-mt-24"><h2 className="mb-3 text-title-sm">Pending join requests</h2>{pending.length === 0 ? <GlassCard className="p-8 text-center">No students are waiting to join.</GlassCard> : <div className="grid gap-3">{pending.map((request) => <GlassCard key={request.id} className="p-5"><Link href={`/admin/users/${request.learner.id}`} className="font-semibold text-primary">{request.learner.name}</Link><p className="text-sm text-on-surface-variant">{request.learner.email} → <Link href={`/admin/classes/${request.classGroup.id}`} className="text-primary">{request.classGroup.name}</Link> · {request.classGroup.org.name}</p><p className="mt-2 text-xs text-on-surface-variant">Teachers approve or reject join requests from their class roster.</p></GlassCard>)}</div>}</section></div>;
}
