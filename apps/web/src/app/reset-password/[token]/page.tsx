import Link from "next/link";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { resetPasswordAction } from "@/features/auth/recovery-actions";

export default async function ResetPasswordPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ status?: string }> }) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  return <main className="flex min-h-screen items-center justify-center p-6"><GlassCard className="w-full max-w-md p-8"><h1 className="text-headline-md">Choose a new password</h1>{query.status === "invalid" ? <p className="mt-3 text-body-sm text-error">This link is invalid, expired, or already used. <Link href="/forgot-password" className="font-semibold underline">Request another</Link>.</p> : null}<form action={resetPasswordAction} className="mt-6 flex flex-col gap-4"><input type="hidden" name="token" value={token} /><div><Label htmlFor="new-password">New password</Label><Input id="new-password" name="password" type="password" minLength={10} required /></div><Button type="submit">Reset password</Button></form></GlassCard></main>;
}
