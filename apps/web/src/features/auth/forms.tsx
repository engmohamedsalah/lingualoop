"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { loginAction, registerAction } from "./actions";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" placeholder="you@example.com" required />
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" placeholder="••••••••" required />
        </div>
        {error && <p className="text-body-sm text-error">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full py-3">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-4 text-center text-body-sm text-on-surface-variant">
        New here? <a href="/register" className="font-semibold text-primary hover:underline">Create an account</a>
      </p>
      <div className="mt-6 rounded-xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
        <p className="font-semibold text-on-surface">Demo accounts (seeded)</p>
        <p>Teacher: nancy@lingualoop.dev · password123</p>
        <p>Student: ahmed@lingualoop.dev · password123</p>
      </div>
    </GlassCard>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [role, setRole] = useState<"learner" | "teacher">("learner");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
        <div>
          <Label>I am a…</Label>
          <div className="grid grid-cols-2 gap-2">
            {(["learner", "teacher"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`rounded-xl border-2 p-3 text-center transition-colors ${
                  role === r ? "border-primary bg-primary-container/10" : "border-outline-variant hover:border-primary"
                }`}
              >
                <span className="block text-body-sm font-semibold capitalize">{r}</span>
                <span className="text-[11px] text-on-surface-variant">{r === "learner" ? "Learn and practice" : "Teach a class"}</span>
              </button>
            ))}
          </div>
          <input type="hidden" name="role" value={role} />
        </div>
        {error && <p className="text-body-sm text-error">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full py-3">
          {pending ? "Creating…" : "Create account"}
        </Button>
      </form>
      <p className="mt-4 text-center text-body-sm text-on-surface-variant">
        Already have an account? <a href="/login" className="font-semibold text-primary hover:underline">Sign in</a>
      </p>
    </GlassCard>
  );
}
