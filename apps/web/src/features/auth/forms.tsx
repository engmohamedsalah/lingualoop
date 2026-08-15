"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { loginAction, registerAction } from "./actions";
import type { DemoAccount } from "./demo-accounts";

function authHref(path: "/login" | "/register", returnTo?: string): string {
  return returnTo ? `${path}?next=${encodeURIComponent(returnTo)}` : path;
}

export function LoginForm({
  returnTo,
  demoAccounts = [],
}: {
  returnTo?: string;
  demoAccounts?: DemoAccount[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => setHydrated(true), []);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    startTransition(async () => {
      const res = await loginAction(new FormData(form));
      if (!res.ok) setError(res.error);
      else router.push(res.redirect);
    });
  }

  return (
    <GlassCard className="w-full max-w-md p-8">
      <div className="mb-6 text-center">
        <h1 className="text-headline-md text-primary">Welcome back</h1>
        <p className="text-body-sm text-on-surface-variant">Sign in to keep your streak alive.</p>
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" placeholder="you@example.com" required />
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" placeholder="••••••••" required />
          <Link href="/forgot-password" className="mt-2 inline-block text-body-sm font-semibold text-primary hover:underline">Forgot password?</Link>
        </div>
        {error && <p className="text-body-sm text-error">{error}</p>}
        <Button type="submit" disabled={!hydrated || pending} className="w-full py-3">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-4 text-center text-body-sm text-on-surface-variant">
        New here? <Link href={authHref("/register", returnTo)} className="font-semibold text-primary hover:underline">Create an account</Link>
      </p>
      {demoAccounts.length > 0 && (
        <div className="mt-6 rounded-xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
          <p className="font-semibold text-on-surface">Local demo accounts</p>
          {demoAccounts.map((account) => (
            <p key={account.email}>{account.label}: {account.email} · {account.password}</p>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

export function RegisterForm({ returnTo }: { returnTo?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => setHydrated(true), []);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    startTransition(async () => {
      const res = await registerAction(new FormData(form));
      if (!res.ok) setError(res.error);
      else router.push(res.redirect);
    });
  }

  return (
    <GlassCard className="w-full max-w-md p-8">
      <div className="mb-6 text-center">
        <h1 className="text-headline-md text-primary">Create your account</h1>
        <p className="text-body-sm text-on-surface-variant">Free to start — your lessons, your pace.</p>
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
        <div>
          <Label htmlFor="name">Full name</Label>
          <Input id="name" name="name" placeholder="Ahmed Khaled" required />
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" placeholder="you@example.com" required />
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" placeholder="8+ characters" required minLength={8} />
        </div>
        <p className="rounded-xl bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
          Public accounts are created for learners. Teacher accounts are provisioned by an administrator.
        </p>
        {error && <p className="text-body-sm text-error">{error}</p>}
        <Button type="submit" disabled={!hydrated || pending} className="w-full py-3">
          {pending ? "Creating…" : "Create account"}
        </Button>
      </form>
      <p className="mt-4 text-center text-body-sm text-on-surface-variant">
        Already have an account? <Link href={authHref("/login", returnTo)} className="font-semibold text-primary hover:underline">Sign in</Link>
      </p>
    </GlassCard>
  );
}
