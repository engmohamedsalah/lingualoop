import Link from "next/link";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { OnboardingForm } from "@/features/student/onboarding/onboarding-form";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const user = await requireRole("learner");
  const [dbUser, preference, params] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    prisma.userPreference.findUnique({ where: { userId: user.id } }),
    searchParams,
  ]);
  if (preference?.onboardingCompletedAt) {
    return <div className="mx-auto max-w-xl text-center"><h1 className="text-headline-md">Setup complete</h1><p className="mt-2 text-body-sm text-on-surface-variant">Your preferences are saved.</p><Link href="/app/placement" className="mt-4 inline-block font-semibold text-primary hover:underline">Take or repeat placement →</Link></div>;
  }
  const requestedStep = Number(params.step ?? preference?.onboardingStep ?? 1);
  const step = requestedStep >= 1 && requestedStep <= 3 ? requestedStep : 1;
  return (
    <div className="flex flex-col gap-6">
      <header className="mx-auto max-w-2xl text-center"><h1 className="text-headline-md">Make LinguaLoop yours</h1><p className="mt-2 text-body-sm text-on-surface-variant">Your answers save after every step, so you can return anytime.</p></header>
      <OnboardingForm step={step} initial={{
        nativeLanguage: dbUser.nativeLanguage ?? "",
        targetExam: dbUser.targetExam ?? "",
        targetScore: dbUser.targetScore ?? "",
        targetDate: dbUser.targetDate?.toISOString().slice(0, 10) ?? "",
        learningMode: preference?.learningMode ?? "balanced",
        vibe: preference?.vibe ?? "calm",
        timezone: preference?.timezone ?? "UTC",
        notificationAssignments: preference?.notificationAssignments ?? true,
        notificationReminders: preference?.notificationReminders ?? true,
        recordingConsent: dbUser.recordingConsent,
        teacherVisibility: dbUser.teacherVisibility,
      }} />
    </div>
  );
}
