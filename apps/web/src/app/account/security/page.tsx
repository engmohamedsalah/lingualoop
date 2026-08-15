import { cookies } from "next/headers";
import Link from "next/link";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireUser } from "@/lib/auth";
import { COOKIE_NAME } from "@/lib/session-token";
import { hashOpaqueToken } from "@/lib/auth/session-service";
import { changePasswordAction, revokeOwnSessionAction } from "@/features/account/actions";

export default async function AccountSecurityPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await requireUser();
  const [sessions, params, store] = await Promise.all([
    prisma.authSession.findMany({ where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } }),
    searchParams,
    cookies(),
  ]);
  const token = store.get(COOKIE_NAME)?.value;
  const currentHash = token && /^[a-f0-9]{64}$/.test(token) ? hashOpaqueToken(token) : null;
  return <div className="flex flex-col gap-6"><header><Link href="/account" className="text-body-sm font-semibold text-primary">← Account</Link><h1 className="mt-2 text-headline-md">Security & sessions</h1></header>{params.status ? <p role="status" className="rounded-xl bg-surface-container p-3 text-body-sm">{params.status.replaceAll("_", " ")}</p> : null}<GlassCard className="p-6"><h2 className="text-title-sm">Change password</h2><form action={changePasswordAction} className="mt-4 grid gap-4 sm:grid-cols-2"><div><Label htmlFor="current-password">Current password</Label><Input id="current-password" name="currentPassword" type="password" required /></div><div><Label htmlFor="new-password">New password</Label><Input id="new-password" name="newPassword" type="password" minLength={10} required /></div><Button type="submit" className="sm:col-span-2 sm:justify-self-start">Change password</Button></form></GlassCard><GlassCard className="p-6"><h2 className="text-title-sm">Signed-in devices</h2><ul className="mt-4 divide-y divide-outline-variant/30">{sessions.map((session) => { const current = session.tokenHash === currentHash; return <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><strong>{session.userAgent || "Unknown browser"}{current ? " (this device)" : ""}</strong><p className="text-body-sm text-on-surface-variant">Last seen {session.lastSeenAt.toLocaleString()} · expires {session.expiresAt.toLocaleDateString()}</p></div>{!current ? <form action={revokeOwnSessionAction}><input type="hidden" name="sessionId" value={session.id} /><Button type="submit" variant="danger">Revoke</Button></form> : null}</li>; })}</ul></GlassCard></div>;
}
