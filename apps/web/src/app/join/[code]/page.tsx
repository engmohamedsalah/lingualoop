import Link from "next/link";
import { prisma, resolveClassCodePepper } from "@lingualoop/db";
import { Button, GlassCard, Label, Textarea } from "@lingualoop/ui";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { requestClassJoinAction } from "@/features/classes/actions";
import { createPrismaClassMembershipRepository, previewClassByCode } from "@/features/classes/membership-service";

export default async function ClassPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser();
  const { code } = await params;
  const { error } = await searchParams;
  const result = await previewClassByCode(createPrismaClassMembershipRepository(prisma), {
    learnerId: user.id,
    code,
    pepper: resolveClassCodePepper({ NODE_ENV: env.NODE_ENV, CLASS_CODE_PEPPER: env.CLASS_CODE_PEPPER }),
    now: new Date(),
  });

  if (!result.ok) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <GlassCard className="w-full max-w-lg p-8 text-center">
          <h1 className="text-headline-md">Class unavailable</h1>
          <p className="mt-3 text-body-sm text-on-surface-variant">
            Check the code or ask your teacher for a current invitation.
          </p>
          <Link href="/join" className="mt-6 inline-block font-semibold text-primary hover:underline">
            Try another code
          </Link>
        </GlassCard>
      </main>
    );
  }

  const { preview } = result;
  const pending = preview.requestState === "pending";
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <GlassCard className="w-full max-w-xl p-8">
        <p className="text-label-caps font-semibold uppercase tracking-wider text-tertiary">
          {preview.organizationName}
        </p>
        <h1 className="mt-2 text-headline-md">{preview.className}</h1>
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

        {pending ? (
          <div className="mt-6 rounded-xl bg-surface-container p-4">
            <p className="font-semibold">Request pending</p>
            <p className="mt-1 text-body-sm text-on-surface-variant">
              Your teacher needs to approve the request before you can open this class.
            </p>
            <Link href="/app/class" className="mt-3 inline-block font-semibold text-primary hover:underline">
              View request status
            </Link>
          </div>
        ) : (
          <form action={requestClassJoinAction} className="mt-6 flex flex-col gap-4">
            <input type="hidden" name="code" value={code} />
            <div>
              <Label htmlFor="join-message">Message to your teacher (optional)</Label>
              <Textarea
                id="join-message"
                name="message"
                maxLength={500}
                rows={4}
                placeholder="For example: I attend the Tuesday evening group."
              />
            </div>
            {error ? (
              <p role="alert" className="text-body-sm text-error">
                We could not send this request. Check with your teacher and try again.
              </p>
            ) : null}
            <Button type="submit">Request to join</Button>
            <p className="text-body-sm text-on-surface-variant">
              This sends a request. It does not add you to the class immediately.
            </p>
          </form>
        )}

        <Link href="/join" className="mt-6 inline-block text-body-sm font-semibold text-primary hover:underline">
          Use a different code
        </Link>
      </GlassCard>
    </main>
  );
}
