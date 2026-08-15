"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { logoutAction } from "@/features/student/settings-actions";
import { saveTeacherSettingsAction } from "./actions";
import { Icon } from "@/components/icon";

interface TeacherSettingsFormProps {
  initial: { name: string; email: string; classGroupId: string | null; className: string | null; defaultLevel: string | null };
}

export function TeacherSettingsForm({ initial }: TeacherSettingsFormProps) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await saveTeacherSettingsAction(new FormData(e.currentTarget));
        if (res.ok) {
          setError(null);
          setSaved(true);
          setTimeout(() => setSaved(false), 2500);
        } else {
          setError(res.error ?? "Couldn't save.");
        }
      } catch {
        setError("Couldn't save — try again.");
      }
    });
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header>
        <h1 className="text-headline-md">Account &amp; Settings</h1>
        <p className="text-body-sm text-on-surface-variant">Your teaching profile — learner goals live on the student account.</p>
      </header>

      <form onSubmit={save} className="flex flex-col gap-6">
        <GlassCard className="flex flex-col gap-4 p-6">
          <h2 className="text-title-sm">Profile</h2>
          <div>
            <Label htmlFor="name">Full name</Label>
            <Input id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={initial.email} disabled className="opacity-60" />
          </div>
        </GlassCard>

        <GlassCard className="flex flex-col gap-4 p-6">
          <h2 className="text-title-sm">My class</h2>
          {initial.className ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between rounded-xl bg-surface-container-low px-4 py-3">
                <span className="text-body-sm font-semibold">{initial.className}</span>
                <span className="text-body-sm text-on-surface-variant">{initial.defaultLevel ?? "B1"} default level</span>
              </div>
              <p className="flex items-center gap-2 text-body-sm text-on-surface-variant">
                <Icon name="groups" className="h-4 w-4 text-tertiary" />
                Students can request access with a class code, or you can add and invite them directly.
              </p>
              {initial.classGroupId ? (
                <Link href={`/teach/classes/${initial.classGroupId}`} className="font-semibold text-primary hover:underline">
                  Manage students, requests, and class code
                </Link>
              ) : null}
            </div>
          ) : (
            <p className="rounded-xl bg-surface-container-low px-4 py-3 text-body-sm text-on-surface-variant">
              You&apos;re not attached to a class yet — create one from your dashboard to start teaching.
            </p>
          )}
        </GlassCard>

        <GlassCard className="flex flex-col gap-4 p-6">
          <h2 className="text-title-sm">Notifications</h2>
          <p className="text-body-sm text-on-surface-variant">
            You&apos;ll be notified in-app when students submit tests or complete assignments.
          </p>
        </GlassCard>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending} className="px-6">
            {pending ? "Saving…" : "Save changes"}
          </Button>
          {saved && <span role="status" className="text-body-sm font-semibold text-tertiary">Saved ✓</span>}
          {error && <span role="alert" className="text-body-sm font-semibold text-error">{error}</span>}
          <Button variant="ghost" className="ml-auto" type="button" onClick={() => void logoutAction().then(() => router.push("/login"))}>
            <Icon name="logout" className="h-[18px] w-[18px]" /> Log out
          </Button>
        </div>
      </form>
    </div>
  );
}
