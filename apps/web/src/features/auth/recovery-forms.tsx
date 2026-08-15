"use client";

import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { useState, useTransition } from "react";
import { requestPasswordResetAction, resendVerificationAction } from "./recovery-actions";

export function ForgotPasswordForm() {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return <GlassCard className="w-full max-w-md p-8"><h1 className="text-headline-md">Reset your password</h1><p className="mt-2 text-body-sm text-on-surface-variant">Enter your email. The response is intentionally the same whether or not an account exists.</p><form className="mt-6 flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); startTransition(async () => setMessage((await requestPasswordResetAction(data)).message)); }}><div><Label htmlFor="recovery-email">Email</Label><Input id="recovery-email" name="email" type="email" required /></div><Button type="submit" disabled={pending}>{pending ? "Requesting…" : "Request reset link"}</Button>{message ? <p role="status" className="text-body-sm text-primary">{message}</p> : null}</form></GlassCard>;
}

export function ResendVerificationButton() {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return <div><Button type="button" disabled={pending} onClick={() => startTransition(async () => setMessage((await resendVerificationAction()).message))}>{pending ? "Queuing…" : "Send a new verification link"}</Button>{message ? <p role="status" className="mt-3 text-body-sm text-primary">{message}</p> : null}</div>;
}
