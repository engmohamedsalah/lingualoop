import { logoutAction } from "@/features/auth/actions";
import { Button, GlassCard } from "@lingualoop/ui";
import Link from "next/link";

export default function NoAccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <GlassCard className="w-full max-w-lg p-8 text-center">
        <h1 className="text-headline-md text-primary">No class access</h1>
        <p className="mt-3 text-body-sm text-on-surface-variant">
          Your account is signed in, but you do not have access to that class or role. You can request a class or choose another active class.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/join" className="rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop">
            Find a class
          </Link>
          <Link href="/choose-class" className="rounded-xl border border-outline-variant px-4 py-2.5 text-label-caps font-semibold">
            Choose a class
          </Link>
          <form action={logoutAction}>
            <Button type="submit" variant="ghost">Sign out</Button>
          </form>
        </div>
      </GlassCard>
    </main>
  );
}
