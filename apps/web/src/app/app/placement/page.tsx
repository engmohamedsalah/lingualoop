import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { PlacementForm } from "@/features/student/onboarding/placement-form";
import { createPrismaOnboardingRepository, startPlacement } from "@/features/student/onboarding/service";

export default async function PlacementPage() {
  const user = await requireRole("learner");
  const placement = await startPlacement(createPrismaOnboardingRepository(prisma), { userId: user.id, now: new Date() });
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header><p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Deterministic placement</p><h1 className="text-headline-md">Find your starting level</h1><p className="mt-2 text-body-sm text-on-surface-variant">Eight short questions estimate Reading, Listening, Writing, and Speaking. You can repeat placement later; earlier results remain in your history.</p></header>
      <PlacementForm attemptId={placement.id} questions={placement.questions} />
    </div>
  );
}
