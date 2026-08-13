"use client";

import { useState, useTransition } from "react";
import { Button, GlassCard, Input, Label, Toggle } from "@lingualoop/ui";
import { logoutAction } from "@/features/student/settings-actions";
import { saveTeacherSettingsAction } from "./actions";

interface TeacherSettingsFormProps {
  initial: { name: string; email: string; className: string | null; inviteCode: string | null; defaultLevel: string | null };
  notificationsEnabled: boolean;
}

export function TeacherSettingsForm({ initial, notificationsEnabled: initialNotifs }: TeacherSettingsFormProps) {
  const [name, setName] = useState(initial.name);
  const [notifications, setNotifications] = useState(initialNotifs);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveTeacherSettingsAction(new FormData(e.currentTarget));
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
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
                <span className="material-symbols-outlined text-[16px] text-tertiary">groups</span>
                Invite code: <span className="rounded-md bg-surface-container-high px-2 py-0.5 font-mono font-bold">{initial.inviteCode}</span>
                — students join with this code
              </p>
            </div>
          ) : (
            <p className="rounded-xl bg-surface-container-low px-4 py-3 text-body-sm text-on-surface-variant">
              You're not attached to a class yet — create one from your dashboard to start teaching.
            </p>
          )}
        </GlassCard>

        <GlassCard className="flex flex-col gap-4 p-6">
          <h2 className="text-title-sm">Notifications</h2>
          <div className="flex items-center justify-between py-2">
            <span className="text-body-md">Email me when students submit tests</span>
            <Toggle checked={notifications} onChange={setNotifications} label="Submission notifications" />
          </div>
          <input type="hidden" name="notifications" value={String(notifications)} />
        </GlassCard>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending} className="px-6">
            {pending ? "Saving…" : "Save changes"}
          </Button>
          {saved && <span className="text-body-sm font-semibold text-tertiary">Saved ✓</span>}
          <Button variant="ghost" className="ml-auto" onClick={() => void logoutAction()}>
            <span className="material-symbols-outlined text-[18px]">logout</span> Log out
          </Button>
        </div>
      </form>
    </div>
  );
}
