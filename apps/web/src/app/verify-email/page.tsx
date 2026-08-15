import Link from "next/link";
import { Button, GlassCard } from "@lingualoop/ui";
import { getSessionUser } from "@/lib/auth";
import { ResendVerificationButton } from "@/features/auth/recovery-forms";
import { verifyEmailAction } from "@/features/auth/recovery-actions";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string; status?: string }> }) {
  const [params, user] = await Promise.all([searchParams, getSessionUser()]);
  return <main className="flex min-h-screen items-center justify-center p-6"><GlassCard className="w-full max-w-lg p-8 text-center"><h1 className="text-headline-md">Verify your email</h1>{params.status === "verified" ? <><p className="mt-3 text-primary">Your email is verified.</p><Link href={user ? "/app" : "/login"} className="mt-4 inline-block font-semibold text-primary hover:underline">Continue →</Link></> : params.status === "invalid" ? <p className="mt-3 text-error">This verification link is invalid, expired, or already used.</p> : params.token ? <form action={verifyEmailAction} className="mt-6"><input type="hidden" name="token" value={params.token} /><Button type="submit">Confirm email</Button></form> : <p className="mt-3 text-body-sm text-on-surface-variant">Use the one-time link sent to your email.</p>}{user && params.status !== "verified" ? <div className="mt-6"><ResendVerificationButton /></div> : null}</GlassCard></main>;
}
