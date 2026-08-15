import Link from "next/link";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { requireUser } from "@/lib/auth";
import { openClassPreviewAction } from "@/features/classes/actions";

export default async function JoinClassPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser();
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <GlassCard className="w-full max-w-lg p-8">
        <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Welcome, {user.name}</p>
        <h1 className="mt-2 text-headline-md">Find your class</h1>
        <p className="mt-3 text-body-sm text-on-surface-variant">
          Enter the code your teacher shared. You will preview the class before sending a request; joining is not
          automatic.
        </p>

        <form action={openClassPreviewAction} className="mt-6 flex flex-col gap-4">
          <div>
            <Label htmlFor="class-code">Class code</Label>
            <Input id="class-code" name="code" autoComplete="off" placeholder="e.g. MORNING24" required />
          </div>
          {error ? (
            <p role="alert" className="text-body-sm text-error">
              We could not find an available class with that code. Check the code or ask your teacher for a new one.
            </p>
          ) : null}
          <Button type="submit">Preview class</Button>
        </form>

        <div className="mt-6 flex flex-wrap gap-3 text-body-sm">
          <Link href="/app/class" className="font-semibold text-primary hover:underline">
            Check request status
          </Link>
          {user.membershipCount > 0 ? (
            <Link href="/choose-class" className="font-semibold text-primary hover:underline">
              Choose one of my classes
            </Link>
          ) : null}
        </div>
      </GlassCard>
    </main>
  );
}
