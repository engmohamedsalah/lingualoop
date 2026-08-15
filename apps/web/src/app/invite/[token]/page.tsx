import Link from "next/link";
import type { Metadata } from "next";
import { prisma, resolveClassCodePepper } from "@lingualoop/db";
import { Button, GlassCard } from "@lingualoop/ui";
import { acceptClassInviteAction } from "@/features/classes/actions";
import { createPrismaClassInvitationRepository, previewClassInvite } from "@/features/classes/membership-service";
import { getSessionUser } from "@/lib/auth";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ClassInvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ token }, { error }, user] = await Promise.all([params, searchParams, getSessionUser()]);
  const result = await previewClassInvite(createPrismaClassInvitationRepository(prisma), {
    rawToken: token,
    pepper: resolveClassCodePepper({ NODE_ENV: env.NODE_ENV, CLASS_CODE_PEPPER: env.CLASS_CODE_PEPPER }),
    now: new Date(),
  });

  if (!result.ok) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <GlassCard className="w-full max-w-lg p-8 text-center">
          <h1 className="text-headline-md">Invitation unavailable</h1>
          <p className="mt-3 text-body-sm text-on-surface-variant">
            This invitation cannot be used. Ask your teacher for a current invitation.
          </p>
          <Link href="/join" className="mt-6 inline-block font-semibold text-primary hover:underline">
            Join with a class code
          </Link>
        </GlassCard>
      </main>
    );
  }

  const returnTo = `/invite/${encodeURIComponent(token)}`;
  const acceptAction = acceptClassInviteAction.bind(null, token);
  const { preview } = result;

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <GlassCard className="w-full max-w-xl p-8">
        <p className="text-label-caps font-semibold uppercase tracking-wider text-tertiary">
          {preview.organizationName}
        </p>
        <h1 className="mt-2 text-headline-md">Join {preview.className}</h1>
        <dl className="mt-5 grid gap-3 rounded-xl bg-surface-container-low p-4 text-body-sm sm:grid-cols-2">
          <div>
            <dt className="text-on-surface-variant">Primary teacher</dt>
            <dd className="font-semibold">{preview.primaryTeacherName}</dd>
          </div>
          <div>
            <dt className="text-on-surface-variant">Term</dt>
            <dd className="font-semibold">{preview.termLabel ?? "Current term"}</dd>
          </div>
        </dl>

        {error ? (
          <p role="alert" className="mt-5 text-body-sm text-error">
            Sign in with the email address that received this invitation, or ask your teacher for a new link.
          </p>
        ) : null}

        {user ? (
          <form action={acceptAction} className="mt-6">
            <Button type="submit" className="w-full">Accept invitation</Button>
          </form>
        ) : (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href={`/login?next=${encodeURIComponent(returnTo)}`}
              className="flex-1 rounded-xl bg-primary px-4 py-3 text-center text-label-caps font-semibold text-on-primary"
            >
              Sign in to accept
            </Link>
            <Link
              href={`/register?next=${encodeURIComponent(returnTo)}`}
              className="flex-1 rounded-xl bg-surface-container px-4 py-3 text-center text-label-caps font-semibold text-on-surface"
            >
              Create learner account
            </Link>
          </div>
        )}
        <p className="mt-4 text-body-sm text-on-surface-variant">
          Access is limited to the email address your teacher invited.
        </p>
      </GlassCard>
    </main>
  );
}
