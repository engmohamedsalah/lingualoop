import Link from "next/link";
import { Button, GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireSystemAdmin } from "@/lib/auth";
import { revokeAdminInviteAction } from "@/features/admin/actions";

export default async function AdminInvitationsPage() {
  await requireSystemAdmin();
  const invites = await prisma.classInvite.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { classGroup: { select: { id: true, name: true, org: { select: { name: true } } } }, createdBy: { select: { name: true } } } });
  const now = new Date();
  return <div className="flex flex-col gap-6"><header><Link href="/admin/access" className="text-sm font-semibold text-primary">← Access</Link><h1 className="mt-2 text-headline-md">Invitations</h1><p className="text-sm text-on-surface-variant">Class invitations across every school.</p></header>{invites.length === 0 ? <GlassCard className="p-8 text-center">No invitations.</GlassCard> : <div className="grid gap-3">{invites.map((invite) => { const state = invite.revokedAt ? "revoked" : invite.useCount >= invite.maxUses ? "used" : invite.expiresAt <= now ? "expired" : "active"; return <GlassCard key={invite.id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div><strong>{invite.email ?? "Shareable invite"}</strong><p className="text-sm text-on-surface-variant"><Link href={`/admin/classes/${invite.classGroup.id}`} className="text-primary hover:underline">{invite.classGroup.name}</Link> · {invite.classGroup.org.name} · {state} · created by {invite.createdBy.name}</p></div>{state === "active" ? <form action={revokeAdminInviteAction}><input type="hidden" name="inviteId" value={invite.id} /><Button type="submit" variant="danger">Revoke</Button></form> : null}</GlassCard>; })}</div>}</div>;
}
