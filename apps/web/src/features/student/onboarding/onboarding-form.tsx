"use client";

import { Button, GlassCard, Input, Label, Select } from "@lingualoop/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveOnboardingAction } from "./actions";

interface InitialOnboardingValues {
  nativeLanguage: string;
  targetExam: string;
  targetScore: string;
  targetDate: string;
  learningMode: string;
  vibe: string;
  timezone: string;
  notificationAssignments: boolean;
  notificationReminders: boolean;
  recordingConsent: boolean;
  teacherVisibility: boolean;
}

export function OnboardingForm({ step, initial }: { step: number; initial: InitialOnboardingValues }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveOnboardingAction(formData);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        router.push(result.nextHref);
        router.refresh();
      } catch {
        setError("We could not save this step. Try again.");
      }
    });
  }

  return (
    <GlassCard className="mx-auto w-full max-w-2xl p-8">
      <div className="mb-6">
        <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Step {step} of 3</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container-high" aria-label={`Onboarding step ${step} of 3`}>
          <div className="h-full bg-primary" style={{ width: `${(step / 3) * 100}%` }} />
        </div>
      </div>
      <form action={submit} className="flex flex-col gap-5">
        <input type="hidden" name="step" value={step} />
        {step === 1 ? (
          <>
            <div><Label htmlFor="nativeLanguage">Native language</Label><Input id="nativeLanguage" name="nativeLanguage" defaultValue={initial.nativeLanguage} required /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="targetExam">Target exam (optional)</Label><Input id="targetExam" name="targetExam" defaultValue={initial.targetExam} placeholder="IELTS, TOEFL…" /></div>
              <div><Label htmlFor="targetScore">Target score (optional)</Label><Input id="targetScore" name="targetScore" defaultValue={initial.targetScore} /></div>
            </div>
            <div><Label htmlFor="targetDate">Target date (optional)</Label><Input id="targetDate" name="targetDate" type="date" defaultValue={initial.targetDate} /></div>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <div><Label htmlFor="learningMode">Study pace</Label><Select id="learningMode" name="learningMode" defaultValue={initial.learningMode}><option value="gentle">Gentle</option><option value="balanced">Balanced</option><option value="intensive">Intensive</option></Select></div>
            <div><Label htmlFor="vibe">Feedback style</Label><Select id="vibe" name="vibe" defaultValue={initial.vibe}><option value="calm">Calm</option><option value="encouraging">Encouraging</option><option value="direct">Direct</option></Select></div>
            <div><Label htmlFor="timezone">Timezone</Label><Input id="timezone" name="timezone" defaultValue={initial.timezone} required /></div>
            <label className="flex items-start gap-3 text-body-sm"><input className="mt-1" type="checkbox" name="notificationAssignments" defaultChecked={initial.notificationAssignments} /><span><strong>Assignment updates</strong><br />Tell me when a teacher assigns or grades work.</span></label>
            <label className="flex items-start gap-3 text-body-sm"><input className="mt-1" type="checkbox" name="notificationReminders" defaultChecked={initial.notificationReminders} /><span><strong>Study reminders</strong><br />Remind me when review items are due.</span></label>
          </>
        ) : null}
        {step === 3 ? (
          <>
            <div><h2 className="text-title-sm">Privacy choices</h2><p className="mt-1 text-body-sm text-on-surface-variant">You can change these later in Account.</p></div>
            <label className="flex items-start gap-3 rounded-xl border border-outline-variant/40 p-4 text-body-sm"><input className="mt-1" type="checkbox" name="recordingConsent" defaultChecked={initial.recordingConsent} /><span><strong>Allow speaking recordings</strong><br />Off by default. Turn this on only if you want to save audio for speaking feedback.</span></label>
            <label className="flex items-start gap-3 rounded-xl border border-outline-variant/40 p-4 text-body-sm"><input className="mt-1" type="checkbox" name="teacherVisibility" defaultChecked={initial.teacherVisibility} /><span><strong>Share progress with my teacher</strong><br />Your teacher can see learning evidence inside your class.</span></label>
          </>
        ) : null}
        {error ? <p role="alert" className="text-body-sm text-error">{error}</p> : null}
        <div className="flex items-center justify-between gap-3">
          {step > 1 ? <Button type="button" variant="ghost" onClick={() => router.push(`/app/onboarding?step=${step - 1}`)}>Back</Button> : <span />}
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : step === 3 ? "Continue to placement" : "Save and continue"}</Button>
        </div>
      </form>
    </GlassCard>
  );
}
