import Link from "next/link";
import { GlassCard, Input, Label, Button } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireUser } from "@/lib/auth";
import { updateAccountProfileAction } from "@/features/account/actions";
import { ResendVerificationButton } from "@/features/auth/recovery-forms";
import { ClassMemberships, type AccountClassMembership } from "@/features/account/class-memberships";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await requireUser();
  const [dbUser, memberships, params] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { name: true, email: true, nativeLanguage: true, emailVerifiedAt: true } }),
    prisma.membership.findMany({
      where: { userId: user.id, status: "active" },
      include: { classGroup: { include: { org: { select: { name: true } } } } },
      orderBy: [{ classGroup: { org: { name: "asc" } } }, { classGroup: { name: "asc" } }],
    }),
    searchParams,
  ]);
  const classMemberships = memberships.flatMap<AccountClassMembership>((membership) => {
    if (membership.role !== "learner" && membership.role !== "teacher") return [];
    return [{
      id: membership.id,
      className: membership.classGroup.name,
      schoolName: membership.classGroup.org.name,
      role: membership.role,
    }];
  });
  return <div className="flex flex-col gap-6"><header><h1 className="text-headline-md">Account</h1><p className="text-body-sm text-on-surface-variant">Your identity, classes, security, and data controls in one place.</p><nav className="mt-3 flex flex-wrap gap-4 text-body-sm font-semibold text-primary"><Link href="/account">Profile</Link><Link href="/account/security">Security & sessions</Link><Link href="/account/data">Your data</Link></nav></header>{params.status === "saved" ? <p role="status" className="rounded-xl bg-tertiary/10 p-3 text-body-sm">Profile saved.</p> : null}<div className="grid gap-6 lg:grid-cols-2"><GlassCard className="p-6"><h2 className="text-title-sm">Profile</h2><form action={updateAccountProfileAction} className="mt-4 flex flex-col gap-4"><div><Label htmlFor="account-name">Name</Label><Input id="account-name" name="name" defaultValue={dbUser.name} required /></div><div><Label htmlFor="account-language">Native language</Label><Input id="account-language" name="nativeLanguage" defaultValue={dbUser.nativeLanguage ?? ""} required /></div><div><Label>Email</Label><p className="rounded-xl bg-surface-container-low p-3 text-body-sm">{dbUser.email} · {dbUser.emailVerifiedAt ? "Verified" : "Not verified"}</p></div>{!dbUser.emailVerifiedAt ? <ResendVerificationButton /> : null}<Button type="submit">Save profile</Button></form></GlassCard><ClassMemberships activeMembershipId={user.membershipId} memberships={classMemberships} /></div></div>;
}
