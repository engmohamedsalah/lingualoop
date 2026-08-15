"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, GlassCard, Input, Label, Select, Toggle } from "@lingualoop/ui";
import { logoutAction, saveSettingsAction } from "@/features/student/settings-actions";
import { Icon } from "@/components/icon";

interface SettingsFormProps {
  initial: {
    name: string;
    email: string;
    nativeLanguage: string;
    targetExam: string | null;
    targetScore: string | null;
    targetDate: string | null;
    recordingConsent: boolean;
    teacherVisibility: boolean;
    leaderboardVisible: boolean;
  };
}

export function SettingsForm({ initial }: SettingsFormProps) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [recording, setRecording] = useState(initial.recordingConsent);
  const [visible, setVisible] = useState(initial.teacherVisibility);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await saveSettingsAction(new FormData(e.currentTarget));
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
        <p className="text-body-sm text-on-surface-variant">Profile, goals, privacy and data.</p>
      </header>

      <form onSubmit={save} className="flex flex-col gap-6">
        <GlassCard className="flex flex-col gap-4 p-6">
          <h2 className="text-title-sm">Profile</h2>
          <div>
            <Label htmlFor="name">Full name</Label>
            <Input id="name" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={form.email} disabled className="opacity-60" />
          </div>
          <div>
            <Label htmlFor="nativeLanguage">Native language</Label>
            <Input
              id="nativeLanguage"
              name="nativeLanguage"
              value={form.nativeLanguage}
              onChange={(e) => setForm({ ...form, nativeLanguage: e.target.value })}
            />
          </div>
        </GlassCard>

        <GlassCard className="flex flex-col gap-4 p-6">
          <h2 className="text-title-sm">Learning goals</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="targetExam">Target exam</Label>
              <Select
                id="targetExam"
                name="targetExam"
                value={form.targetExam ?? ""}
                onChange={(e) => setForm({ ...form, targetExam: e.target.value })}
              >
                <option value="">—</option>
                <option>IELTS</option>
                <option>TOEFL</option>
                <option>CEFR</option>
                <option>Cambridge</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="targetScore">Target score</Label>
              <Input
                id="targetScore"
                name="targetScore"
                value={form.targetScore ?? ""}
                onChange={(e) => setForm({ ...form, targetScore: e.target.value })}
                placeholder="e.g. 6.5"
              />
            </div>
            <div>
              <Label htmlFor="targetDate">Test date</Label>
              <Input
                id="targetDate"
                name="targetDate"
                type="date"
                value={form.targetDate ?? ""}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
              />
            </div>
          </div>
        </GlassCard>

        <GlassCard className="flex flex-col gap-4 p-6">
          <h2 className="text-title-sm">Privacy &amp; consent</h2>
          <p className="text-body-sm text-on-surface-variant">
            AI grades your writing and speaking. Recordings are processed and shared only with your teacher — never sold.
          </p>
          <div className="flex items-center justify-between py-2">
            <span className="text-body-md">Record my speaking for AI feedback</span>
            <Toggle checked={recording} onChange={setRecording} label="Recording consent" />
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="text-body-md">Show my progress to my teacher</span>
            <Toggle checked={visible} onChange={setVisible} label="Teacher visibility" />
          </div>
          <input type="hidden" name="recordingConsent" value={String(recording)} />
          <input type="hidden" name="teacherVisibility" value={String(visible)} />
          <input type="hidden" name="leaderboardVisible" value="false" />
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
